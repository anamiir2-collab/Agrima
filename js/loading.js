/* ============================================
   loading.js - التحميل والتسليم
   أوامر التحميل بحالات: جاهز → جاري التجهيز → تم التحميل
   → خرج من المصنع → تم التسليم / تعذر التسليم
   + إثبات التسليم + طباعة أمر التحميل وإشعار التسليم
   ============================================ */

const Loading = {
  DELIVERY_STATUS: {
    preparing: { label: 'جاري التجهيز', badge: 'badge-gold' },
    loaded: { label: 'تم التحميل', badge: 'badge-blue' },
    out: { label: 'خرج من المصنع', badge: 'badge-orange' },
    delivered: { label: 'تم التسليم ✓', badge: 'badge-green' },
    failed: { label: 'تعذر التسليم', badge: 'badge-red' }
  },

  render(container) {
    const shipments = Storage.list('shipments').slice().reverse();
    const delivered = shipments.filter(s => s.deliveryStatus === 'delivered').length;
    const inTransit = shipments.filter(s => ['loaded', 'out'].includes(s.deliveryStatus || 'loaded')).length;
    const preparing = shipments.filter(s => (s.deliveryStatus || 'loaded') === 'preparing').length;
    const failed = shipments.filter(s => s.deliveryStatus === 'failed').length;

    container.innerHTML = `
      <div class="stats-grid mb-4">
        <div class="stat-card is-blue"><div class="stat-icon">🚚</div><div class="stat-label">أوامر التحميل</div><div class="stat-value">${shipments.length}</div></div>
        <div class="stat-card is-gold"><div class="stat-icon">⚙</div><div class="stat-label">جاري التجهيز</div><div class="stat-value">${preparing}</div></div>
        <div class="stat-card is-orange"><div class="stat-icon">⇨</div><div class="stat-label">في الطريق</div><div class="stat-value">${inTransit}</div></div>
        <div class="stat-card is-green"><div class="stat-icon">✓</div><div class="stat-label">تم التسليم</div><div class="stat-value">${delivered}</div></div>
        <div class="stat-card is-red"><div class="stat-icon">✕</div><div class="stat-label">تعذر التسليم</div><div class="stat-value">${failed}</div></div>
      </div>

      <div class="card mb-4">
        <div class="card-header">
          <h3>🚚 أوامر التحميل</h3>
          <div class="actions">
            ${(Auth.can('loading') || Auth.can('sales') || Auth.isAdmin()) ? `<button class="btn btn-primary" onclick="Loading.openForm()">+ أمر تحميل جديد</button>` : ''}
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <div class="filter-bar" style="padding:14px 20px 0">
            <select id="loadStatusFilter" class="form-control form-control-sm" onchange="Loading._filter()">
              <option value="">كل الحالات</option>
              ${Object.entries(this.DELIVERY_STATUS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
              <option value="legacy">محمّلة (قديم - بدون حالة)</option>
            </select>
          </div>
          <div class="table-wrap mt-3">
            <table class="data-table">
              <thead><tr><th>أمر التحميل</th><th>العميل/الشركة</th><th>الفاتورة</th><th>التاريخ</th><th>البكر</th><th>الوزن</th><th>السيارة</th><th>السائق</th><th>حالة التسليم</th><th></th></tr></thead>
              <tbody id="loadTbody">
                ${shipments.length === 0 ? '<tr><td colspan="10"><div class="empty-state"><div class="empty-icon">🚚</div><p>لا توجد أوامر تحميل. اضغط "+ أمر تحميل جديد"</p></div></td></tr>' : ''}
                ${shipments.map(s => {
                  const ds = this.DELIVERY_STATUS[s.deliveryStatus || 'loaded'] || { label: 'محمّلة (قديم)', badge: 'badge-gray' };
                  return `<tr data-lstatus="${s.deliveryStatus || 'loaded'}" data-lsearch="${Utils.esc((s.orderNumber + ' ' + s.companyName + ' ' + s.vehicle).toLowerCase())}">
                    <td class="fw-600">${Utils.esc(s.orderNumber)}</td>
                    <td>${Utils.esc(s.companyName)}</td>
                    <td>${s.invoiceNo ? Utils.esc(s.invoiceNo) : '—'}</td>
                    <td>${Utils.formatDate(s.date)} ${s.time || ''}</td>
                    <td>${s.coilCount}</td>
                    <td>${Utils.formatNum(s.totalWeight, 1)} كجم</td>
                    <td>${Utils.esc(s.vehicle)}</td>
                    <td>${Utils.esc(s.driver)}</td>
                    <td><span class="badge ${ds.badge}">${ds.label}</span>${s.deliveredTo ? `<div style="font-size:10px">${Utils.esc(s.deliveredTo)}</div>` : ''}</td>
                    <td>
                      <div class="row-actions">
                        <button class="btn btn-outline btn-sm" onclick="Loading.view('${s.id}')">عرض</button>
                        ${this._canManage() ? this._actionsFor(s) : ''}
                        <button class="btn btn-outline btn-sm" onclick="Print.doc('loading', '${s.id}')">🖨</button>
                      </div>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  _canManage() {
    return Auth.isAdmin() || Auth.isRole('loading_officer', 'sales_officer');
  },

  _actionsFor(s) {
    const st = s.deliveryStatus || 'loaded';
    const btn = (label, cls, fn) => `<button class="btn ${cls} btn-sm" onclick="${fn}">${label}</button>`;
    if (st === 'preparing') return btn('✓ تم التحميل', 'btn-success', `Loading.setStatus('${s.id}','loaded')`);
    if (st === 'loaded') return btn('⇨ خرج من المصنع', 'btn-primary', `Loading.setStatus('${s.id}','out')`);
    if (st === 'out') return btn('✓ إثبات التسليم', 'btn-success', `Loading.proveDelivery('${s.id}')`) + btn('✕ تعذر', 'btn-danger', `Loading.setStatus('${s.id}','failed')`);
    if (st === 'failed') return btn('↻ إعادة تجهيز', 'btn-warning', `Loading.setStatus('${s.id}','preparing')`) + btn('✓ إثبات التسليم', 'btn-success', `Loading.proveDelivery('${s.id}')`);
    return '';
  },

  _filter() {
    const v = document.getElementById('loadStatusFilter').value;
    document.querySelectorAll('#loadTbody tr[data-lstatus]').forEach(tr => {
      const st = tr.dataset.lstatus;
      const show = !v || (v === 'legacy' ? st === 'loaded' && !tr.dataset.lstatus : st === v);
      tr.style.display = show ? '' : 'none';
    });
  },

  openForm(presetCoilId = null) {
    const customers = Storage.list('customers').filter(c => c.active);
    /* فواتير معتمدة ببكر محجوزة لم تُحمل بعد */
    const invoices = Storage.list('invoices').filter(i =>
      i.status === 'approved' &&
      (i.lines || []).some(l => {
        const c = Storage.find('coils', l.coilId);
        return c && ['reserved', 'dispatched', 'preparing'].includes(c.status);
      })
    );
    /* بكر مصروفة غير محملة (السلوك القديم) */
    const dispatched = Storage.list('sales').filter(s => {
      const loaded = Storage.list('shipments').find(sh => (sh.coils || []).includes(s.coilId));
      return !loaded;
    });

    const body = `
      <form id="loadingOrderForm">
        <div class="form-grid mb-3">
          <div class="form-group">
            <label>رقم أمر التحميل</label>
            <input type="text" name="orderNumber" required class="form-control" value="LD-${new Date().getTime().toString().slice(-8)}" readonly>
          </div>
          <div class="form-group">
            <label>العميل/الشركة <span class="req">*</span></label>
            <select name="companyId" id="loCompany" required class="form-control" onchange="Loading._loadCoils()">
              <option value="">— اختر —</option>
              ${customers.map(c => `<option value="${c.companyId || c.id}">${Utils.esc(c.name)}${c.companyId ? ' (عميل)' : ''}</option>`).join('')}
              ${Storage.list('companies').filter(co => co.active && !customers.some(c => c.companyId === co.id)).map(co => `<option value="${co.id}">${Utils.esc(co.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>ربط بفاتورة بيع (اختياري)</label>
            <select name="invoiceId" id="loInvoice" class="form-control" onchange="Loading._loadCoils()">
              <option value="">— بدون فاتورة —</option>
              ${invoices.map(i => `<option value="${i.id}">${Utils.esc(i.no)} - ${Utils.esc(i.customerName)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>التاريخ <span class="req">*</span></label>
            <input type="date" name="date" required value="${Utils.today()}" class="form-control">
          </div>
          <div class="form-group">
            <label>الوقت <span class="req">*</span></label>
            <input type="time" name="time" required value="${Utils.now()}" class="form-control">
          </div>
          <div class="form-group">
            <label>السيارة <span class="req">*</span></label>
            <input type="text" name="vehicle" required class="form-control" placeholder="رقم السيارة/الحاوية">
          </div>
          <div class="form-group">
            <label>السائق <span class="req">*</span></label>
            <input type="text" name="driver" required class="form-control">
          </div>
          <div class="form-group">
            <label>مسؤول التحميل</label>
            <input type="text" name="loadingOfficer" class="form-control" value="${Utils.esc(Auth.currentUser()?.name || '')}">
          </div>
        </div>
        <h4 class="mb-2">البكر (من الفاتورة المختارة أو بكر مصروفة غير محملة للعميل)</h4>
        <div id="loCoilsList" style="max-height:280px;overflow-y:auto;border:1px solid var(--c-border);border-radius:8px;padding:10px"></div>
        <div class="alert alert-info mt-2">سيبدأ الأمر بحالة "جاري التجهيز" وتتحول البكر إلى "جاري تجهيزها"، ثم عند التأكيد "تم التحميل" تتغير البكر إلى "تم تحميلها". الحجز أو التجهيز لا يخصم من المخزن — الخصم النهائي يتم عند تأكيد التحميل.</div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-success" onclick="Loading.confirmForm(${presetCoilId ? `'${presetCoilId}'` : 'null'})">حفظ أمر التحميل</button>
    `;
    Modal.open('🚚 أمر تحميل جديد', body, footer, 'lg');
    this._loadCoils(presetCoilId);
  },

  _loadCoils(presetCoilId = null) {
    const list = document.getElementById('loCoilsList');
    if (!list) return;
    const custId = document.getElementById('loCompany').value;
    const invId = document.getElementById('loInvoice').value;
    if (!custId) {
      list.innerHTML = '<p class="text-muted">اختر العميل أولاً</p>';
      return;
    }

    let coils = [];
    if (invId) {
      const inv = Storage.find('invoices', invId);
      coils = (inv ? inv.lines : []).map(l => Storage.find('coils', l.coilId)).filter(Boolean)
        .filter(c => ['reserved', 'dispatched', 'preparing'].includes(c.status));
    } else {
      coils = Storage.list('coils').filter(c =>
        !c.archived && ['reserved', 'dispatched', 'preparing'].includes(c.status) &&
        (c.reservedForCustomer === custId || c.companyId === custId) && !c.invoiceId
      );
      /* + بكر مصروفة غير محملة للشركة نفسها (سلوك قديم) */
      const dispatchedIds = Storage.list('sales').filter(s => s.companyId === custId).map(s => s.coilId);
      dispatchedIds.forEach(id => {
        const c = Storage.find('coils', id);
        const inShipment = Storage.list('shipments').some(sh => (sh.coils || []).includes(id));
        if (c && !inShipment && !coils.some(x => x.id === id)) coils.push(c);
      });
    }

    if (!coils.length) {
      list.innerHTML = '<p class="text-muted">لا توجد بكر جاهزة للتحميل لهذا العميل (محجوزة على فاتورة أو مصروفة)</p>';
      return;
    }
    list.innerHTML = coils.map(c => {
      const checked = presetCoilId === c.id ? 'checked' : '';
      return `<label class="checkbox-item ${checked ? 'checked' : ''}" style="display:block;margin-bottom:6px">
        <input type="checkbox" name="loadCoils" value="${c.id}" ${checked} onchange="this.closest('.checkbox-item').classList.toggle('checked', this.checked)">
        <span style="flex:1">
          <strong>${Utils.esc(c.code)}</strong> - ${Utils.esc(c.size)} • ${Utils.esc(c.gram)} • ${Utils.formatNum(c.weight)} كجم • ${c.joints} وصلات • ${Utils.esc((Utils.COIL_STATUS[c.status] || {}).label || '')}
        </span>
      </label>`;
    }).join('');
  },

  confirmForm(presetCoilId = null) {
    const form = document.getElementById('loadingOrderForm');
    const fd = new FormData(form);
    const data = {
      orderNumber: fd.get('orderNumber'),
      companyId: fd.get('companyId'),
      invoiceId: fd.get('invoiceId') || null,
      date: fd.get('date'),
      time: fd.get('time'),
      vehicle: fd.get('vehicle'),
      driver: fd.get('driver'),
      loadingOfficer: fd.get('loadingOfficer') || ''
    };
    const coilIds = fd.getAll('loadCoils');
    if (!data.orderNumber || !data.companyId || !data.vehicle || !data.driver) {
      return Toast.error('بيانات ناقصة', 'أكمل البيانات الأساسية');
    }
    if (!coilIds.length && !presetCoilId) {
      return Toast.error('لا يوجد بكر', 'اختر بكراً واحدة على الأقل');
    }
    if (presetCoilId && !coilIds.includes(presetCoilId)) coilIds.push(presetCoilId);

    /* منع تكرار تحميل نفس البكرة */
    const dup = coilIds.filter(id => Storage.list('shipments').some(sh =>
      sh.deliveryStatus !== 'failed' && (sh.coils || []).includes(id) && sh.id !== data.orderNumber));
    if (dup.length) {
      return Toast.error('مكررة', 'بعض البكر محمّلة بالفعل في أمر آخر');
    }

    const cust = Storage.find('customers', data.companyId) || DB.find('companies', data.companyId);
    const coils = coilIds.map(id => Storage.find('coils', id)).filter(Boolean);
    const totalWeight = coils.reduce((s, c) => s + (c.weight || 0), 0);
    const inv = data.invoiceId ? Storage.find('invoices', data.invoiceId) : null;
    const user = Auth.currentUser();

    const shipment = {
      id: Utils.uid('sh'),
      orderNumber: data.orderNumber,
      companyId: data.companyId,
      companyName: cust ? cust.name : '',
      invoiceId: data.invoiceId,
      invoiceNo: inv ? inv.no : null,
      date: data.date,
      time: data.time,
      vehicle: data.vehicle,
      driver: data.driver,
      loadingOfficer: data.loadingOfficer,
      coils: coilIds,
      coilCodes: coils.map(c => c.code),
      totalWeight,
      sizes: [...new Set(coils.map(c => c.size))],
      grams: [...new Set(coils.map(c => c.gram))],
      types: [...new Set(coils.map(c => c.type))],
      coilCount: coils.length,
      deliveryStatus: 'preparing',
      loadedBy: user?.name || '',
      loadedById: user?.id,
      createdAt: Utils.nowDateTime()
    };
    Storage.insert('shipments', shipment);

    /* البكر → جاري تجهيزها */
    coilIds.forEach(id => {
      Storage.update('coils', id, { status: 'preparing' });
      Audit.log('status_change', 'coil', id, {
        oldValue: 'reserved/dispatched', newValue: 'preparing',
        notes: `أمر تحميل ${data.orderNumber}: جاري تجهيز البكرة`
      });
    });

    Audit.log('load', 'shipment', shipment.id, {
      notes: `إنشاء أمر تحميل ${data.orderNumber} - ${coils.length} بكرة (${Utils.formatNum(totalWeight, 1)} كجم) للعميل ${shipment.companyName}`
    });

    Toast.success('تم الإنشاء', `أمر التحميل ${data.orderNumber} بحالة "جاري التجهيز" - ${coils.length} بكرة`);
    Modal.close();
    if (App.currentRoute === 'loading') this.render(document.getElementById('pageContainer'));
    App.updateNotifBadge();
  },

  setStatus(id, status) {
    if (!this._canManage()) return Toast.error('صلاحية', 'إدارة أوامر التحميل لمسؤول التحميل أو المبيعات أو المدير');
    const s = Storage.find('shipments', id);
    if (!s) return;
    const user = Auth.currentUser();
    const updates = { deliveryStatus: status };
    if (status === 'loaded') {
      updates.loadedAt = Utils.nowDateTime();
      /* عند تأكيد التحميل: البكر "تم تحميلها" + تسجيل صرفها من المخزن (الخصم الفعلي الوحيد) */
      (s.coils || []).forEach(cid => {
        const coil = Storage.find('coils', cid);
        if (!coil) return;
        Storage.update('coils', cid, { status: 'loaded' });
        /* سجل صرف موثق (مرة واحدة لكل بكرة) */
        const exists = Storage.list('sales').some(sl => sl.coilId === cid && sl.shipmentId === id);
        if (!exists) {
          Storage.insert('sales', {
            id: Utils.uid('sal'),
            coilId: cid,
            coilCode: coil.code,
            companyId: s.companyId,
            companyName: s.companyName,
            employee: user?.name || '',
            employeeId: user?.id,
            date: Utils.today(),
            time: Utils.now(),
            notes: 'صرف تلقائي مع أمر التحميل ' + s.orderNumber,
            shipmentId: id,
            createdAt: Utils.nowDateTime()
          });
        }
        Audit.log('load', 'coil', cid, {
          notes: `أمر ${s.orderNumber}: تم تحميل البكرة ${coil.code} على السيارة ${s.vehicle}`
        });
      });
    }
    if (status === 'out') {
      updates.outAt = Utils.nowDateTime();
      Audit.log('status_change', 'shipment', id, {
        oldValue: s.deliveryStatus, newValue: 'out',
        notes: `أمر ${s.orderNumber}: خرجت الشحنة من المصنع (${s.vehicle})`
      });
    }
    if (status === 'failed') {
      updates.failedAt = Utils.nowDateTime();
      /* البكر تعود للتجهيز */
      (s.coils || []).forEach(cid => {
        Storage.update('coils', cid, { status: 'preparing' });
      });
      Audit.log('status_change', 'shipment', id, {
        oldValue: s.deliveryStatus, newValue: 'failed',
        notes: `أمر ${s.orderNumber}: تعذر التسليم - البكر تعود للتجهيز`
      });
      Notifications.add('danger', 'تعذر تسليم شحنة', `أمر التحميل ${s.orderNumber} للعميل ${s.companyName} لم يتم تسليمه`, id, 'shipment');
    }
    if (status === 'preparing') {
      (s.coils || []).forEach(cid => {
        Storage.update('coils', cid, { status: 'preparing' });
      });
    }
    Storage.update('shipments', id, updates);
    Toast.success('تم التحديث', `أمر ${s.orderNumber}: ${this.DELIVERY_STATUS[status].label}`);
    this.render(document.getElementById('pageContainer'));
    App.updateNotifBadge();
  },

  proveDelivery(id) {
    const s = Storage.find('shipments', id);
    if (!s) return;
    const body = `
      <form id="deliveryProofForm">
        <div class="alert alert-info mb-3">
          إثبات تسليم أمر التحميل <strong>${Utils.esc(s.orderNumber)}</strong> - ${Utils.esc(s.companyName)} - ${s.coilCount} بكرة (${Utils.formatNum(s.totalWeight, 1)} كجم)
        </div>
        <div class="form-grid">
          <div class="form-group">
            <label>تاريخ ووقت التسليم <span class="req">*</span></label>
            <input type="date" name="date" required value="${Utils.today()}" class="form-control">
          </div>
          <div class="form-group">
            <label>الوقت</label>
            <input type="time" name="time" required value="${Utils.now()}" class="form-control">
          </div>
          <div class="form-group">
            <label>اسم المستلم <span class="req">*</span></label>
            <input type="text" name="receiver" required class="form-control" placeholder="اسم من استلم بالعميل">
          </div>
          <div class="form-group">
            <label>رقم مستند التسليم</label>
            <input type="text" name="docNo" class="form-control" placeholder="رقم إشعار التسليم">
          </div>
        </div>
        <div class="form-group mt-2">
          <label>ملاحظات التسليم</label>
          <textarea name="notes" rows="2" class="form-control" placeholder="أي ملاحظات عن حالة البكر عند الاستلام..."></textarea>
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-success" onclick="Loading.saveDelivery('${id}')">تأكيد التسليم</button>
    `;
    Modal.open('إثبات التسليم - ' + s.orderNumber, body, footer, 'md');
  },

  saveDelivery(id) {
    const fd = new FormData(document.getElementById('deliveryProofForm'));
    const s = Storage.find('shipments', id);
    if (!s) return;
    const deliveredAt = `${fd.get('date')} ${fd.get('time')}`;
    Storage.update('shipments', id, {
      deliveryStatus: 'delivered',
      deliveredAt,
      deliveredTo: fd.get('receiver'),
      deliveryDocNo: fd.get('docNo') || '',
      deliveryNotes: fd.get('notes') || '',
      deliveredBy: Auth.currentUser()?.name || ''
    });
    Audit.log('status_change', 'shipment', id, {
      oldValue: s.deliveryStatus, newValue: 'delivered',
      notes: `أمر ${s.orderNumber}: تم التسليم إلى ${fd.get('receiver')} في ${deliveredAt}`
    });
    Notifications.add('success', 'تم تسليم شحنة', `أمر التحميل ${s.orderNumber} سُلم للعميل ${s.companyName} - المستلم: ${fd.get('receiver')}`, id, 'shipment');
    Toast.success('تم التسليم', `أمر ${s.orderNumber} مكتمل - المستلم: ${fd.get('receiver')}`);
    Modal.close();
    this.render(document.getElementById('pageContainer'));
  },

  view(id) {
    const s = Storage.find('shipments', id);
    if (!s) return;
    const coils = (s.coils || []).map(cid => Storage.find('coils', cid)).filter(Boolean);
    const ds = this.DELIVERY_STATUS[s.deliveryStatus || 'loaded'] || { label: 'محمّلة (قديم)', badge: 'badge-gray' };
    const body = `
      <div class="grid-2 mb-3">
        <table class="data-table">
          <tr><th>أمر التحميل</th><td class="fw-600">${Utils.esc(s.orderNumber)}</td></tr>
          <tr><th>العميل</th><td>${Utils.esc(s.companyName)}</td></tr>
          <tr><th>الفاتورة</th><td>${s.invoiceNo ? Utils.esc(s.invoiceNo) : '—'}</td></tr>
          <tr><th>التاريخ</th><td>${Utils.formatDateAr(s.date)} ${s.time || ''}</td></tr>
          <tr><th>السيارة/السائق</th><td>${Utils.esc(s.vehicle)} / ${Utils.esc(s.driver)}</td></tr>
          <tr><th>مسؤول التحميل</th><td>${Utils.esc(s.loadingOfficer || s.loadedBy || '—')}</td></tr>
        </table>
        <table class="data-table">
          <tr><th>عدد البكر</th><td>${s.coilCount}</td></tr>
          <tr><th>إجمالي الوزن</th><td>${Utils.formatNum(s.totalWeight, 1)} كجم</td></tr>
          <tr><th>المقاسات</th><td>${(s.sizes || []).join('، ')}</td></tr>
          <tr><th>الجرامات</th><td>${(s.grams || []).join('، ')}</td></tr>
          <tr><th>حالة التسليم</th><td><span class="badge ${ds.badge}">${ds.label}</span></td></tr>
          ${s.deliveredAt ? `<tr><th>إثبات التسليم</th><td>${Utils.formatDateAr(s.deliveredAt)} - المستلم: ${Utils.esc(s.deliveredTo || '—')}${s.deliveryDocNo ? ' - مستند: ' + Utils.esc(s.deliveryDocNo) : ''}</td></tr>` : ''}
          ${s.deliveryNotes ? `<tr><th>ملاحظات التسليم</th><td>${Utils.esc(s.deliveryNotes)}</td></tr>` : ''}
        </table>
      </div>
      <h4 class="mb-2">البكر (${coils.length})</h4>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>الكود</th><th>المقاس</th><th>الجرام</th><th>النوع</th><th>الوزن</th><th>الوصلات</th><th>الحالة</th></tr></thead>
          <tbody>
            ${coils.map(c => `<tr>
              <td class="fw-600">${Utils.esc(c.code)}</td><td>${Utils.esc(c.size)}</td><td>${Utils.esc(c.gram)}</td>
              <td>${Utils.esc(c.type)}</td><td>${Utils.formatNum(c.weight)} كجم</td><td>${c.joints}</td>
              <td><span class="badge ${(Utils.COIL_STATUS[c.status] || {}).badge || 'badge-gray'}">${(Utils.COIL_STATUS[c.status] || {}).label || c.status}</span></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إغلاق</button>
      ${this._canManage() && ['preparing', 'loaded', 'out'].includes(s.deliveryStatus || 'loaded') ? this._actionsFor(s) : ''}
      <button class="btn btn-outline" onclick="Print.doc('loading', '${id}')">🖨 طباعة أمر التحميل</button>
    `;
    Modal.open('أمر التحميل ' + s.orderNumber, body, footer, 'lg');
  }
};
