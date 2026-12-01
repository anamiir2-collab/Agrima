/* ============================================
   trace.js - تتبع دورة الإنتاج / دورة البكرة
   بحث برقم الرول / البكرة / التشغيلة / الصنف / العميل
   يعرض رحلة البكرة الكاملة من المواد حتى التسليم
   ============================================ */

const Trace = {
  render(container) {
    container.innerHTML = `
      <div class="card mb-4">
        <div class="card-header"><h3>🔎 تتبع دورة الإنتاج</h3></div>
        <div class="card-body">
          <div class="form-grid mb-3">
            <div class="form-group">
              <label>نوع البحث</label>
              <select id="traceType" class="form-control" onchange="Trace.run()">
                <option value="auto">تلقائي (رقم رول / بكرة / تشغيلة / عميل)</option>
                <option value="roll">رقم الرول</option>
                <option value="coil">رقم البكرة</option>
                <option value="batch">رقم التشغيلة</option>
                <option value="customer">العميل</option>
              </select>
            </div>
            <div class="form-group">
              <label>كلمة البحث <span class="req">*</span></label>
              <input type="text" id="traceQuery" class="form-control" placeholder="مثال: 13626 أو 13626/2 أو B-26-0001" oninput="Utils.debounce(()=>Trace.run(),300)()">
            </div>
          </div>
          <button class="btn btn-primary" onclick="Trace.run()">بحث</button>
        </div>
      </div>
      <div id="traceOutput">
        <div class="empty-state"><div class="empty-icon">🔎</div><h4>ابدأ بالبحث</h4><p>ابحث برقم الرول أو كود البكرة أو رقم التشغيلة أو اسم العميل لعرض رحلتها الكاملة</p></div>
      </div>
    `;
    document.getElementById('traceQuery').addEventListener('input', Utils.debounce(() => this.run(), 350));
  },

  run() {
    const type = document.getElementById('traceType').value;
    const q = (document.getElementById('traceQuery').value || '').trim();
    const out = document.getElementById('traceOutput');
    if (!q) {
      out.innerHTML = '<div class="empty-state"><div class="empty-icon">🔎</div><p>اكتب كلمة البحث</p></div>';
      return;
    }
    const ql = q.toLowerCase();

    let coils = [];
    if (type === 'coil' || type === 'auto') {
      coils = Storage.list('coils').filter(c =>
        c.code.toLowerCase().includes(ql) || (c.parentRollNumber || '').toLowerCase().includes(ql));
    }
    if ((type === 'roll' || type === 'auto') && !coils.length) {
      const rolls = Storage.list('rolls').filter(r => r.rollNumber.toLowerCase().includes(ql));
      if (rolls.length) {
        if (rolls.length === 1) return this.showRoll(rolls[0].id);
        coils = Storage.list('coils').filter(c => rolls.some(r => r.id === c.parentRollId));
      }
    }
    if (type === 'batch' || (type === 'auto' && !coils.length && /^b[- ]?\d/i.test(q))) {
      const batches = Storage.list('batches').filter(b => b.no.toLowerCase().includes(ql.replace(/\s/g, '')));
      if (batches.length) {
        const rolls = Storage.list('rolls').filter(r => batches.some(b => b.id === r.batchId));
        coils = Storage.list('coils').filter(c => rolls.some(r => r.id === c.parentRollId));
        if (!coils.length && batches.length === 1) return this.showBatch(batches[0].id);
      }
    }
    if (type === 'customer' || (type === 'auto' && !coils.length)) {
      /* بحث بالعميل: كل البكر المحجوزة/المباعة/المحملة له */
      const customers = Storage.list('customers').filter(c => c.name.toLowerCase().includes(ql));
      const companies = Storage.list('companies').filter(c => c.name.toLowerCase().includes(ql));
      const cIds = [...customers.map(c => c.id), ...companies.map(c => c.id)];
      if (cIds.length) {
        const res = Storage.list('reservations').filter(r => cIds.includes(r.companyId));
        coils = Storage.list('coils').filter(c => res.some(r => r.coilId === c.id) || cIds.includes(c.companyId));
        if (!coils.length) {
          return this._showCustomerResult(customers[0] || companies[0]);
        }
      }
    }

    if (!coils.length) {
      out.innerHTML = `<div class="empty-state"><div class="empty-icon">∅</div><h4>لا توجد نتائج</h4><p>لم يتم العثور على نتائج لـ "${Utils.esc(q)}"</p></div>`;
      return;
    }
    if (coils.length === 1) return this.showCoil(coils[0].id);

    out.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>نتائج البحث (${coils.length} بكرة)</h3></div>
        <div class="card-body" style="padding:0">
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الكود</th><th>الرول الأم</th><th>المقاس</th><th>الجرام</th><th>الوزن</th><th>الحالة</th><th></th></tr></thead>
              <tbody>
                ${coils.slice(0, 50).map(c => `<tr>
                  <td class="fw-600">${Utils.esc(c.code)}</td>
                  <td>${Utils.esc(c.parentRollNumber)}</td>
                  <td>${Utils.esc(c.size)}</td>
                  <td>${Utils.esc(c.gram)}</td>
                  <td>${Utils.formatNum(c.weight)} كجم</td>
                  <td><span class="badge ${(Utils.COIL_STATUS[c.status] || {}).badge || 'badge-gray'}">${(Utils.COIL_STATUS[c.status] || {}).label || c.status}</span></td>
                  <td><button class="btn btn-primary btn-sm" onclick="Trace.showCoil('${c.id}')">عرض الدورة الكاملة</button></td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  /* ============ دورة البكرة الكاملة ============ */
  showCoil(coilId) {
    const c = Storage.find('coils', coilId);
    if (!c) return Toast.error('خطأ', 'البكرة غير موجودة');
    const out = document.getElementById('traceOutput');
    if (!out) { Modal.open('دورة البكرة ' + c.code, this._coilTimelineHtml(c), '<button class="btn btn-ghost" onclick="Modal.close()">إغلاق</button>', 'lg'); return; }

    const roll = Storage.find('rolls', c.parentRollId);
    const batch = roll && roll.batchId ? Storage.find('batches', roll.batchId) : null;

    out.innerHTML = `
      <div class="card mb-4">
        <div class="card-header">
          <h3>🔄 دورة البكرة ${Utils.esc(c.code)} - المرحلة الحالية: <span class="badge ${(Utils.COIL_STATUS[c.status] || {}).badge || 'badge-gray'}">${(Utils.COIL_STATUS[c.status] || {}).label || c.status}</span></h3>
        </div>
        <div class="card-body">
          ${this._coilTimelineHtml(c)}
        </div>
      </div>
    `;
    out.scrollIntoView({ behavior: 'smooth' });
  },

  showRoll(rollId) {
    const out = document.getElementById('traceOutput');
    const r = Storage.find('rolls', rollId);
    if (!r) return;
    const coils = Storage.list('coils').filter(c => c.parentRollId === rollId);
    const batch = r.batchId ? Storage.find('batches', r.batchId) : null;
    const tests = Storage.list('qualityTests').filter(t => t.rollId === rollId);
    const cuts = Storage.list('cutRolls').filter(cu => cu.rollId === rollId);

    const html = `
      <div class="card mb-4">
        <div class="card-header"><h3>🔄 دورة الرول ${Utils.esc(r.rollNumber)}</h3></div>
        <div class="card-body">
          <table class="data-table mb-3">
            <tr><th>التشغيلة</th><td>${batch ? Utils.esc(batch.no) : '—'}</td></tr>
            <tr><th>النوع/الجرام</th><td>${Utils.esc(r.paperType)} ${Utils.esc(r.gram)} GSM</td></tr>
            <tr><th>الوزن/العرض</th><td>${Utils.formatNum(r.weight)} كجم / ${Utils.formatNum(r.width)}</td></tr>
            <tr><th>الماكينة/المشغل</th><td>${r.machineId ? Utils.esc(DB.machineName(r.machineId)) : '—'} / ${Utils.esc(r.operator || '—')}</td></tr>
            <tr><th>الجودة</th><td>${tests.length ? (tests[0].overallPass ? '<span class="badge badge-green">مطابق' : '<span class="badge badge-red">غير مطابق') + '</span>' : '<span class="badge badge-gray">بدون فحص</span>'}</td></tr>
            <tr><th>الحالة</th><td><span class="badge ${(Utils.ROLL_STATUS[r.status] || {}).badge || 'badge-gray'}">${(Utils.ROLL_STATUS[r.status] || {}).label || r.status}</span></td></tr>
          </table>
          <h4 class="mb-2">البكر الناتجة (${coils.length})</h4>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الكود</th><th>المقاس</th><th>الجرام</th><th>الوزن</th><th>الحالة</th><th>المرحلة الحالية</th><th></th></tr></thead>
              <tbody>
                ${coils.map(c => `<tr>
                  <td class="fw-600">${Utils.esc(c.code)}</td>
                  <td>${Utils.esc(c.size)}</td>
                  <td>${Utils.esc(c.gram)}</td>
                  <td>${Utils.formatNum(c.weight)} كجم</td>
                  <td><span class="badge ${(Utils.COIL_STATUS[c.status] || {}).badge || 'badge-gray'}">${(Utils.COIL_STATUS[c.status] || {}).label || c.status}</span></td>
                  <td style="font-size:12px">${Utils.esc(this._stageLabel(c))}</td>
                  <td><button class="btn btn-primary btn-sm" onclick="Trace.showCoil('${c.id}')">دورتها الكاملة</button></td>
                </tr>`).join('') || '<tr><td colspan="7">لم يتم قص الرول بعد</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    if (out) out.innerHTML = html;
  },

  showBatch(batchId) {
    const out = document.getElementById('traceOutput');
    const b = Storage.find('batches', batchId);
    if (!b) return;
    const rolls = Storage.list('rolls').filter(r => r.batchId === batchId);
    const html = `
      <div class="card mb-4">
        <div class="card-header"><h3>🔄 دورة التشغيلة ${Utils.esc(b.no)}</h3></div>
        <div class="card-body">
          <table class="data-table mb-3">
            <tr><th>الحالة</th><td><span class="badge ${(Preparation.STATUS[b.status] || {}).badge || 'badge-gray'}">${(Preparation.STATUS[b.status] || {}).label || b.status}</span></td></tr>
            <tr><th>المنتج</th><td>${Utils.esc(b.productType || '')} ${Utils.esc(b.targetGram || '')}</td></tr>
            <tr><th>الرولات المنتجة</th><td>${rolls.length}</td></tr>
            <tr><th>الوزن المنتج</th><td>${Utils.formatNum(b.producedWeight || 0)} كجم</td></tr>
          </table>
          <h4 class="mb-2">الرولات</h4>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الرول</th><th>الحالة</th><th>الوزن</th><th></th></tr></thead>
              <tbody>
                ${rolls.map(r => `<tr>
                  <td class="fw-600">${Utils.esc(r.rollNumber)}</td>
                  <td><span class="badge ${(Utils.ROLL_STATUS[r.status] || {}).badge || 'badge-gray'}">${(Utils.ROLL_STATUS[r.status] || {}).label || r.status}</span></td>
                  <td>${Utils.formatNum(r.weight)} كجم</td>
                  <td><button class="btn btn-outline btn-sm" onclick="Trace.showRoll('${r.id}')">دورته</button></td>
                </tr>`).join('') || '<tr><td colspan="4">لا توجد رولات مرتبطة</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    if (out) out.innerHTML = html;
  },

  _stageLabel(c) {
    const map = {
      quality_hold: c.finalQuality === 'pending' ? 'بانتظار الجودة النهائية' : 'محجوزة للجودة',
      available: 'في المخزن - متاحة',
      reserved: c.invoiceId ? 'محجوزة على فاتورة بيع' : 'محجوزة لعميل',
      preparing: 'جاري تجهيزها للتحميل',
      dispatched: 'مصروفة (خرجت للمبيعات)',
      loaded: 'تم تحميلها - بانتظار التسليم',
      rejected: 'مرفوضة',
      needs_review: 'تحتاج مراجعة جودة',
      archived: 'مؤرشفة'
    };
    return map[c.status] || c.status;
  },

  _coilTimelineHtml(c) {
    const roll = Storage.find('rolls', c.parentRollId);
    const batch = roll && roll.batchId ? Storage.find('batches', roll.batchId) : null;
    const tests = Storage.list('qualityTests').filter(t => t.rollId === c.parentRollId);
    const cut = Storage.list('cutRolls').find(cu => (cu.coils || []).includes(c.id));
    const invoices = Storage.list('invoices').filter(i => (i.lines || []).some(l => l.coilId === c.id) && i.status !== 'cancelled');
    const reservations = Storage.list('reservations').filter(r => r.coilId === c.id);
    const dispatchSales = Storage.list('sales').filter(s => s.coilId === c.id);
    const shipments = Storage.list('shipments').filter(sh => (sh.coils || []).includes(c.id));

    const dur = (from, to) => {
      if (!from || !to) return '';
      const h = Utils.hoursBetween(from, to);
      return ` • المدة: ${h < 24 ? h.toFixed(1) + ' ساعة' : (h / 24).toFixed(1) + ' يوم'}`;
    };

    let html = '<div class="timeline">';

    /* 1. المواد والتحضيرات */
    if (batch) {
      html += `
        <div class="timeline-item is-success">
          <div class="timeline-title">1. التحضيرات والمواد - التشغيلة ${Utils.esc(batch.no)}</div>
          <div class="timeline-meta">${Utils.formatDateAr(batch.date)} ${batch.time || ''}${dur(batch.createdAt, cut ? cut.createdAt : batch.completedAt)}</div>
          <div class="timeline-body">المنتج: ${Utils.esc(batch.productType || '')} ${Utils.esc(batch.targetGram || '')} GSM • ${batch.machineId ? 'ماكينة: ' + Utils.esc(DB.machineName(batch.machineId)) + ' • ' : ''}مسؤول: ${Utils.esc(batch.responsible || '—')} • حالة: ${(Preparation.STATUS[batch.status] || {}).label || batch.status}</div>
        </div>`;
      const bc = DB.batchCost(batch.id);
      if (bc && bc.lines.length) {
        html += `<div class="timeline-item is-muted">
          <div class="timeline-title">مواد التشغيلة المستهلكة</div>
          <div class="timeline-body">${bc.lines.map(l => `${Utils.esc(l.name)}: ${Utils.formatNum(l.actualQty)} ${l.unit}`).join(' • ')} — تكلفة الطن: ${Utils.money(bc.costPerTon)}</div>
        </div>`;
      }
    } else {
      html += `<div class="timeline-item is-muted"><div class="timeline-title">1. التحضيرات: لا توجد تشغيلة مرتبطة (إنتاج قديم أو مباشر)</div></div>`;
    }

    /* 2. الإنتاج */
    if (roll) {
      html += `
        <div class="timeline-item is-success">
          <div class="timeline-title">2. إنتاج الرول ${Utils.esc(roll.rollNumber)}</div>
          <div class="timeline-meta">${Utils.formatDateAr(roll.date)} ${roll.time} - وردية ${Utils.esc(roll.shift)}</div>
          <div class="timeline-body">النوع: ${Utils.esc(roll.paperType)} • الجرام: ${Utils.esc(roll.gram)} • الوزن: ${Utils.formatNum(roll.weight)} كجم${roll.machineId ? ' • الماكينة: ' + Utils.esc(DB.machineName(roll.machineId)) : ''}${roll.operator ? ' • المشغل: ' + Utils.esc(roll.operator) : ''}</div>
        </div>`;
    }

    /* 3. الجودة الأولى */
    if (tests.length) {
      const t = tests[0];
      html += `
        <div class="timeline-item ${t.overallPass ? 'is-success' : 'is-danger'}">
          <div class="timeline-title">3. جودة الإنتاج (فحص الرول) - ${t.overallPass ? 'مطابق ✓' : 'غير مطابق ✕'}</div>
          <div class="timeline-meta">${Utils.formatDateAr(t.createdAt)}</div>
          <div class="timeline-body">نوع: ${Utils.esc(t.coilType)} • جرام: ${Utils.esc(t.gram ?? '—')}</div>
        </div>`;
    } else {
      html += `<div class="timeline-item is-muted"><div class="timeline-title">3. جودة الإنتاج: لا يوجد فحص مسجل</div></div>`;
    }

    /* 4. المقص */
    if (cut) {
      html += `
        <div class="timeline-item is-success">
          <div class="timeline-title">4. المقص - قص الرول إلى ${cut.cutCount} بكرة</div>
          <div class="timeline-meta">${Utils.formatDateAr(cut.createdAt)}${dur(roll ? roll.createdAt : cut.createdAt, cut.createdAt)}</div>
          <div class="timeline-body">وزن الرول: ${Utils.formatNum(cut.rollWeight ?? roll?.weight ?? 0)} كجم • مجموع البكر: ${Utils.formatNum(cut.coilsWeight ?? '—')} • الهالك: ${Utils.formatNum(cut.waste ?? 0)} كجم (${cut.wastePct ?? 0}%)${cut.cutWorker ? ' • العامل: ' + Utils.esc(cut.cutWorker) : ''}</div>
        </div>`;
    }

    /* 5. الجودة النهائية */
    if (c.finalQualityAt) {
      html += `
        <div class="timeline-item ${c.finalQuality === 'accepted' ? 'is-success' : c.finalQuality === 'rejected' ? 'is-danger' : 'is-warning'}">
          <div class="timeline-title">5. الجودة النهائية - ${{ accepted: 'مقبولة للمخزن ✓', rejected: 'مرفوضة ✕', recheck: 'تحتاج إعادة فحص' }[c.finalQuality]}</div>
          <div class="timeline-meta">${Utils.formatDateAr(c.finalQualityAt)}${dur(cut ? cut.createdAt : '', c.finalQualityAt)}</div>
          <div class="timeline-body">مقاس/جرام فعلي: ${Utils.esc(c.finalSize ?? c.size)} / ${Utils.esc(c.finalGram ?? c.gram)} • وزن: ${Utils.formatNum(c.finalWeight ?? c.weight)} كجم • مفتش: ${Utils.esc(c.finalQualityBy || '—')}${c.finalQualityReason ? ' • سبب: ' + Utils.esc(c.finalQualityReason) : ''}</div>
        </div>`;
    } else if (c.finalQuality === 'pending') {
      html += `<div class="timeline-item is-warning"><div class="timeline-title">5. الجودة النهائية: بانتظار الفحص</div></div>`;
    }

    /* 6. المخزن */
    if (['available', 'reserved', 'preparing', 'dispatched', 'loaded'].includes(c.status) || c.finalQuality === 'accepted') {
      html += `
        <div class="timeline-item is-success">
          <div class="timeline-title">6. دخول المخزن${c.location ? ' - الموقع: ' + Utils.esc(c.location) : ''}</div>
          <div class="timeline-meta">${Utils.formatDateAr(c.finalQualityAt || c.createdAt)}</div>
          <div class="timeline-body">تكلفة البكرة: ${c.unitCost ? Utils.money(c.unitCost) + ' ' + Utils.esc(Storage.obj('settings').currency || 'ج.م') : '—'}</div>
        </div>`;
    }

    /* 7. الحجز */
    reservations.forEach(r => {
      const co = Storage.find('companies', r.companyId);
      html += `
        <div class="timeline-item ${r.status === 'active' ? 'is-warning' : 'is-muted'}">
          <div class="timeline-title">7. حجز للشركة ${Utils.esc(co ? co.name : '—')} ${r.status === 'active' ? '(نشط)' : r.status === 'dispatched' ? '(تم الصرف)' : '(ملغي)'}</div>
          <div class="timeline-meta">${Utils.formatDateAr(r.createdAt)} بواسطة ${Utils.esc(r.employee || '—')}</div>
        </div>`;
    });

    /* 8. البيع (الفاتورة) */
    invoices.forEach(inv => {
      const line = (inv.lines || []).find(l => l.coilId === c.id);
      html += `
        <div class="timeline-item is-success">
          <div class="timeline-title">8. بيع - فاتورة ${Utils.esc(inv.no)}</div>
          <div class="timeline-meta">${Utils.formatDateAr(inv.date)} • العميل: ${Utils.esc(DB.customerName(inv.customerId) || inv.customerName || '—')}</div>
          <div class="timeline-body">${line ? `سعر الطن: ${Utils.money(line.unitPrice)} • قيمة البكرة: ${Utils.money(line.amount)}` : ''} • حالة الفاتورة: ${{ approved: 'معتمدة', cancelled: 'ملغاة', returned_partial: 'بها مرتجع' }[inv.status] || inv.status}</div>
        </div>`;
    });

    /* 9. الصرف */
    dispatchSales.forEach(s => {
      html += `
        <div class="timeline-item is-warning">
          <div class="timeline-title">9. صرف من المخزن</div>
          <div class="timeline-meta">${Utils.formatDateAr(s.createdAt)}</div>
        </div>`;
    });

    /* 10. التحميل */
    shipments.forEach(sh => {
      html += `
        <div class="timeline-item is-success">
          <div class="timeline-title">10. تحميل - أمر ${Utils.esc(sh.orderNumber)}</div>
          <div class="timeline-meta">${Utils.formatDateAr(sh.date)} ${sh.time || ''}${dur(sh.createdAt, sh.deliveredAt)}</div>
          <div class="timeline-body">السيارة: ${Utils.esc(sh.vehicle || '—')} • السائق: ${Utils.esc(sh.driver || '—')} • حالة التسليم: ${{ none: 'لم تخرج', preparing: 'جاري التجهيز', loaded: 'تم التحميل', out: 'خرجت من المصنع', delivered: 'تم التسليم ✓', failed: 'تعذر التسليم' }[sh.deliveryStatus || 'loaded'] || '—'}</div>
        </div>`;
      if (sh.deliveredAt) {
        html += `
          <div class="timeline-item is-success">
            <div class="timeline-title">11. إثبات التسليم</div>
            <div class="timeline-meta">${Utils.formatDateAr(sh.deliveredAt)}</div>
            <div class="timeline-body">المستلم: ${Utils.esc(sh.deliveredTo || '—')}${sh.deliveryNotes ? ' • ملاحظات: ' + Utils.esc(sh.deliveryNotes) : ''}</div>
          </div>`;
      }
    });

    html += '</div>';
    return html;
  },

  _showCustomerResult(cust) {
    const out = document.getElementById('traceOutput');
    if (!cust) return;
    const isCustomer = !!Storage.find('customers', cust.id);
    const custId = cust.id;
    let coils = [];
    if (isCustomer) {
      const invs = Storage.list('invoices').filter(i => i.customerId === custId);
      const coilIds = new Set();
      invs.forEach(i => (i.lines || []).forEach(l => l.coilId && coilIds.add(l.coilId)));
      coils = Storage.list('coils').filter(c => coilIds.has(c.id));
    } else {
      const res = Storage.list('reservations').filter(r => r.companyId === cust.id);
      coils = Storage.list('coils').filter(c => res.some(r => r.coilId === c.id));
    }
    out.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>بكر العميل ${Utils.esc(cust.name)} (${coils.length})</h3></div>
        <div class="card-body" style="padding:0">
          ${coils.length === 0 ? '<div class="empty-state"><p>لا توجد بكر مرتبطة بهذا العميل</p></div>' : `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الكود</th><th>المقاس</th><th>الجرام</th><th>الوزن</th><th>الحالة</th><th></th></tr></thead>
              <tbody>
                ${coils.map(c => `<tr>
                  <td class="fw-600">${Utils.esc(c.code)}</td>
                  <td>${Utils.esc(c.size)}</td><td>${Utils.esc(c.gram)}</td>
                  <td>${Utils.formatNum(c.weight)} كجم</td>
                  <td><span class="badge ${(Utils.COIL_STATUS[c.status] || {}).badge || 'badge-gray'}">${(Utils.COIL_STATUS[c.status] || {}).label || c.status}</span></td>
                  <td><button class="btn btn-primary btn-sm" onclick="Trace.showCoil('${c.id}')">دورتها الكاملة</button></td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>`}
        </div>
      </div>
    `;
  }
};
