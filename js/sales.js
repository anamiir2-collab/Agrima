/* ============================================
   sales.js - المبيعات: الحجز + الصرف + التحميل
   ============================================ */

const Sales = {
  render(container) {
    container.innerHTML = `
      <div class="tabs tabs-scroll">
        <button class="tab-btn active" data-tab="available">البيع (اختيار شركة)</button>
        <button class="tab-btn" data-tab="reservations">الحجوزات</button>
        <button class="tab-btn" data-tab="orders">طلبات البيع</button>
        <button class="tab-btn" data-tab="quotations">عروض الأسعار</button>
        <button class="tab-btn" data-tab="invoices">فواتير البيع</button>
        <button class="tab-btn" data-tab="returns">المرتجعات</button>
        <button class="tab-btn" data-tab="dispatched">المصروفات</button>
        <button class="tab-btn" data-tab="shipments">التحميل</button>
      </div>

      <div class="tab-panel active" id="tab-available"></div>
      <div class="tab-panel" id="tab-reservations"></div>
      <div class="tab-panel" id="tab-orders"></div>
      <div class="tab-panel" id="tab-quotations"></div>
      <div class="tab-panel" id="tab-invoices"></div>
      <div class="tab-panel" id="tab-returns"></div>
      <div class="tab-panel" id="tab-dispatched"></div>
      <div class="tab-panel" id="tab-shipments"></div>
    `;

    container.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        container.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      });
    });

    this._renderAvailable();
    this._renderReservations();
    this._renderOrders();
    this._renderQuotations();
    this._renderInvoices();
    this._renderReturns();
    this._renderDispatched();
    this._renderShipments();
  },

  /* ============ قائمة البكر للشركة المختارة ============ */
  _renderAvailable() {
    const container = document.getElementById('tab-available');
    const companies = Storage.list('companies').filter(c => c.active);
    container.innerHTML = `
      <div class="card mb-4">
        <div class="card-header">
          <h3>اختر شركة لعرض البكر المتاحة</h3>
        </div>
        <div class="card-body">
          <div class="form-group mb-3">
            <label>الشركة</label>
            <select id="saleCompanySelect" class="form-control" onchange="Sales.loadCompanyCoils()">
              <option value="">— اختر شركة —</option>
              ${companies.map(c => `<option value="${c.id}">${Utils.esc(c.name)} (${Utils.esc(c.code)}) - حد ${c.maxJoints} وصلات</option>`).join('')}
            </select>
          </div>
          <div id="companyCoilsList"></div>
        </div>
      </div>
    `;
  },

  loadCompanyCoils() {
    const cidEl = document.getElementById('saleCompanySelect');
    const container = document.getElementById('companyCoilsList');
    if (!cidEl || !container) return;
    const cid = cidEl.value;
    if (!cid) {
      container.innerHTML = '<div class="empty-state"><p>اختر شركة لعرض البكر المتاحة</p></div>';
      return;
    }
    const company = Storage.find('companies', cid);
    const allCoils = Storage.list('coils').filter(c =>
      ['available', 'reserved'].includes(c.status) && !c.archived
    );
    const allowed = [];
    const blocked = [];
    allCoils.forEach(coil => {
      const check = Inventory.isAllowedForCompany(coil, company);
      if (check.allowed) allowed.push({ coil, check });
      else blocked.push({ coil, check });
    });

    let html = `
      <div class="stats-grid mb-3">
        <div class="stat-card is-green"><div class="stat-icon">✓</div><div class="stat-label">بكر متاحة</div><div class="stat-value">${allowed.length}</div></div>
        <div class="stat-card is-red"><div class="stat-icon">✕</div><div class="stat-label">بكر ممنوعة</div><div class="stat-value">${blocked.length}</div></div>
        <div class="stat-card is-blue"><div class="stat-icon">$</div><div class="stat-label">محجوزة لهذه الشركة</div><div class="stat-value">${allowed.filter(a => a.coil.status === 'reserved').length}</div></div>
        <div class="stat-card is-gold"><div class="stat-icon">⚖</div><div class="stat-label">إجمالي الوزن المتاح</div><div class="stat-value">${Utils.formatNum(allowed.reduce((s,a) => s + a.coil.weight, 0),1)}</div><div class="stat-foot">كجم</div></div>
      </div>
    `;

    if (allowed.length) {
      html += `<h4 class="mb-2" style="color:var(--c-green)">✓ البكر المتاحة للتحميل (${allowed.length})</h4>
      <div class="table-wrap mb-4">
        <table class="data-table">
          <thead><tr><th>الكود</th><th>المقاس</th><th>الجرام</th><th>النوع</th><th>الوزن</th><th>الوصلات</th><th>الحالة</th><th></th></tr></thead>
          <tbody>
            ${allowed.map(({ coil, check }) => {
              const st = Utils.COIL_STATUS[coil.status] || {};
              return `<tr>
                <td class="fw-600">${Utils.esc(coil.code)}</td>
                <td>${Utils.esc(coil.size)}</td>
                <td>${Utils.esc(coil.gram)}</td>
                <td>${Utils.esc(coil.type)}</td>
                <td>${Utils.formatNum(coil.weight)} كجم</td>
                <td><span class="badge ${coil.joints > company.maxJoints - 1 ? 'badge-gold' : 'badge-gray'}">${coil.joints}</span></td>
                <td><span class="badge ${st.badge}">${st.label}</span>${check.reason === 'موافقة استثنائية من الجودة' ? ' <span class="badge badge-orange">استثنائي</span>' : ''}</td>
                <td>
                  ${coil.status === 'available' ?
                    `<button class="btn btn-primary btn-sm" onclick="Sales.openReservation('${coil.id}', '${cid}')">حجز</button>` :
                    `<button class="btn btn-success btn-sm" onclick="Sales.openDispatch('${coil.id}')">صرف</button>`
                  }
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`;
    }

    if (blocked.length) {
      html += `<h4 class="mb-2" style="color:var(--c-red)">✕ البكر غير المتاحة للشركة (${blocked.length})</h4>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>الكود</th><th>المقاس</th><th>الجرام</th><th>الوصلات</th><th>سبب المنع</th><th></th></tr></thead>
          <tbody>
            ${blocked.map(({ coil, check }) => `<tr>
              <td class="fw-600">${Utils.esc(coil.code)}</td>
              <td>${Utils.esc(coil.size)}</td>
              <td>${Utils.esc(coil.gram)}</td>
              <td>${coil.joints}</td>
              <td class="text-danger" style="font-size:11px">${Utils.esc(check.reason)}</td>
              <td><button class="btn btn-warning btn-sm" onclick="Sales.requestReview('${coil.id}', '${cid}')">طلب مراجعة الجودة</button></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
    }

    container.innerHTML = html;
  },

  /* ============ الحجز ============ */
  openReservation(coilId, companyId = null) {
    const coil = Storage.find('coils', coilId);
    if (!coil) return;
    const companies = Storage.list('companies').filter(c => c.active);
    const user = Auth.currentUser();

    const body = `
      <div class="alert alert-info mb-3">
        <strong>البكرة:</strong> ${Utils.esc(coil.code)} • ${Utils.esc(coil.size)} • ${Utils.esc(coil.gram)} GSM • ${coil.joints} وصلات • ${Utils.formatNum(coil.weight)} كجم
      </div>
      <form id="reservationForm">
        <div class="form-grid">
          <div class="form-group">
            <label>الشركة <span class="req">*</span></label>
            <select name="companyId" required class="form-control">
              ${companies.map(c => {
                const check = Inventory.isAllowedForCompany(coil, c);
                return `<option value="${c.id}" ${companyId === c.id ? 'selected' : ''} ${!check.allowed ? 'disabled' : ''}>
                  ${Utils.esc(c.name)} ${check.allowed ? '✓' : '✕ (غير مسموح)'} - ${c.maxJoints} وصلات
                </option>`;
              }).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>الموظف</label>
            <input type="text" name="employee" required class="form-control" value="${Utils.esc(user.name)}" readonly>
          </div>
          <div class="form-group">
            <label>التاريخ <span class="req">*</span></label>
            <input type="date" name="date" required value="${Utils.today()}" class="form-control">
          </div>
          <div class="form-group">
            <label>الوقت <span class="req">*</span></label>
            <input type="time" name="time" required value="${Utils.now()}" class="form-control">
          </div>
        </div>
        <div class="form-group mt-2">
          <label>ملاحظات</label>
          <textarea name="notes" rows="2" class="form-control"></textarea>
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Sales.saveReservation('${coilId}')">حجز البكرة</button>
    `;
    Modal.open('حجز بكرة', body, footer, 'md');
  },

  saveReservation(coilId) {
    const form = document.getElementById('reservationForm');
    const fd = new FormData(form);
    const companyId = fd.get('companyId');
    const user = Auth.currentUser();

    const coil = Storage.find('coils', coilId);
    const company = Storage.find('companies', companyId);
    if (!coil || !company) return Toast.error('خطأ', 'بيانات ناقصة');

    /* فحص الحالة */
    if (coil.status !== 'available') {
      Toast.error('لا يمكن الحجز', `البكرة حالتها: ${Utils.COIL_STATUS[coil.status]?.label}`);
      return;
    }

    /* فحص الشركة */
    const check = Inventory.isAllowedForCompany(coil, company);
    if (!check.allowed) {
      Toast.error('غير مسموح', `لا يمكن حجز البكرة لشركة ${company.name}: ${check.reason}`);
      return;
    }

    /* فحص هل هي محجوزة من قبل */
    const existing = Storage.list('reservations').find(r =>
      r.coilId === coilId && r.status === 'active'
    );
    if (existing) {
      Toast.error('محجوزة مسبقاً', 'البكرة محجوزة من موظف آخر');
      return;
    }

    const reservation = {
      id: Utils.uid('res'),
      coilId,
      coilCode: coil.code,
      companyId,
      companyName: company.name,
      employee: user.name,
      employeeId: user.id,
      date: fd.get('date'),
      time: fd.get('time'),
      notes: fd.get('notes'),
      status: 'active',
      createdAt: Utils.nowDateTime()
    };
    Storage.insert('reservations', reservation);

    /* تحديث حالة البكرة */
    Storage.update('coils', coilId, { status: 'reserved', companyId });
    Audit.log('reserve', 'coil', coilId, {
      notes: `حجز البكرة ${coil.code} للشركة ${company.name} بواسطة ${user.name}`
    });

    Toast.success('تم الحجز', `تم حجز البكرة ${coil.code} للشركة ${company.name}`);
    Modal.close();
    this.loadCompanyCoils();
    this._renderReservations();
    App.updateNotifBadge();
  },

  /* ============ الصرف ============ */
  openDispatch(coilId) {
    const coil = Storage.find('coils', coilId);
    if (!coil) return;
    const reservation = Storage.list('reservations').find(r =>
      r.coilId === coilId && r.status === 'active'
    );
    const company = reservation ? Storage.find('companies', reservation.companyId) :
      (coil.companyId ? Storage.find('companies', coil.companyId) : null);
    const user = Auth.currentUser();

    /* فحص كامل قبل السماح بالصرف */
    const checks = this._fullDispatchCheck(coil, company, reservation);

    const body = `
      <div class="alert ${checks.allPass ? 'alert-success' : 'alert-danger'} mb-3">
        <strong>نتيجة الفحص التلقائي:</strong> ${checks.allPass ? '✓ مسموح بالصرف' : '✕ غير مسموح بالصرف'}
      </div>
      <ul style="font-size:13px;margin-bottom:16px;padding-right:20px">
        ${checks.results.map(r => `<li style="margin-bottom:4px;color:${r.pass ? 'var(--c-green)' : 'var(--c-red)'}">
          ${r.pass ? '✓' : '✕'} ${Utils.esc(r.message)}
        </li>`).join('')}
      </ul>
      ${checks.allPass ? `
        <form id="dispatchForm">
          <div class="form-grid">
            <div class="form-group">
              <label>الشركة</label>
              <input type="text" class="form-control" value="${company ? Utils.esc(company.name) : '—'}" readonly>
            </div>
            <div class="form-group">
              <label>الموظف</label>
              <input type="text" name="employee" class="form-control" value="${Utils.esc(user.name)}" readonly>
            </div>
            <div class="form-group">
              <label>التاريخ</label>
              <input type="date" name="date" class="form-control" value="${Utils.today()}" readonly>
            </div>
            <div class="form-group">
              <label>الوقت</label>
              <input type="time" name="time" class="form-control" value="${Utils.now()}" readonly>
            </div>
          </div>
          <div class="form-group">
            <label>ملاحظات الصرف</label>
            <textarea name="notes" rows="2" class="form-control" placeholder="ملاحظات..."></textarea>
          </div>
        </form>
      ` : ''}
    `;

    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إغلاق</button>
      ${checks.allPass ? `<button class="btn btn-success" onclick="Sales.confirmDispatch('${coilId}')">تأكيد الصرف</button>` : ''}
    `;
    Modal.open(`فحص صرف البكرة ${coil.code}`, body, footer, 'md');
  },

  /* فحص كامل قبل الصرف */
  _fullDispatchCheck(coil, company, reservation) {
    const results = [];
    let allPass = true;

    /* 1. هل البكرة موجودة */
    if (!coil) {
      results.push({ pass: false, message: 'البكرة غير موجودة' });
      allPass = false;
      return { allPass, results };
    } else {
      results.push({ pass: true, message: 'البكرة موجودة في النظام' });
    }

    /* 2. هل البكرة متاحة أو محجوزة */
    if (!['available', 'reserved'].includes(coil.status)) {
      results.push({ pass: false, message: `البكرة غير متاحة - الحالة: ${Utils.COIL_STATUS[coil.status]?.label}` });
      allPass = false;
    } else {
      results.push({ pass: true, message: `حالة البكرة: ${Utils.COIL_STATUS[coil.status]?.label}` });
    }

    /* 3. هل الجودة موافقة (إذا كان هناك اختبار) */
    const tests = Storage.list('qualityTests').filter(t => t.rollId === coil.parentRollId);
    if (tests.length > 0) {
      if (!tests[0].overallPass) {
        results.push({ pass: false, message: 'الجودة غير موافقة على الرول الأم' });
        allPass = false;
      } else {
        results.push({ pass: true, message: 'الجودة موافقة على الرول الأم' });
      }
    } else {
      results.push({ pass: true, message: 'لا يوجد اختبار جودة (مسموح)' });
    }

    /* 4. هل مسموح بها للشركة */
    if (company) {
      const check = Inventory.isAllowedForCompany(coil, company);
      if (!check.allowed) {
        results.push({ pass: false, message: `غير مسموح للشركة: ${check.reason}` });
        allPass = false;
      } else {
        results.push({ pass: true, message: `مسموحة للشركة ${company.name}` });
      }
    } else {
      results.push({ pass: false, message: 'لم يتم تحديد شركة' });
      allPass = false;
    }

    /* 5. هل محجوزة لموظف آخر */
    if (coil.status === 'reserved' && reservation) {
      const user = Auth.currentUser();
      if (reservation.employeeId !== user.id && user.role !== 'admin') {
        results.push({ pass: false, message: `محجوزة من موظف آخر (${reservation.employee})` });
        allPass = false;
      } else {
        results.push({ pass: true, message: `محجوزة بواسطتك` });
      }
    }

    /* 6. مشاكل جودة مانعة */
    if (coil.status === 'quality_hold' || coil.status === 'needs_review') {
      results.push({ pass: false, message: 'البكرة محجوزة للجودة' });
      allPass = false;
    }

    return { allPass, results };
  },

  confirmDispatch(coilId) {
    const form = document.getElementById('dispatchForm');
    const fd = new FormData(form);
    const coil = Storage.find('coils', coilId);
    const reservation = Storage.list('reservations').find(r =>
      r.coilId === coilId && r.status === 'active'
    );
    const company = reservation ? Storage.find('companies', reservation.companyId) :
      (coil.companyId ? Storage.find('companies', coil.companyId) : null);
    const user = Auth.currentUser();

    /* إعادة الفحص قبل التأكيد */
    const check = this._fullDispatchCheck(coil, company, reservation);
    if (!check.allPass) {
      Toast.error('لا يمكن الصرف', 'فشل الفحص التلقائي');
      return;
    }

    /* إنشاء سجل الصرف */
    const sale = {
      id: Utils.uid('sal'),
      coilId,
      coilCode: coil.code,
      companyId: company.id,
      companyName: company.name,
      employee: user.name,
      employeeId: user.id,
      date: fd.get('date'),
      time: fd.get('time'),
      notes: fd.get('notes'),
      reservationId: reservation ? reservation.id : null,
      createdAt: Utils.nowDateTime()
    };
    Storage.insert('sales', sale);

    /* تحديث حالة البكرة */
    Storage.update('coils', coilId, { status: 'dispatched', companyId: company.id });

    /* إنهاء الحجز */
    if (reservation) {
      Storage.update('reservations', reservation.id, { status: 'dispatched', dispatchId: sale.id });
    }

    Audit.log('dispatch', 'coil', coilId, {
      notes: `صرف البكرة ${coil.code} للشركة ${company.name} بواسطة ${user.name}`
    });

    Toast.success('تم الصرف', `تم صرف البكرة ${coil.code} للشركة ${company.name}`);
    Modal.close();
    this.loadCompanyCoils();
    this._renderReservations();
    this._renderDispatched();
    App.updateNotifBadge();
  },

  /* ============ طلب مراجعة الجودة ============ */
  requestReview(coilId, companyId) {
    const coil = Storage.find('coils', coilId);
    const company = Storage.find('companies', companyId);
    if (!coil || !company) return;
    const check = Inventory.isAllowedForCompany(coil, company);
    const user = Auth.currentUser();

    const body = `
      <div class="alert alert-warning">
        <strong>طلب مراجعة جودة للبكرة ${Utils.esc(coil.code)}</strong><br>
        الشركة المطلوبة: ${Utils.esc(company.name)}<br>
        سبب الرفض: ${Utils.esc(check.reason)}
      </div>
      <p>سيتم تحويل البكرة إلى قائمة "بكر تحتاج مراجعة" لمسؤول الجودة، وسيظهر لها سبب الرفض وطلب المراجعة.</p>
      <div class="form-group">
        <label>ملاحظات إضافية للجودة</label>
        <textarea id="reviewNotes" rows="3" class="form-control" placeholder="ملاحظات..."></textarea>
      </div>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-warning" onclick="Sales.submitReview('${coilId}', '${companyId}')">إرسال طلب المراجعة</button>
    `;
    Modal.open('طلب مراجعة الجودة', body, footer, 'sm');
  },

  submitReview(coilId, companyId) {
    const coil = Storage.find('coils', coilId);
    const company = Storage.find('companies', companyId);
    if (!coil || !company) return;
    const check = Inventory.isAllowedForCompany(coil, company);
    const user = Auth.currentUser();
    const notes = document.getElementById('reviewNotes').value.trim();

    /* إذا كانت محجوزة، ألغ الحجز */
    if (coil.status === 'reserved') {
      const reservation = Storage.list('reservations').find(r =>
        r.coilId === coilId && r.status === 'active'
      );
      if (reservation) {
        Storage.update('reservations', reservation.id, { status: 'cancelled' });
      }
    }

    /* تحويل للمراجعة */
    Storage.update('coils', coilId, {
      status: 'needs_review',
      reviewCompanyId: companyId,
      reviewReason: check.reason,
      reviewRequestedBy: user.name,
      reviewRequestedById: user.id,
      reviewRequestedAt: Utils.nowDateTime(),
      reviewNotes: notes
    });

    Audit.log('quality_review', 'coil', coilId, {
      oldValue: 'available/reserved',
      newValue: 'needs_review',
      notes: `طلب مراجعة جودة للبكرة ${coil.code} - ${check.reason}`
    });

    Notifications.add('warning', 'طلب مراجعة جودة',
      `البكرة ${coil.code} تحتاج مراجعة جودة قبل تحميلها لشركة ${company.name}`,
      coilId, 'coil');

    Toast.success('تم', 'تم تحويل البكرة لقائمة المراجعة');
    Modal.close();
    this.loadCompanyCoils();
    App.updateNotifBadge();
  },

  /* ============ عرض الحجوزات ============ */
  _renderReservations() {
    const container = document.getElementById('tab-reservations');
    if (!container) return;
    const reservations = Storage.list('reservations').slice().reverse();
    container.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>الحجوزات النشطة (${reservations.filter(r => r.status === 'active').length})</h3></div>
        <div class="card-body" style="padding:0">
          ${!reservations.length ? `<div class="empty-state"><p>لا توجد حجوزات</p></div>` : `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>البكرة</th><th>الشركة</th><th>الموظف</th><th>التاريخ</th><th>الوقت</th><th>الحالة</th><th></th></tr></thead>
                <tbody>
                  ${reservations.map(r => {
                    const coil = Storage.find('coils', r.coilId);
                    return `<tr>
                      <td class="fw-600">${Utils.esc(r.coilCode)}</td>
                      <td>${Utils.esc(r.companyName)}</td>
                      <td>${Utils.esc(r.employee)}</td>
                      <td>${Utils.formatDate(r.date)}</td>
                      <td>${Utils.esc(r.time)}</td>
                      <td><span class="badge ${r.status === 'active' ? 'badge-blue' : r.status === 'dispatched' ? 'badge-green' : 'badge-gray'}">${r.status === 'active' ? 'نشط' : r.status === 'dispatched' ? 'تم صرفها' : 'ملغي'}</span></td>
                      <td>
                        ${r.status === 'active' && coil ? `<button class="btn btn-success btn-sm" onclick="Sales.openDispatch('${r.coilId}')">صرف</button>` : ''}
                        ${r.status === 'active' && Auth.isAdmin() ? ` <button class="btn btn-ghost btn-sm" onclick="Sales.cancelReservation('${r.id}')">إلغاء</button>` : ''}
                      </td>
                    </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>
    `;
  },

  cancelReservation(id) {
    const r = Storage.find('reservations', id);
    if (!r) return;
    Modal.confirm(`إلغاء حجز البكرة ${r.coilCode}؟`, () => {
      Storage.update('reservations', id, { status: 'cancelled' });
      Storage.update('coils', r.coilId, { status: 'available', companyId: null });
      Audit.log('update', 'reservation', id, {
        oldValue: 'active',
        newValue: 'cancelled',
        notes: `إلغاء حجز البكرة ${r.coilCode}`
      });
      Toast.success('تم', 'تم إلغاء الحجز');
      this._renderReservations();
      this.loadCompanyCoils();
    });
  },

  /* ============ عرض المصروفات ============ */
  _renderDispatched() {
    const container = document.getElementById('tab-dispatched'); if (!container) return;
    const sales = Storage.list('sales').slice().reverse();
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>المصروفات (${sales.length})</h3>
          ${sales.length ? `<button class="btn btn-success" onclick="Sales.openLoading()">+ تجهيز شحنة تحميل</button>` : ''}
        </div>
        <div class="card-body" style="padding:0">
          ${!sales.length ? `<div class="empty-state"><p>لا توجد مصروفات بعد</p></div>` : `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>البكرة</th><th>الشركة</th><th>الموظف</th><th>التاريخ</th><th>الوقت</th><th>الحالة</th><th></th></tr></thead>
                <tbody>
                  ${sales.map(s => {
                    const coil = Storage.find('coils', s.coilId);
                    const loaded = Storage.list('shipments').find(sh => sh.coils && sh.coils.includes(s.coilId));
                    return `<tr>
                      <td class="fw-600">${Utils.esc(s.coilCode)}</td>
                      <td>${Utils.esc(s.companyName)}</td>
                      <td>${Utils.esc(s.employee)}</td>
                      <td>${Utils.formatDate(s.date)}</td>
                      <td>${Utils.esc(s.time)}</td>
                      <td><span class="badge ${loaded ? 'badge-gray' : 'badge-gold'}">${loaded ? 'تم تحميلها' : 'مصروفة'}</span></td>
                      <td>${!loaded && coil ? `<button class="btn btn-success btn-sm" onclick="Sales.openLoading('${s.coilId}')">تحميل</button>` : ''}</td>
                    </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>
    `;
  },

  /* ============ التحميل ============ */
  openLoading(presetCoilId = null) {
    /* جمع البكر المصروفة وغير محملة */
    const sales = Storage.list('sales').filter(s => {
      const loaded = Storage.list('shipments').find(sh => sh.coils && sh.coils.includes(s.coilId));
      return !loaded;
    });

    if (!sales.length) {
      Toast.info('لا يوجد', 'لا توجد بكر مصروفة وجاهزة للتحميل');
      return;
    }

    const body = `
      <form id="loadingForm">
        <div class="form-grid mb-3">
          <div class="form-group">
            <label>رقم أمر التحميل <span class="req">*</span></label>
            <input type="text" name="orderNumber" required class="form-control" value="LD-${new Date().getTime().toString().slice(-6)}">
          </div>
          <div class="form-group">
            <label>الشركة <span class="req">*</span></label>
            <select name="companyId" id="loadCompanySelect" required class="form-control" onchange="Sales.filterLoadCoils()">
              ${[...new Set(sales.map(s => s.companyId))].map(cid => {
                const co = Storage.find('companies', cid);
                return co ? `<option value="${cid}">${Utils.esc(co.name)}</option>` : '';
              }).join('')}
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
            <label>اسم السائق <span class="req">*</span></label>
            <input type="text" name="driver" required class="form-control" placeholder="اسم السائق">
          </div>
        </div>

        <h4 class="mb-2" style="color:var(--c-navy)">اختر البكر للتحميل</h4>
        <div id="loadCoilsList" style="max-height:300px;overflow-y:auto;border:1px solid var(--c-border);border-radius:8px;padding:10px"></div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-success" onclick="Sales.confirmLoading(${presetCoilId ? `'${presetCoilId}'` : 'null'})">تأكيد التحميل</button>
    `;
    Modal.open('🚚 تحميل سيارة', body, footer, 'lg');

    this.filterLoadCoils(presetCoilId);
  },

  filterLoadCoils(presetCoilId = null) {
    const cid = document.getElementById('loadCompanySelect').value;
    const list = document.getElementById('loadCoilsList');
    if (!cid) {
      list.innerHTML = '<p class="text-muted">اختر الشركة أولاً</p>';
      return;
    }
    const sales = Storage.list('sales').filter(s => {
      const loaded = Storage.list('shipments').find(sh => sh.coils && sh.coils.includes(s.coilId));
      return !loaded && s.companyId === cid;
    });

    if (!sales.length) {
      list.innerHTML = '<p class="text-muted">لا توجد بكر مصروفة لهذه الشركة</p>';
      return;
    }

    list.innerHTML = sales.map(s => {
      const coil = Storage.find('coils', s.coilId);
      if (!coil) return '';
      const checked = presetCoilId === coil.id ? 'checked' : '';
      return `<label class="checkbox-item ${checked ? 'checked' : ''}" style="display:block;margin-bottom:6px">
        <input type="checkbox" name="loadCoils" value="${coil.id}" ${checked} onchange="this.closest('.checkbox-item').classList.toggle('checked', this.checked)">
        <span style="flex:1">
          <strong>${Utils.esc(coil.code)}</strong> - ${Utils.esc(coil.size)} • ${Utils.esc(coil.gram)} • ${Utils.formatNum(coil.weight)} كجم • ${coil.joints} وصلات
        </span>
      </label>`;
    }).join('');
  },

  confirmLoading(presetCoilId = null) {
    const form = document.getElementById('loadingForm');
    const fd = new FormData(form);
    const data = {
      orderNumber: fd.get('orderNumber'),
      companyId: fd.get('companyId'),
      date: fd.get('date'),
      time: fd.get('time'),
      vehicle: fd.get('vehicle'),
      driver: fd.get('driver')
    };
    const coilIds = fd.getAll('loadCoils');

    if (!data.orderNumber || !data.companyId || !data.vehicle || !data.driver) {
      Toast.error('بيانات ناقصة', 'أكمل البيانات الأساسية');
      return;
    }
    if (!coilIds.length) {
      Toast.error('لا يوجد بكر', 'اختر بكر واحدة على الأقل');
      return;
    }

    const company = Storage.find('companies', data.companyId);
    const coils = coilIds.map(id => Storage.find('coils', id)).filter(Boolean);
    const totalWeight = coils.reduce((s, c) => s + (c.weight || 0), 0);
    const sizes = [...new Set(coils.map(c => c.size))];
    const grams = [...new Set(coils.map(c => c.gram))];
    const types = [...new Set(coils.map(c => c.type))];

    const user = Auth.currentUser();
    const shipment = {
      id: Utils.uid('sh'),
      ...data,
      companyName: company.name,
      coils: coilIds,
      coilCodes: coils.map(c => c.code),
      totalWeight,
      sizes,
      grams,
      types,
      coilCount: coils.length,
      loadedBy: user.name,
      loadedById: user.id,
      createdAt: Utils.nowDateTime()
    };
    Storage.insert('shipments', shipment);

    /* تحديث حالة كل بكر إلى "loaded" */
    coilIds.forEach(id => {
      Storage.update('coils', id, { status: 'loaded' });
      Audit.log('load', 'coil', id, {
        notes: `تحميل البكرة على السيارة ${data.vehicle} - أمر ${data.orderNumber}`
      });
    });

    Audit.log('load', 'shipment', shipment.id, {
      notes: `تحميل ${coils.length} بكرة للشركة ${company.name} على السيارة ${data.vehicle}`
    });

    Toast.success('تم التحميل', `تم تحميل ${coils.length} بكرة (${Utils.formatNum(totalWeight,1)} كجم) على السيارة ${data.vehicle}`);
    Modal.close();
    this._renderShipments();
    this._renderDispatched();
    App.updateNotifBadge();
  },

  /* ============ عرض الشحنات ============ */
  _renderShipments() {
    const container = document.getElementById('tab-shipments'); if (!container) return;
    const shipments = Storage.list('shipments').slice().reverse();
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>🚚 الشحنات المحملة (${shipments.length})</h3>
          ${shipments.length ? `<button class="btn btn-success" onclick="Sales.openLoading()">+ تجهيز شحنة</button>` : ''}
        </div>
        <div class="card-body" style="padding:0">
          ${!shipments.length ? `<div class="empty-state"><div class="empty-icon">🚚</div><p>لا توجد شحنات محملة بعد</p></div>` : `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>أمر التحميل</th><th>الشركة</th><th>التاريخ</th><th>السيارة</th><th>السائق</th><th>عدد البكر</th><th>إجمالي الوزن</th><th></th></tr></thead>
                <tbody>
                  ${shipments.map(s => `<tr>
                    <td class="fw-600">${Utils.esc(s.orderNumber)}</td>
                    <td>${Utils.esc(s.companyName)}</td>
                    <td>${Utils.formatDate(s.date)} ${s.time}</td>
                    <td>${Utils.esc(s.vehicle)}</td>
                    <td>${Utils.esc(s.driver)}</td>
                    <td>${s.coilCount}</td>
                    <td>${Utils.formatNum(s.totalWeight,1)} كجم</td>
                    <td><button class="btn btn-outline btn-sm" onclick="Sales.viewShipment('${s.id}')">عرض</button></td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>
    `;
  },

  viewShipment(id) {
    const s = Storage.find('shipments', id);
    if (!s) return;
    const coils = s.coils.map(cid => Storage.find('coils', cid)).filter(Boolean);
    const body = `
      <div class="grid-2 mb-3">
        <table class="data-table">
          <tr><th>أمر التحميل</th><td class="fw-600">${Utils.esc(s.orderNumber)}</td></tr>
          <tr><th>الشركة</th><td>${Utils.esc(s.companyName)}</td></tr>
          <tr><th>التاريخ</th><td>${Utils.formatDateAr(s.date)} ${s.time}</td></tr>
          <tr><th>السيارة</th><td>${Utils.esc(s.vehicle)}</td></tr>
          <tr><th>السائق</th><td>${Utils.esc(s.driver)}</td></tr>
          <tr><th>عدد البكر</th><td>${s.coilCount}</td></tr>
          <tr><th>إجمالي الوزن</th><td>${Utils.formatNum(s.totalWeight,1)} كجم</td></tr>
          <tr><th>المقاسات</th><td>${s.sizes.join('، ')}</td></tr>
          <tr><th>الجرامات</th><td>${s.grams.join('، ')}</td></tr>
          <tr><th>الأنواع</th><td>${s.types.join('، ')}</td></tr>
          <tr><th>المُحمّل</th><td>${Utils.esc(s.loadedBy)}</td></tr>
        </table>
      </div>
      <h4 class="mb-2">البكر المحملة (${coils.length})</h4>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>الكود</th><th>المقاس</th><th>الجرام</th><th>النوع</th><th>الوزن</th><th>الوصلات</th></tr></thead>
          <tbody>
            ${coils.map(c => `<tr>
              <td class="fw-600">${Utils.esc(c.code)}</td><td>${Utils.esc(c.size)}</td><td>${Utils.esc(c.gram)}</td>
              <td>${Utils.esc(c.type)}</td><td>${Utils.formatNum(c.weight)} كجم</td><td>${c.joints}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
    const footer = `<button class="btn btn-ghost" onclick="Modal.close()">إغلاق</button>`;
    Modal.open(`الشحنة ${s.orderNumber}`, body, footer, 'lg');
  },

  /* ============================================================
     طلبات البيع
  ============================================================ */
  _renderOrders() {
    const container = document.getElementById('tab-orders'); if (!container) return;
    const orders = Storage.list('salesOrders').slice().reverse();
    const stMap = { open: 'مفتوح', quoted: 'بعروض أسعار', invoiced: 'تم فاتورة', cancelled: 'ملغي', delivered: 'تم التسليم' };
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>📋 طلبات البيع (${orders.filter(o => o.status === 'open').length} مفتوحة)</h3>
          ${Auth.can('sales') || Auth.isAdmin() ? `<button class="btn btn-primary" onclick="Sales.openOrderForm()">+ طلب بيع جديد</button>` : ''}
        </div>
        <div class="card-body" style="padding:0">
          ${orders.length === 0 ? '<div class="empty-state"><p>لا توجد طلبات بيع</p></div>' : `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الرقم</th><th>العميل</th><th>التاريخ</th><th>الأصناف المطلوبة</th><th>الحالة</th><th></th></tr></thead>
              <tbody>
                ${orders.map(o => `<tr>
                  <td class="fw-600">${Utils.esc(o.no)}</td>
                  <td>${Utils.esc(DB.customerName(o.customerId) || '—')}</td>
                  <td>${Utils.formatDate(o.date)}</td>
                  <td style="font-size:12px">${Utils.esc(o.items || '—')}</td>
                  <td><span class="badge ${o.status === 'open' ? 'badge-blue' : o.status === 'invoiced' ? 'badge-green' : 'badge-gray'}">${stMap[o.status] || o.status}</span></td>
                  <td>
                    <div class="row-actions">
                      <button class="btn btn-outline btn-sm" onclick="Modal.close(); Sales.openInvoiceForm(null, '${o.customerId}')">إنشاء فاتورة</button>
                      ${o.status === 'open' && (Auth.can('sales') || Auth.isAdmin()) ? `<button class="btn btn-ghost btn-sm" onclick="Sales.cancelOrder('${o.id}')">إلغاء</button>` : ''}
                    </div>
                  </td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>`}
        </div>
      </div>
    `;
  },

  openOrderForm() {
    const customers = Storage.list('customers').filter(c => c.active);
    if (!customers.length) return Toast.warning('لا يوجد عملاء', 'أضف عميلاً أولاً');
    const body = `
      <form id="orderForm">
        <div class="form-grid">
          <div class="form-group">
            <label>العميل <span class="req">*</span></label>
            <select name="customerId" required class="form-control">
              ${customers.map(c => `<option value="${c.id}">${Utils.esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>التاريخ <span class="req">*</span></label>
            <input type="date" name="date" required value="${Utils.today()}" class="form-control">
          </div>
        </div>
        <div class="form-group mt-2">
          <label>الأصناف المطلوبة (جرام/مقاس/كمية بالطن) <span class="req">*</span></label>
          <textarea name="items" rows="3" required class="form-control" placeholder="مثال: فلوت 125 - مقاس 190 - 2 طن"></textarea>
        </div>
        <div class="form-group">
          <label>ملاحظات</label>
          <textarea name="notes" rows="2" class="form-control"></textarea>
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Sales.saveOrder()">حفظ الطلب</button>
    `;
    Modal.open('طلب بيع جديد', body, footer, 'md');
  },

  saveOrder() {
    const fd = new FormData(document.getElementById('orderForm'));
    const user = Auth.currentUser();
    const order = {
      id: Utils.uid('so'),
      no: DB.nextNo('order'),
      customerId: fd.get('customerId'),
      date: fd.get('date'),
      items: fd.get('items') || '',
      notes: fd.get('notes') || '',
      status: 'open',
      createdBy: user?.id,
      createdByName: user?.name || '',
      createdAt: Utils.nowDateTime()
    };
    Storage.insert('salesOrders', order);
    Audit.log('create', 'salesOrder', order.id, { newValue: order.no, notes: `طلب بيع ${order.no}` });
    Toast.success('تم الحفظ', `طلب البيع ${order.no}`);
    Modal.close();
    this._renderOrders();
  },

  cancelOrder(id) {
    const o = Storage.find('salesOrders', id);
    if (!o) return;
    Modal.confirm(`إلغاء الطلب ${o.no}؟`, () => {
      Storage.update('salesOrders', id, { status: 'cancelled' });
      Audit.log('cancel', 'salesOrder', id, { notes: `إلغاء الطلب ${o.no}` });
      Toast.success('تم', 'تم إلغاء الطلب');
      this._renderOrders();
    });
  },

  /* ============================================================
     عروض الأسعار
  ============================================================ */
  _renderQuotations() {
    const container = document.getElementById('tab-quotations'); if (!container) return;
    const quotations = Storage.list('quotations').slice().reverse();
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>📑 عروض الأسعار (${quotations.length})</h3>
          ${Auth.can('sales') || Auth.isAdmin() ? `<button class="btn btn-primary" onclick="Sales.openQuotationForm()">+ عرض سعر جديد</button>` : ''}
        </div>
        <div class="card-body" style="padding:0">
          ${quotations.length === 0 ? '<div class="empty-state"><p>لا توجد عروض أسعار</p></div>' : `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الرقم</th><th>العميل</th><th>التاريخ</th><th>التفاصيل</th><th>السعر/طن</th><th>الصلاحية</th><th>الحالة</th><th></th></tr></thead>
              <tbody>
                ${quotations.map(q => {
                  const expired = q.validUntil && q.validUntil < Utils.today();
                  return `<tr>
                    <td class="fw-600">${Utils.esc(q.no)}</td>
                    <td>${Utils.esc(DB.customerName(q.customerId) || '—')}</td>
                    <td>${Utils.formatDate(q.date)}</td>
                    <td style="font-size:12px">${Utils.esc(q.items || '—')}</td>
                    <td>${Utils.money(q.pricePerTon)} /طن</td>
                    <td>${Utils.formatDate(q.validUntil)}</td>
                    <td><span class="badge ${q.status === 'approved' ? 'badge-green' : expired ? 'badge-red' : 'badge-blue'}">${{ draft: 'مسودة', approved: 'معتمد', converted: 'حُول لطلب', cancelled: 'ملغي' }[q.status] || (expired ? 'منتهي' : q.status)}</span></td>
                    <td>
                      <div class="row-actions">
                        ${q.status === 'draft' && (Auth.can('sales') || Auth.isAdmin()) ? `<button class="btn btn-success btn-sm" onclick="Sales.approveQuotation('${q.id}')">اعتماد</button>` : ''}
                        ${q.status === 'approved' && (Auth.can('sales') || Auth.isAdmin()) ? `<button class="btn btn-primary btn-sm" onclick="Sales.convertQuotation('${q.id}')">تحويل لطلب بيع</button>` : ''}
                      </div>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>`}
        </div>
      </div>
    `;
  },

  openQuotationForm() {
    const customers = Storage.list('customers').filter(c => c.active);
    if (!customers.length) return Toast.warning('لا يوجد عملاء', 'أضف عميلاً أولاً');
    const body = `
      <form id="quotationForm">
        <div class="form-grid">
          <div class="form-group">
            <label>العميل <span class="req">*</span></label>
            <select name="customerId" required class="form-control">
              ${customers.map(c => `<option value="${c.id}">${Utils.esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>التاريخ <span class="req">*</span></label>
            <input type="date" name="date" required value="${Utils.today()}" class="form-control">
          </div>
          <div class="form-group">
            <label>صالح حتى <span class="req">*</span></label>
            <input type="date" name="validUntil" required value="${new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)}" class="form-control">
          </div>
          <div class="form-group">
            <label>السعر / الطن <span class="req">*</span></label>
            <input type="number" name="pricePerTon" step="0.01" min="0" required class="form-control">
          </div>
          <div class="form-group">
            <label>الخصم %</label>
            <input type="number" name="discountPct" step="0.01" min="0" max="100" value="0" class="form-control">
          </div>
        </div>
        <div class="form-group mt-2">
          <label>الأصناف والتفاصيل <span class="req">*</span></label>
          <textarea name="items" rows="3" required class="form-control" placeholder="مثال: فلوت 125 مقاس 190 و220 - 5 طن"></textarea>
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Sales.saveQuotation()">حفظ العرض</button>
    `;
    Modal.open('عرض سعر جديد', body, footer, 'md');
  },

  saveQuotation() {
    const fd = new FormData(document.getElementById('quotationForm'));
    const user = Auth.currentUser();
    const q = {
      id: Utils.uid('qt'),
      no: DB.nextNo('quotation'),
      customerId: fd.get('customerId'),
      date: fd.get('date'),
      validUntil: fd.get('validUntil'),
      pricePerTon: Utils.toNum(fd.get('pricePerTon')),
      discountPct: Utils.toNum(fd.get('discountPct')),
      items: fd.get('items') || '',
      status: 'draft',
      createdBy: user?.id,
      createdAt: Utils.nowDateTime()
    };
    Storage.insert('quotations', q);
    Audit.log('create', 'quotation', q.id, { newValue: q.no, notes: `عرض سعر ${q.no}` });
    Toast.success('تم الحفظ', `عرض السعر ${q.no}`);
    Modal.close();
    this._renderQuotations();
  },

  approveQuotation(id) {
    const q = Storage.find('quotations', id);
    if (!q) return;
    Storage.update('quotations', id, { status: 'approved', approvedAt: Utils.nowDateTime() });
    Audit.log('approve', 'quotation', id, { notes: `اعتماد عرض السعر ${q.no}` });
    Toast.success('تم الاعتماد', `عرض السعر ${q.no} معتمد ويمكن تحويله لطلب`);
    this._renderQuotations();
  },

  convertQuotation(id) {
    const q = Storage.find('quotations', id);
    if (!q) return;
    Storage.update('quotations', id, { status: 'converted' });
    const order = {
      id: Utils.uid('so'),
      no: DB.nextNo('order'),
      customerId: q.customerId,
      date: Utils.today(),
      items: q.items,
      notes: `من عرض السعر ${q.no} - سعر ${Utils.money(q.pricePerTon)}/طن`,
      quotationId: q.id,
      status: 'open',
      createdAt: Utils.nowDateTime()
    };
    Storage.insert('salesOrders', order);
    Audit.log('create', 'salesOrder', order.id, { newValue: order.no, notes: `تحويل عرض ${q.no} لطلب بيع ${order.no}` });
    Toast.success('تم التحويل', `عرض ${q.no} → طلب بيع ${order.no}`);
    this._renderQuotations();
    this._renderOrders();
  },

  /* ============================================================
     فواتير البيع
  ============================================================ */
  INVOICE_STATUS: {
    draft: { label: 'مسودة', badge: 'badge-gray' },
    approved: { label: 'معتمدة', badge: 'badge-green' },
    cancelled: { label: 'ملغاة', badge: 'badge-red' },
    returned_partial: { label: 'بها مرتجع', badge: 'badge-gold' }
  },

  _renderInvoices() {
    const container = document.getElementById('tab-invoices'); if (!container) return;
    const invoices = Storage.list('invoices').slice().reverse();
    const cur = Storage.obj('settings').currency || 'ج.م';
    const total = invoices.filter(i => i.status === 'approved').reduce((s, i) => s + Utils.toNum(i.total), 0);
    const unpaid = invoices.filter(i => i.status === 'approved').reduce((s, i) => s + (Utils.toNum(i.total) - Utils.toNum(i.paid || 0)), 0);

    container.innerHTML = `
      <div class="stats-grid mb-4">
        <div class="stat-card is-blue"><div class="stat-icon">📄</div><div class="stat-label">عدد الفواتير</div><div class="stat-value">${invoices.length}</div></div>
        <div class="stat-card is-green"><div class="stat-icon">Σ</div><div class="stat-label">إجمالي المبيعات</div><div class="stat-value">${Utils.money(total, 0)}</div><div class="stat-foot">${cur}</div></div>
        <div class="stat-card is-red"><div class="stat-icon">!</div><div class="stat-label">فواتير غير مسددة</div><div class="stat-value">${Utils.money(unpaid, 0)}</div><div class="stat-foot">${cur}</div></div>
      </div>
      <div class="card">
        <div class="card-header">
          <h3>📄 فواتير البيع</h3>
          <div class="actions">
            ${Auth.can('sales') || Auth.isAdmin() ? `<button class="btn btn-primary" onclick="Sales.openInvoiceForm()">+ فاتورة بيع جديدة</button>` : ''}
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <div class="filter-bar" style="padding:14px 20px 0">
            <input type="text" id="invSearch" placeholder="بحث برقم الفاتورة أو العميل..." class="form-control form-control-sm">
          </div>
          <div class="table-wrap mt-3">
            <table class="data-table">
              <thead><tr><th>الرقم</th><th>العميل</th><th>التاريخ</th><th>نوعها</th><th>البكر</th><th>الوزن</th><th>الإجمالي</th><th>المدفوع</th><th>المتبقي</th><th>الحالة</th><th></th></tr></thead>
              <tbody id="invTbody">
                ${invoices.length === 0 ? '<tr><td colspan="11"><div class="empty-state"><p>لا توجد فواتير بيع بعد</p></div></td></tr>' : ''}
                ${invoices.map(i => {
                  const st = this.INVOICE_STATUS[i.status] || { label: i.status, badge: 'badge-gray' };
                  const rem = Math.round((Utils.toNum(i.total) - Utils.toNum(i.paid || 0)) * 100) / 100;
                  return `<tr data-isearch="${Utils.esc((i.no + ' ' + (i.customerName || DB.customerName(i.customerId))).toLowerCase())}">
                    <td class="fw-600">${Utils.esc(i.no)}</td>
                    <td>${Utils.esc(i.customerName || DB.customerName(i.customerId) || '—')}</td>
                    <td>${Utils.formatDate(i.date)}</td>
                    <td>${i.taxType === 'tax' ? '<span class="badge badge-blue">ضريبية</span>' : '<span class="badge badge-gray">غير ضريبية</span>'}</td>
                    <td>${(i.lines || []).length}</td>
                    <td>${Utils.formatNum((i.lines || []).reduce((s, l) => s + Utils.toNum(l.weight), 0), 1)} كجم</td>
                    <td class="fw-600">${Utils.money(i.total)}</td>
                    <td>${Utils.money(i.paid || 0)}</td>
                    <td style="color:${rem > 0 ? 'var(--c-red)' : 'var(--c-green)'}">${Utils.money(rem)}</td>
                    <td><span class="badge ${st.badge}">${st.label}</span></td>
                    <td>
                      <div class="row-actions">
                        <button class="btn btn-outline btn-sm" onclick="Sales.viewInvoice('${i.id}')">عرض</button>
                        ${i.status === 'approved' ? `<button class="btn btn-outline btn-sm" onclick="Print.doc('invoice', '${i.id}')">🖨</button>` : ''}
                        ${i.status === 'draft' && (Auth.can('sales') || Auth.isAdmin()) ? `<button class="btn btn-success btn-sm" onclick="Sales.approveInvoice('${i.id}')">اعتماد</button>` : ''}
                        ${i.status === 'draft' ? `<button class="btn btn-ghost btn-sm" onclick="Sales.cancelInvoice('${i.id}')">إلغاء</button>` : ''}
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
    document.getElementById('invSearch').addEventListener('input', Utils.debounce(() => {
      const q = document.getElementById('invSearch').value.toLowerCase().trim();
      document.querySelectorAll('#invTbody tr[data-isearch]').forEach(tr => {
        tr.style.display = !q || tr.dataset.isearch.includes(q) ? '' : 'none';
      });
    }, 250));
  },

  openInvoiceForm(invoiceId = null, presetCustomerId = null) {
    const edit = invoiceId ? Storage.find('invoices', invoiceId) : null;
    if (edit && edit.status !== 'draft') return Toast.error('غير مسموح', 'لا يمكن تعديل فاتورة معتمدة');
    const customers = Storage.list('customers').filter(c => c.active);
    if (!customers.length) return Toast.warning('لا يوجد عملاء', 'أضف عميلاً من قسم العملاء أولاً');

    /* البكر المتاحة للفوترة: متاحة أو محجوزة بدون فاتورة */
    const coils = Storage.list('coils').filter(c =>
      !c.archived && ['available', 'reserved'].includes(c.status) && !c.invoiceId && (c.weight || 0) > 0
    );

    const settings = Storage.obj('settings');
    const vatRate = Utils.toNum(settings.vatRate);
    const cur = settings.currency || 'ج.م';

    const body = `
      <form id="invoiceForm">
        <div class="form-grid mb-3">
          <div class="form-group">
            <label>العميل <span class="req">*</span></label>
            <select name="customerId" id="invCust" required class="form-control" onchange="Sales._checkCredit()">
              ${customers.map(c => `<option value="${c.id}" ${edit && edit.customerId === c.id ? 'selected' : presetCustomerId === c.id ? 'selected' : ''}>${Utils.esc(c.name)} (رصيده: ${Utils.money(DB.customerBalance(c.id), 0)})</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>التاريخ <span class="req">*</span></label>
            <input type="date" name="date" required value="${edit ? edit.date : Utils.today()}" class="form-control">
          </div>
          <div class="form-group">
            <label>نوع الفاتورة</label>
            <select name="taxType" class="form-control">
              <option value="nontax" ${edit && edit.taxType === 'nontax' ? 'selected' : ''}>غير ضريبية</option>
              <option value="tax" ${edit && edit.taxType === 'tax' ? 'selected' : ''}>ضريبية (${vatRate}%)</option>
            </select>
          </div>
          <div class="form-group">
            <label>سعر الطن الافتراضي (${cur})</label>
            <input type="number" name="defaultPrice" id="invDefaultPrice" step="0.01" min="0" value="" class="form-control" placeholder="يُطبق على البكر المحددة" oninput="Sales._applyDefaultPrice()">
          </div>
        </div>
        ${coils.length === 0 ? '<div class="alert alert-warning">لا توجد بكر متاحة للفوترة - استلم بكر في المخزن أولاً</div>' : `
        <h4 class="mb-2">اختر البكر وحدد سعر الطن لكل بكرة</h4>
        <div class="table-wrap" style="max-height:280px;overflow-y:auto;border:1px solid var(--c-border);border-radius:8px">
          <table class="data-table">
            <thead><tr><th>تحديد</th><th>الكود</th><th>المقاس</th><th>الجرام</th><th>الوزن كجم</th><th>تكلفة البكرة</th><th>سعر الطن</th><th>القيمة</th></tr></thead>
            <tbody>
              ${coils.map(c => `<tr>
                <td><input type="checkbox" name="invCoils" value="${c.id}" ${edit && (edit.lines || []).some(l => l.coilId === c.id) ? 'checked' : ''} onchange="Sales._recalcInvoice(this)"></td>
                <td class="fw-600">${Utils.esc(c.code)}</td>
                <td>${Utils.esc(c.size)}</td>
                <td>${Utils.esc(c.gram)}</td>
                <td>${Utils.formatNum(c.weight, 1)}</td>
                <td style="font-size:11px">${c.unitCost ? Utils.money(c.unitCost) : '—'}</td>
                <td><input type="number" step="0.01" min="0" class="form-control form-control-sm" style="max-width:100px" id="price_${c.id}" value="${edit && (edit.lines || []).some(l => l.coilId === c.id) ? (edit.lines.find(l => l.coilId === c.id).unitPrice) : ''}" oninput="Sales._recalcInvoice(this)"></td>
                <td id="amt_${c.id}" style="font-size:12px">—</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>`}
        <div class="form-grid mt-3" style="grid-template-columns: repeat(4,1fr)">
          <div class="form-group">
            <label>الخصم</label>
            <input type="number" name="discount" id="invDiscount" step="0.01" value="${edit ? edit.discount || 0 : 0}" class="form-control" oninput="Sales._recalcTotals()">
          </div>
          <div class="form-group">
            <label>الضريبة</label>
            <input type="text" id="invVatOut" class="form-control" readonly>
          </div>
          <div class="form-group">
            <label>الإجمالي النهائي</label>
            <input type="text" id="invTotalOut" class="form-control fw-600" readonly>
          </div>
          <div class="form-group">
            <label>المدفوع الآن</label>
            <input type="number" name="paid" id="invPaid" step="0.01" value="${edit ? edit.paid || 0 : 0}" class="form-control" oninput="Sales._recalcTotals()">
          </div>
        </div>
        <div class="alert alert-info mt-2" id="invCreditHint" style="margin-top:8px"></div>
        <div class="form-group mt-2">
          <label>ملاحظات</label>
          <textarea name="notes" rows="2" class="form-control">${edit ? Utils.esc(edit.notes || '') : ''}</textarea>
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Sales.saveInvoice('draft')">حفظ كمسودة</button>
      <button class="btn btn-success" onclick="Sales.saveInvoice('approved')">حفظ واعتماد وترحيل</button>
    `;
    Modal.open(edit ? 'تعديل فاتورة ' + edit.no : 'فاتورة بيع جديدة', body, footer, 'lg');
    this._recalcTotals();
    this._checkCredit();
  },

  _applyDefaultPrice() {
    const price = Utils.toNum(document.getElementById('invDefaultPrice').value);
    if (price <= 0) return;
    document.querySelectorAll('input[name="invCoils"]:checked').forEach(cb => {
      const pid = document.getElementById('price_' + cb.value);
      if (pid && Utils.toNum(pid.value) === 0) pid.value = price;
    });
    this._recalcTotals();
  },

  _selectedLines() {
    const lines = [];
    document.querySelectorAll('input[name="invCoils"]:checked').forEach(cb => {
      const c = Storage.find('coils', cb.value);
      if (!c) return;
      const priceInput = document.getElementById('price_' + c.id);
      const unitPrice = Utils.toNum(priceInput ? priceInput.value : 0);
      const amount = Math.round((Utils.toNum(c.weight) / 1000) * unitPrice * 100) / 100;
      lines.push({
        coilId: c.id, code: c.code, size: c.size, gram: c.gram, type: c.type,
        weight: Utils.toNum(c.weight), unitPrice, amount
      });
      const amtCell = document.getElementById('amt_' + c.id);
      if (amtCell) amtCell.textContent = unitPrice > 0 ? Utils.money(amount) : 'أدخل السعر';
    });
    return lines;
  },

  _recalcInvoice() {
    /* تعبئة الأسعار الفارغة للبكر المحددة من السعر الافتراضي */
    const def = Utils.toNum(document.getElementById('invDefaultPrice')?.value);
    if (def > 0) {
      document.querySelectorAll('input[name="invCoils"]:checked').forEach(cb => {
        const pid = document.getElementById('price_' + cb.value);
        if (pid && Utils.toNum(pid.value) === 0) pid.value = def;
      });
    }
    this._recalcTotals();
  },

  _recalcTotals() {
    const lines = this._selectedLines();
    const discount = Utils.toNum(document.getElementById('invDiscount')?.value);
    const taxType = document.querySelector('#invoiceForm select[name="taxType"]')?.value;
    const settings = Storage.obj('settings');
    const vatRate = taxType === 'tax' ? Utils.toNum(settings.vatRate) : 0;
    const subtotal = lines.reduce((s, l) => s + l.amount, 0);
    const total = Math.max(subtotal - discount, 0);
    const vat = Math.round(total * vatRate / 100 * 100) / 100;
    const finalTotal = total + vat;
    const vatOut = document.getElementById('invVatOut');
    const totalOut = document.getElementById('invTotalOut');
    if (vatOut) vatOut.value = Utils.money(vat);
    if (totalOut) totalOut.value = Utils.money(finalTotal);
    this._checkCredit(finalTotal);
  },

  _checkCredit(newTotal = null) {
    const custId = document.querySelector('#invoiceForm select[name="invCust"]')?.value;
    const hint = document.getElementById('invCreditHint');
    if (!custId || !hint) return;
    const cust = Storage.find('customers', custId);
    if (!cust) return;
    const bal = DB.customerBalance(custId);
    const limit = Utils.toNum(cust.creditLimit);
    const total = newTotal !== null ? newTotal : Utils.toNum(document.getElementById('invTotalOut')?.value);
    if (limit > 0 && bal + total > limit) {
      hint.className = 'alert alert-danger mt-2';
      hint.innerHTML = `⚠ تجاوز حد الائتمان: الرصيد الحالي ${Utils.money(bal)} + الفاتورة ${Utils.money(total)} = ${Utils.money(bal + total)} والحد ${Utils.money(limit)}. لن يسمح الاعتماد إلا للمدير.`;
    } else {
      hint.className = 'alert alert-info mt-2';
      hint.innerHTML = `الرصيد الحالي للعميل: ${Utils.money(bal)} ${Utils.esc(Storage.obj('settings').currency || 'ج.م')}${limit > 0 ? ` • حد الائتمان: ${Utils.money(limit)}` : ' • بدون حد ائتمان'}`;
    }
  },

  saveInvoice(status) {
    const form = document.getElementById('invoiceForm');
    const fd = new FormData(form);
    const lines = this._selectedLines();
    if (!lines.length) return Toast.error('لا توجد بكر', 'حدد بكرة واحدة على الأقل وأدخل سعرها');
    const missingPrice = lines.find(l => l.unitPrice <= 0);
    if (missingPrice) return Toast.error('سعر ناقص', `أدخل سعر الطن للبكرة ${missingPrice.code}`);

    const custId = fd.get('customerId');
    const cust = Storage.find('customers', custId);
    const settings = Storage.obj('settings');
    const discount = Utils.toNum(fd.get('discount'));
    const taxType = fd.get('taxType');
    const vatRate = taxType === 'tax' ? Utils.toNum(settings.vatRate) : 0;
    const subtotal = lines.reduce((s, l) => s + l.amount, 0);
    const net = Math.max(subtotal - discount, 0);
    const vat = Math.round(net * vatRate / 100 * 100) / 100;
    const total = Math.round((net + vat) * 100) / 100;
    const paid = Math.min(Utils.toNum(fd.get('paid')), total);
    const user = Auth.currentUser();

    /* فحص حد الائتمان عند الاعتماد (المدير يتجاوز) */
    if (status === 'approved') {
      const custBal = DB.customerBalance(custId);
      const limit = Utils.toNum(cust.creditLimit);
      if (limit > 0 && custBal + total > limit && !Auth.isAdmin()) {
        return Toast.error('تجاوز حد الائتمان', `الرصيد ${Utils.money(custBal)} + الفاتورة ${Utils.money(total)} يتجاوز الحد ${Utils.money(limit)}. اعتمادها يحتاج المدير.`);
      }
      /* رصيد الخزينة مع مدفوع نقدي يتحقق في الترحيل */
    }

    let inv;
    if (this._editingInvoiceId) {
      inv = Storage.find('invoices', this._editingInvoiceId);
      Storage.update('invoices', inv.id, {
        customerId: custId, customerName: cust ? cust.name : '',
        date: fd.get('date'), taxType, lines, discount, vat, vatRate,
        total, paid, notes: fd.get('notes') || ''
      });
      inv = Storage.find('invoices', inv.id);
    } else {
      inv = {
        id: Utils.uid('inv'),
        no: DB.nextNo('invoice'),
        customerId: custId,
        customerName: cust ? cust.name : '',
        date: fd.get('date'),
        taxType,
        lines,
        discount,
        vat,
        vatRate,
        total,
        paid,
        notes: fd.get('notes') || '',
        status: 'draft',
        cogs: 0,
        createdBy: user?.id,
        createdByName: user?.name || '',
        createdAt: Utils.nowDateTime()
      };
      Storage.insert('invoices', inv);
      Audit.log('create', 'invoice', inv.id, { newValue: inv.no, notes: `فاتورة بيع ${inv.no} - ${lines.length} بكرة` });
    }
    this._editingInvoiceId = null;

    if (status === 'approved') {
      this._approveInvoiceInternal(inv.id, paid);
    } else {
      Toast.success('تم الحفظ', `مسودة الفاتورة ${inv.no}`);
    }
    Modal.close();
    this._renderInvoices();
    App.updateNotifBadge();
  },

  /* اعتماد الفاتورة: حجز البكر + قيد البيع + COGS + سند قبض إن مدفوع */
  _approveInvoiceInternal(invId, paidNow) {
    const inv = Storage.find('invoices', invId);
    if (!inv || inv.status === 'approved') return;
    const user = Auth.currentUser();
    const date = inv.date;

    /* البكر: حجز قوي على الفاتورة - لا صرف من المخزن قبل التحميل الفعلي */
    (inv.lines || []).forEach(l => {
      const coil = Storage.find('coils', l.coilId);
      if (!coil) return;
      /* إنهاء أي حجز سابق نشط على البكرة (استُبدل بحجز الفاتورة) */
      Storage.list('reservations').forEach(r => {
        if (r.coilId === l.coilId && r.status === 'active') {
          Storage.update('reservations', r.id, { status: 'invoiced', invoiceId: inv.id });
        }
      });
      Storage.update('coils', l.coilId, {
        status: 'reserved',
        invoiceId: inv.id,
        reservedForCustomer: inv.customerId
      });
      Audit.log('reserve', 'coil', l.coilId, {
        notes: `حجز البكرة ${coil.code} على الفاتورة ${inv.no} للعميل ${inv.customerName}`
      });
    });

    /* تكلفة البضاعة المباعة من تكلفة البكر */
    const cogs = Math.round((inv.lines || []).reduce((s, l) => {
      const coil = Storage.find('coils', l.coilId);
      return s + (coil ? Utils.toNum(coil.unitCost) : 0);
    }, 0) * 100) / 100;
    Storage.update('invoices', invId, { status: 'approved', approvedAt: Utils.nowDateTime(), approvedBy: user?.name, cogs });

    /* القيود: ذمم مدينة / إيرادات + ضريبة مستحقة */
    const net = Math.round((Utils.toNum(inv.total) - Utils.toNum(inv.vat)) * 100) / 100;
    const jLines = [
      { account: '1200', debit: Utils.toNum(inv.total), note: 'ذمم العميل ' + inv.customerName },
      { account: '4100', credit: net, note: 'إيراد مبيعات' }
    ];
    if (Utils.toNum(inv.vat) > 0) jLines.push({ account: '2200', credit: Utils.toNum(inv.vat), note: 'ضريبة مستحقة' });
    try {
      DB.Journal.add({
        date, refType: 'invoice', refId: inv.id,
        desc: 'فاتورة بيع ' + inv.no + ' - ' + inv.customerName,
        lines: jLines
      });
    } catch (e) {
      Toast.error('محاسبة البيع', e.message);
    }

    /* قيد تكلفة البضاعة المباعة */
    if (cogs > 0) {
      try {
        DB.Journal.add({
          date, refType: 'invoice_cogs', refId: inv.id,
          desc: 'تكلفة البضاعة المباعة - فاتورة ' + inv.no,
          lines: [
            { account: '5100', debit: cogs, note: 'COGS' },
            { account: '1340', credit: cogs, note: 'مخزون البكر المباعة' }
          ]
        });
      } catch (e) {
        Toast.error('محاسبة COGS', e.message);
      }
    }

    /* سند قبض للمدفوع */
    if (paidNow > 0) {
      const treasuries = Storage.list('treasuries').filter(t => t.active);
      if (treasuries.length) {
        try {
          DB.Treasury.addVoucher({
            type: 'receipt', treasuryId: treasuries[0].id, date,
            amount: paidNow, partyType: 'customer', partyId: inv.customerId,
            invoiceId: inv.id, method: 'cash',
            notes: 'تحصيل مع فاتورة ' + inv.no
          });
        } catch (e) {
          Toast.error('سند القبض', e.message);
        }
      }
    }

    Audit.log('approve', 'invoice', invId, {
      newValue: inv.no,
      notes: `اعتماد فاتورة بيع ${inv.no} بقيمة ${Utils.money(inv.total)} - COGS ${Utils.money(cogs)} - حجز ${(inv.lines || []).length} بكرة`
    });
    Toast.success('تم الاعتماد', `الفاتورة ${inv.no}: تم حجز البكر وترحيل القيود${paidNow > 0 ? ` وتحصيل ${Utils.money(paidNow)}` : ''}`);
    Notifications.add('info', 'فاتورة بيع معتمدة', `الفاتورة ${inv.no} للعميل ${inv.customerName} بقيمة ${Utils.money(inv.total)}`, invId, 'invoice');
  },

  approveInvoice(id) {
    const inv = Storage.find('invoices', id);
    if (!inv || inv.status !== 'draft') return;
    this._approveInvoiceInternal(id, Utils.toNum(inv.paid));
    this._renderInvoices();
  },

  cancelInvoice(id) {
    const inv = Storage.find('invoices', id);
    if (!inv) return;
    if (inv.status === 'approved') {
      /* فاتورة معتمدة: إلغاء بحركة عكسية وتحرير البكر */
      Modal.confirm(`إلغاء الفاتورة المعتمدة ${inv.no}؟ سيتم عكس قيودها وتحرير البكر المحجوزة لها.`, () => {
        ['invoice', 'invoice_cogs'].forEach(refType => {
          const je = Storage.list('journal').find(j => j.refType === refType && j.refId === id && !j.reversed);
          if (je) { try { DB.Journal.reverse(je.id, 'إلغاء الفاتورة ' + inv.no); } catch (e) { Toast.error('محاسبة', e.message); } }
        });
        (inv.lines || []).forEach(l => {
          const coil = Storage.find('coils', l.coilId);
          if (coil && coil.invoiceId === id) {
            Storage.update('coils', l.coilId, { status: 'available', invoiceId: null, reservedForCustomer: null });
          }
        });
        Storage.update('invoices', id, { status: 'cancelled', cancelledAt: Utils.nowDateTime() });
        Audit.log('cancel', 'invoice', id, { notes: `إلغاء الفاتورة ${inv.no} بحركة عكسية وتحرير البكر` });
        Toast.success('تم الإلغاء', 'تم عكس القيود وتحرير البكر');
        this._renderInvoices();
      });
    } else {
      Modal.confirm(`إلغاء مسودة الفاتورة ${inv.no}؟`, () => {
        Storage.update('invoices', id, { status: 'cancelled' });
        Audit.log('cancel', 'invoice', id, { notes: `إلغاء مسودة ${inv.no}` });
        Toast.success('تم', 'تم الإلغاء');
        this._renderInvoices();
      });
    }
  },

  viewInvoice(id) {
    const inv = Storage.find('invoices', id);
    if (!inv) return;
    const cur = Storage.obj('settings').currency || 'ج.م';
    const st = this.INVOICE_STATUS[inv.status] || {};
    const body = `
      <div class="grid-2 mb-3">
        <table class="data-table">
          <tr><th>رقم الفاتورة</th><td class="fw-600">${Utils.esc(inv.no)}</td></tr>
          <tr><th>العميل</th><td>${Utils.esc(inv.customerName || '—')}</td></tr>
          <tr><th>التاريخ</th><td>${Utils.formatDateAr(inv.date)}</td></tr>
          <tr><th>النوع</th><td>${inv.taxType === 'tax' ? 'ضريبية' : 'غير ضريبية'}</td></tr>
        </table>
        <table class="data-table">
          <tr><th>الإجمالي</th><td class="fw-600">${Utils.money(inv.total)} ${cur}</td></tr>
          <tr><th>الخصم / الضريبة</th><td>${Utils.money(inv.discount || 0)} / ${Utils.money(inv.vat || 0)}</td></tr>
          <tr><th>المدفوع</th><td>${Utils.money(inv.paid || 0)}</td></tr>
          <tr><th>المتبقي</th><td style="color:${Utils.toNum(inv.total) - Utils.toNum(inv.paid) > 0 ? 'var(--c-red)' : 'var(--c-green)'}">${Utils.money(Utils.toNum(inv.total) - Utils.toNum(inv.paid || 0))}</td></tr>
          <tr><th>COGS / مجمل الربح</th><td>${Utils.money(inv.cogs || 0)} / <strong>${Utils.money(Utils.toNum(inv.total) - Utils.toNum(inv.vat) - Utils.toNum(inv.cogs || 0))}</strong></td></tr>
          <tr><th>الحالة</th><td><span class="badge ${st.badge}">${st.label}</span></td></tr>
        </table>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>الكود</th><th>المقاس</th><th>الجرام</th><th>النوع</th><th>الوزن كجم</th><th>سعر الطن</th><th>القيمة</th></tr></thead>
          <tbody>
            ${(inv.lines || []).map(l => `<tr>
              <td class="fw-600">${Utils.esc(l.code)}</td>
              <td>${Utils.esc(l.size)}</td><td>${Utils.esc(l.gram)}</td><td>${Utils.esc(l.type)}</td>
              <td>${Utils.formatNum(l.weight, 1)}</td>
              <td>${Utils.money(l.unitPrice)}</td>
              <td>${Utils.money(l.amount)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      ${inv.notes ? `<div class="alert alert-info mt-3">${Utils.esc(inv.notes)}</div>` : ''}
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إغلاق</button>
      ${inv.status === 'approved' ? `<button class="btn btn-outline" onclick="Print.doc('invoice', '${id}')">🖨 طباعة الفاتورة</button>` : ''}
      ${inv.status === 'draft' && (Auth.can('sales') || Auth.isAdmin()) ? `<button class="btn btn-success" onclick="Modal.close(); Sales.approveInvoice('${id}')">اعتماد وترحيل</button>` : ''}
      ${inv.status === 'approved' && (Auth.can('sales') || Auth.isAdmin()) ? `<button class="btn btn-warning" onclick="Sales.openReturnForm('${id}')">↩ إنشاء مرتجع</button>` : ''}
    `;
    Modal.open('فاتورة البيع ' + inv.no, body, footer, 'lg');
  },

  /* ============================================================
     المرتجعات
  ============================================================ */
  _renderReturns() {
    const container = document.getElementById('tab-returns'); if (!container) return;
    const returns = Storage.list('returns').slice().reverse();
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>↩ مرتجعات البيع (${returns.length})</h3>
        </div>
        <div class="card-body" style="padding:0">
          ${returns.length === 0 ? '<div class="empty-state"><p>لا توجد مرتجعات</p></div>' : `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الرقم</th><th>الفاتورة الأصلية</th><th>العميل</th><th>التاريخ</th><th>البكر المرتجعة</th><th>الوزن</th><th>قيمة الإرجاع</th><th>الحالة بعد الفحص</th><th>السبب</th></tr></thead>
              <tbody>
                ${returns.map(r => `<tr>
                  <td class="fw-600">${Utils.esc(r.no)}</td>
                  <td>${Utils.esc(r.invoiceNo || '—')}</td>
                  <td>${Utils.esc(r.customerName || '—')}</td>
                  <td>${Utils.formatDate(r.date)}</td>
                  <td>${(r.lines || []).map(l => l.code).join('، ')}</td>
                  <td>${Utils.formatNum((r.lines || []).reduce((s, l) => s + Utils.toNum(l.weight), 0), 1)} كجم</td>
                  <td>${Utils.money(r.creditAmount)}</td>
                  <td><span class="badge ${r.condition === 'accepted' ? 'badge-green' : 'badge-red'}">${r.condition === 'accepted' ? 'مقبولة - عادت للمخزن' : 'مرفوضة'}</span></td>
                  <td style="font-size:12px">${Utils.esc(r.reason || '—')}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>`}
        </div>
      </div>
    `;
  },

  openReturnForm(invoiceId) {
    const inv = Storage.find('invoices', invoiceId);
    if (!inv || inv.status !== 'approved') return Toast.warning('فاتورة غير صالحة', 'المرتجع على فاتورة معتمدة فقط');
    const body = `
      <div class="alert alert-info mb-3">إنشاء مرتجع على الفاتورة <strong>${Utils.esc(inv.no)}</strong> للعميل ${Utils.esc(inv.customerName)}. سيتم تحديث المخزون والحسابات بحركة موثقة.</div>
      <form id="returnForm">
        <div class="table-wrap" style="max-height:250px;overflow-y:auto;border:1px solid var(--c-border);border-radius:8px">
          <table class="data-table">
            <thead><tr><th>إرجاع</th><th>الكود</th><th>الوزن</th><th>قيمة البكرة بالفاتورة</th></tr></thead>
            <tbody>
              ${(inv.lines || []).map(l => {
                const coil = Storage.find('coils', l.coilId);
                const canReturn = coil && ['reserved', 'dispatched', 'loaded'].includes(coil.status);
                return `<tr>
                  <td><input type="checkbox" name="retCoils" value="${l.coilId}" ${canReturn ? '' : 'disabled'} onchange="Sales._calcReturn(this)"></td>
                  <td class="fw-600">${Utils.esc(l.code)}</td>
                  <td>${Utils.formatNum(l.weight, 1)} كجم</td>
                  <td>${Utils.money(l.amount)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div class="form-grid mt-3">
          <div class="form-group">
            <label>حالة البكر بعد الفحص</label>
            <select name="condition" class="form-control">
              <option value="accepted">مقبولة - تعود للمخزن</option>
              <option value="rejected">مرفوضة - لا تعود للمخزن</option>
            </select>
          </div>
          <div class="form-group">
            <label>تاريخ الإرجاع</label>
            <input type="date" name="date" value="${Utils.today()}" class="form-control">
          </div>
          <div class="form-group">
            <label>سبب الإرجاع <span class="req">*</span></label>
            <input type="text" name="reason" required class="form-control" placeholder="مثال: عدم مطابقة مواصفات">
          </div>
        </div>
        <div class="alert alert-info mt-2" id="retTotalHint">حدد البكر المرتجعة لحساب قيمة الإرجاع</div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Sales.saveReturn('${invoiceId}')">حفظ المرتجع وتحديث الحسابات</button>
    `;
    Modal.open('مرتجع بيع - فاتورة ' + inv.no, body, footer, 'lg');
    this._retInvoice = inv;
  },

  _calcReturn() {
    const inv = this._retInvoice;
    if (!inv) return;
    let total = 0;
    document.querySelectorAll('input[name="retCoils"]:checked').forEach(cb => {
      const line = (inv.lines || []).find(l => l.coilId === cb.value);
      if (line) total += Utils.toNum(line.amount);
    });
    const hint = document.getElementById('retTotalHint');
    if (hint) hint.innerHTML = `قيمة الإرجاع (خصم من رصيد العميل): <strong>${Utils.money(total)}</strong>`;
  },

  saveReturn(invoiceId) {
    const inv = Storage.find('invoices', invoiceId);
    if (!inv) return;
    const fd = new FormData(document.getElementById('returnForm'));
    const reason = fd.get('reason');
    const condition = fd.get('condition');
    const user = Auth.currentUser();
    const lines = [];
    let creditAmount = 0;

    document.querySelectorAll('input[name="retCoils"]:checked').forEach(cb => {
      const line = (inv.lines || []).find(l => l.coilId === cb.value);
      if (!line) return;
      lines.push({ coilId: line.coilId, code: line.code, weight: line.weight, amount: line.amount });
      creditAmount += Utils.toNum(line.amount);
    });
    if (!lines.length) return Toast.error('لا يوجد تحديد', 'حدد البكر المرتجعة');
    if (!reason) return Toast.error('سبب مطلوب', 'أدخل سبب الإرجاع');

    const ret = {
      id: Utils.uid('ret'),
      no: DB.nextNo('returnDoc'),
      invoiceId,
      invoiceNo: inv.no,
      customerId: inv.customerId,
      customerName: inv.customerName,
      date: fd.get('date') || Utils.today(),
      lines,
      creditAmount: Math.round(creditAmount * 100) / 100,
      condition,
      reason,
      status: 'approved',
      createdBy: user?.id,
      createdByName: user?.name || '',
      createdAt: Utils.nowDateTime()
    };
    Storage.insert('returns', ret);

    /* تحديث البكر والمخزون */
    lines.forEach(l => {
      const coil = Storage.find('coils', l.coilId);
      if (!coil) return;
      if (condition === 'accepted') {
        /* تعود للمخزن كمتاحة (عندما كانت محجوزة/مصروفة/محملة) */
        Storage.update('coils', l.coilId, { status: 'available', invoiceId: null, reservedForCustomer: null });
        Audit.log('update', 'coil', l.coilId, { notes: `مرتجع ${ret.no}: البكرة ${coil.code} عادت للمخزن` });
      } else {
        Storage.update('coils', l.coilId, { status: 'rejected', invoiceId: null });
      }
    });

    /* القيود العكسية */
    const returnCogs = Math.round(lines.reduce((s, l) => {
      const coil = Storage.find('coils', l.coilId);
      return s + (coil ? Utils.toNum(coil.unitCost) : 0);
    }, 0) * 100) / 100;
    try {
      DB.Journal.add({
        date: ret.date, refType: 'return', refId: ret.id,
        desc: `مرتجع بيع ${ret.no} على الفاتورة ${inv.no} - ${inv.customerName}`,
        lines: condition === 'accepted' ? [
          { account: '4200', debit: creditAmount, note: 'مردودات المبيعات' },
          { account: '1200', credit: creditAmount, note: 'خصم من رصيد العميل' },
          { account: '1340', debit: returnCogs, note: 'عودة البكر للمخزون (بالتكلفة)' },
          { account: '5100', credit: returnCogs, note: 'عكس COGS' }
        ] : [
          { account: '4200', debit: creditAmount, note: 'مردودات المبيعات (بكر مرفوضة لا تعود للمخزون)' },
          { account: '1200', credit: creditAmount, note: 'خصم من رصيد العميل' }
        ]
      });
    } catch (e) {
      Toast.error('محاسبة المرتجع', e.message);
    }

    /* تحديث حالة الفاتورة */
    Storage.update('invoices', invoiceId, { status: 'returned_partial' });

    Audit.log('create', 'returnDoc', ret.id, {
      newValue: ret.no,
      notes: `مرتجع ${ret.no} على فاتورة ${inv.no}: ${lines.length} بكرة بقيمة ${Utils.money(creditAmount)} - ${reason}`
    });
    Toast.success('تم الحفظ', `المرتجع ${ret.no}: خصم ${Utils.money(creditAmount)} من رصيد العميل${condition === 'accepted' ? ' وعودة البكر للمخزن' : ''}`);
    Modal.close();
    this._renderReturns();
    this._renderInvoices();
  }
};
