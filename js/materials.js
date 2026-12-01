/* ============================================
   materials.js - الدشت والكرتون والخامات
   أنواع • وارد • صرف • أرصدة • جرد
   تكلفة المتوسط المرجح المتحرك
   ============================================ */

const Materials = {
  /* التبويبات: dash / carton / additive + إدارة */
  _activeCat: null,

  render(container, presetCat = null) {
    const cat = presetCat || this._activeCat || 'dash';
    this._activeCat = cat;
    container.innerHTML = `
      <div class="tabs">
        <button class="tab-btn ${cat === 'dash' ? 'active' : ''}" data-cat="dash">▤ الدشت</button>
        <button class="tab-btn ${cat === 'carton' ? 'active' : ''}" data-cat="carton">▦ الكرتون</button>
        <button class="tab-btn ${cat === 'additive' ? 'active' : ''}" data-cat="additive">⚗ الخامات والإضافات</button>
        <button class="tab-btn ${cat === 'moves' ? 'active' : ''}" data-cat="moves">⇄ سجل الحركات</button>
        <button class="tab-btn ${cat === 'stocktake' ? 'active' : ''}" data-cat="stocktake">📋 الجرد</button>
      </div>
      <div id="matPanel"></div>
    `;

    container.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this._activeCat = btn.dataset.cat;
        container.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this._renderPanel();
      });
    });

    this._renderPanel();
  },

  _materials(cat) {
    return Storage.list('materials').filter(m => m.category === cat && !m.archived);
  },

  _renderPanel() {
    const panel = document.getElementById('matPanel');
    if (!panel) return;
    const cat = this._activeCat || 'dash';
    if (cat === 'moves') this._renderMoves(panel);
    else if (cat === 'stocktake') this._renderStocktake(panel);
    else this._renderCategory(panel, cat);
  },

  /* ============ بطاقة فئة: أنواع + أرصدة ============ */
  _renderCategory(panel, cat) {
    const mats = this._materials(cat);
    const catLabel = DB.MAT_CATEGORIES[cat].label;
    const totalValue = mats.reduce((s, m) => s + DB.materialBalance(m.id).value, 0);
    const cur = Storage.obj('settings').currency || 'ج.م';

    let lowCount = 0;
    const rows = mats.map(m => {
      const bal = DB.materialBalance(m.id);
      const isLow = m.minQty > 0 && bal.balance <= Utils.toNum(m.minQty);
      if (isLow) lowCount++;
      return `
        <tr>
          <td class="fw-600">${Utils.esc(m.code)}</td>
          <td>${Utils.esc(m.name)}</td>
          <td>${Utils.esc(m.unit)}</td>
          <td>${m.supplierName ? Utils.esc(m.supplierName) : '—'}</td>
          <td>${Utils.formatNum(bal.opening)}</td>
          <td>${Utils.formatNum(bal.in)}</td>
          <td>${Utils.formatNum(bal.out)}</td>
          <td>${Utils.formatNum(bal.ret)}</td>
          <td>${Utils.formatNum(bal.adj)}</td>
          <td class="fw-600">${Utils.formatNum(bal.balance)}</td>
          <td>${Utils.money(bal.avgCost)}</td>
          <td>${Utils.money(bal.value)}</td>
          <td>${isLow ? '<span class="badge badge-red">منخفض</span>' : '<span class="badge badge-green">جيد</span>'}</td>
          <td>
            <div class="row-actions">
              ${Auth.can('dash') || Auth.can('materials') || Auth.isAdmin() ? `
                <button class="btn btn-primary btn-sm" onclick="Materials.openMoveForm('in','${m.id}')" title="وارد">↓ وارد</button>
                <button class="btn btn-outline btn-sm" onclick="Materials.openMoveForm('out','${m.id}')" title="صرف">↑ صرف</button>
                <button class="btn btn-outline btn-sm" onclick="Materials.openMaterialForm('${m.id}')" title="تعديل">✎</button>
              ` : ''}
            </div>
          </td>
        </tr>`;
    }).join('');

    panel.innerHTML = `
      <div class="stats-grid mb-4">
        <div class="stat-card is-blue"><div class="stat-icon">▤</div><div class="stat-label">عدد الأصناف</div><div class="stat-value">${mats.length}</div></div>
        <div class="stat-card is-green"><div class="stat-icon">Σ</div><div class="stat-label">قيمة المخزون</div><div class="stat-value">${Utils.money(totalValue, 0)}</div><div class="stat-foot">${cur}</div></div>
        <div class="stat-card is-red"><div class="stat-icon">!</div><div class="stat-label">أصناف منخفضة</div><div class="stat-value">${lowCount}</div></div>
      </div>
      <div class="card mb-4">
        <div class="card-header">
          <h3>▤ أصناف ${catLabel} وأرصدتها</h3>
          <div class="actions">
            <button class="btn btn-outline" onclick="Materials.openMoveForm('in')">↓ تسجيل وارد</button>
            <button class="btn btn-outline" onclick="Materials.openMoveForm('out')">↑ تسجيل صرف</button>
            ${(Auth.can('dash') || Auth.can('materials') || Auth.isAdmin()) ? `<button class="btn btn-primary" onclick="Materials.openMaterialForm(null,'${cat}')">+ صنف جديد</button>` : ''}
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <div class="filter-bar" style="padding:14px 20px 0">
            <input type="text" id="matSearch" placeholder="بحث بالكود أو الاسم..." class="form-control form-control-sm">
          </div>
          <div class="table-wrap mt-3">
            <table class="data-table">
              <thead><tr>
                <th>الكود</th><th>الاسم</th><th>الوحدة</th><th>المورد</th>
                <th>افتتاحي</th><th>الوارد</th><th>المنصرف</th><th>المرتجع</th><th>التسويات</th>
                <th>الرصيد</th><th>متوسط التكلفة</th><th>قيمة المخزون</th><th>الحالة</th><th></th>
              </tr></thead>
              <tbody id="matTbody">${rows || `<tr><td colspan="14"><div class="empty-state"><div class="empty-icon">∅</div><p>لا توجد أصناف ${catLabel} بعد. اضغط "+ صنف جديد"</p></div></td></tr>`}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    document.getElementById('matSearch').addEventListener('input', Utils.debounce(() => this._filterRows(cat), 250));
  },

  _filterRows(cat) {
    const q = document.getElementById('matSearch').value.toLowerCase().trim();
    document.querySelectorAll('#matTbody tr[data-code]').forEach(tr => {
      const hay = (tr.dataset.code + ' ' + tr.dataset.name).toLowerCase();
      tr.style.display = !q || hay.includes(q) ? '' : 'none';
    });
  },

  /* ============ نموذج صنف ============ */
  openMaterialForm(editId = null, presetCat = null) {
    const edit = editId ? Storage.find('materials', editId) : null;
    const cat = edit ? edit.category : (presetCat || this._activeCat || 'dash');
    const suppliers = Storage.list('suppliers');
    const body = `
      <form id="materialForm">
        <div class="form-grid">
          <div class="form-group">
            <label>كود الصنف <span class="req">*</span></label>
            <input type="text" name="code" required value="${edit ? Utils.esc(edit.code) : ''}" class="form-control" placeholder="مثال: DS-01">
          </div>
          <div class="form-group">
            <label>اسم الصنف <span class="req">*</span></label>
            <input type="text" name="name" required value="${edit ? Utils.esc(edit.name) : ''}" class="form-control" placeholder="مثال: دشت فلوت محلي">
          </div>
          <div class="form-group">
            <label>الفئة <span class="req">*</span></label>
            <select name="category" required class="form-control" ${edit ? 'disabled' : ''}>
              ${Object.entries(DB.MAT_CATEGORIES).map(([k, v]) => `<option value="${k}" ${cat === k ? 'selected' : ''}>${v.label}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>وحدة القياس <span class="req">*</span></label>
            <select name="unit" required class="form-control">
              ${['كجم', 'طن', 'كرتونة', 'قطعة', 'لتر', 'كيس'].map(u => `<option ${edit && edit.unit === u ? 'selected' : ''}>${u}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>الحد الأدنى للمخزون</label>
            <input type="number" name="minQty" step="0.01" min="0" value="${edit ? edit.minQty || '' : ''}" class="form-control" placeholder="تنبيه عند الوصول لهذا الحد">
          </div>
          <div class="form-group">
            <label>المورد الرئيسي</label>
            <select name="supplierId" class="form-control">
              <option value="">— بدون —</option>
              ${suppliers.map(s => `<option value="${s.id}" ${edit && edit.supplierId === s.id ? 'selected' : ''}>${Utils.esc(s.name)}</option>`).join('')}
            </select>
          </div>
          ${!edit ? `
          <div class="form-group">
            <label>رصيد أول المدة (كمية)</label>
            <input type="number" name="openingQty" step="0.01" min="0" value="0" class="form-control">
          </div>
          <div class="form-group">
            <label>تكلفة وحدة أول المدة</label>
            <input type="number" name="openingUnitCost" step="0.0001" min="0" value="0" class="form-control">
            <div class="form-hint">ب${Utils.esc(Storage.obj('settings').currency || 'ج.م')} للوحدة</div>
          </div>` : ''}
          <div class="form-group">
            <label>تاريخ صلاحية (للخامات التي تحتاج)</label>
            <input type="date" name="expiryDate" value="${edit ? Utils.esc(edit.expiryDate || '') : ''}" class="form-control">
          </div>
          <div class="form-group">
            <label>وصف / مواصفات</label>
            <input type="text" name="description" value="${edit ? Utils.esc(edit.description || '') : ''}" class="form-control">
          </div>
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Materials.saveMaterial(${edit ? `'${edit.id}'` : 'null'})">حفظ</button>
    `;
    Modal.open(edit ? 'تعديل صنف' : 'صنف جديد', body, footer, 'md');
  },

  saveMaterial(editId) {
    const form = document.getElementById('materialForm');
    const fd = new FormData(form);
    const code = (fd.get('code') || '').trim();
    const name = (fd.get('name') || '').trim();
    if (!code || !name) return Toast.error('بيانات ناقصة', 'الكود والاسم مطلوبان');
    const dup = Storage.list('materials').find(m => m.code === code && m.id !== editId);
    if (dup) return Toast.error('كود مكرر', `الكود ${code} مستخدم بالفعل`);
    const user = Auth.currentUser();

    const data = {
      code, name,
      category: edit ? edit.category : fd.get('category'),
      unit: fd.get('unit'),
      minQty: Utils.toNum(fd.get('minQty')),
      supplierId: fd.get('supplierId') || null,
      supplierName: fd.get('supplierId') ? DB.supplierName(fd.get('supplierId')) : '',
      expiryDate: fd.get('expiryDate') || '',
      description: fd.get('description') || ''
    };

    if (editId) {
      Storage.update('materials', editId, data);
      Audit.log('update', 'material', editId, { newValue: name, notes: `تعديل صنف ${name}` });
      Toast.success('تم', 'تم تعديل الصنف');
    } else {
      data.id = Utils.uid('mat');
      data.openingQty = Utils.toNum(fd.get('openingQty'));
      data.openingUnitCost = Utils.toNum(fd.get('openingUnitCost'));
      data.archived = false;
      data.createdAt = Utils.nowDateTime();
      data.createdBy = user ? user.id : null;
      Storage.insert('materials', data);
      Audit.log('create', 'material', data.id, { newValue: name, notes: `إضافة صنف ${name} (${DB.MAT_CATEGORIES[data.category].label})` });
      Toast.success('تم', `تمت إضافة الصنف ${name}`);
    }
    Modal.close();
    this._renderPanel();
    Notifications.checkMaterialStock();
  },

  /* ============ حركة وارد / صرف / تسوية / مرتجع ============ */
  openMoveForm(type = 'in', presetMaterialId = null) {
    const cat = this._activeCat || 'dash';
    /* المواد المتاحة: كل الفئات للتسجيل يدوي — لكن الافتراضي فئة التبويب الحالي */
    const mats = Storage.list('materials').filter(m => !m.archived);
    if (!mats.length) return Toast.warning('لا توجد أصناف', 'أضف صنفاً أولاً');
    const typeLabels = {
      in: 'وارد (إضافة للمخزون)',
      out: 'صرف (خصم من المخزون)',
      adjust: 'تسوية جرد (فرق ±)',
      return: 'مرتجع (إضافة رصيد)'
    };
    const treasuries = Storage.list('treasuries').filter(t => t.active);

    const body = `
      <form id="matMoveForm">
        <div class="form-grid">
          <div class="form-group">
            <label>نوع الحركة</label>
            <input type="text" class="form-control" value="${typeLabels[type]}" readonly>
          </div>
          <div class="form-group">
            <label>الصنف <span class="req">*</span></label>
            <select name="materialId" id="moveMatSelect" required class="form-control" onchange="Materials.onMoveMatChange()">
              <option value="">اختر الصنف...</option>
              ${mats.map(m => `<option value="${m.id}" ${presetMaterialId === m.id ? 'selected' : ''}>[${DB.MAT_CATEGORIES[m.category].label}] ${Utils.esc(m.code)} - ${Utils.esc(m.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>التاريخ <span class="req">*</span></label>
            <input type="date" name="date" required value="${Utils.today()}" class="form-control">
          </div>
          <div class="form-group">
            <label>الكمية (${type === 'adjust' ? '± للفرق' : ''}) <span class="req">*</span></label>
            <input type="number" name="qty" id="moveQty" step="0.01" required class="form-control" placeholder="${type === 'adjust' ? 'موجب = زيادة، سالب = عجز' : 'الكمية'}">
          </div>
          ${type === 'in' ? `
          <div class="form-group">
            <label>سعر الوحدة <span class="req">*</span></label>
            <input type="number" name="unitPrice" id="moveUnitPrice" step="0.0001" min="0" required class="form-control">
            <div class="form-hint">يُحدّث المتوسط المرجح المتحرك</div>
          </div>
          <div class="form-group">
            <label>رقم فاتورة المورد</label>
            <input type="text" name="refInvoiceNo" class="form-control" placeholder="إن وجد">
          </div>
          <div class="form-group">
            <label>وسيلة الدفع</label>
            <select name="payMethod" class="form-control">
              <option value="cash">نقدي (خزينة)</option>
              <option value="credit">آجل (على المورد)</option>
              <option value="paid_outside">مدفوع خارجي - لا أثر خزينة</option>
            </select>
          </div>
          <div class="form-group">
            <label>المورد</label>
            <select name="supplierId" class="form-control">
              <option value="">— بدون —</option>
              ${Storage.list('suppliers').map(s => `<option value="${s.id}">${Utils.esc(s.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>الخزينة (إن نقدي)</label>
            <select name="treasuryId" class="form-control">
              ${treasuries.map(t => `<option value="${t.id}">${Utils.esc(t.name)}</option>`).join('')}
            </select>
          </div>` : ''}
          ${type === 'out' ? `
          <div class="form-group">
            <label>التشغيلة المرتبطة</label>
            <select name="batchId" class="form-control">
              <option value="">— صرف عام بدون تشغيلة —</option>
              ${Storage.list('batches').filter(b => !b.archived && ['draft', 'approved', 'in_production'].includes(b.status)).map(b => `<option value="${b.id}">${Utils.esc(b.no)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>مسؤول الصرف</label>
            <input type="text" name="issuedBy" class="form-control" value="${Utils.esc(Auth.currentUser()?.name || '')}">
          </div>
          <div class="form-group">
            <label>مستلم الخامة</label>
            <input type="text" name="receivedBy" class="form-control" placeholder="اسم المستلم بالورشة">
          </div>` : ''}
          ${type === 'adjust' ? `
          <div class="form-group">
            <label>سبب التسوية <span class="req">*</span></label>
            <input type="text" name="adjustReason" required class="form-control" placeholder="مثال: عجز جرد - هالك">
          </div>
          <div class="form-group">
            <label>مسؤول الجرد</label>
            <input type="text" name="stocktakeBy" class="form-control" value="${Utils.esc(Auth.currentUser()?.name || '')}">
          </div>` : ''}
          ${type === 'return' ? `
          <div class="form-group">
            <label>سبب الإرجاع <span class="req">*</span></label>
            <input type="text" name="returnReason" required class="form-control">
          </div>` : ''}
        </div>
        <div class="form-group mt-2">
          <label>ملاحظات</label>
          <textarea name="notes" rows="2" class="form-control"></textarea>
        </div>
        <div id="moveBalanceHint" class="alert alert-info mt-2 hidden"></div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Materials.saveMove('${type}')">حفظ الحركة</button>
    `;
    Modal.open('حركة مخزون - ' + typeLabels[type], body, footer, 'md');
    if (presetMaterialId) this.onMoveMatChange();
  },

  onMoveMatChange() {
    const sel = document.getElementById('moveMatSelect');
    const hint = document.getElementById('moveBalanceHint');
    if (!sel || !hint) return;
    const m = Storage.find('materials', sel.value);
    if (!m) { hint.classList.add('hidden'); return; }
    const bal = DB.materialBalance(m.id);
    hint.classList.remove('hidden');
    hint.innerHTML = `<strong>${Utils.esc(m.name)}:</strong> الرصيد الحالي <strong>${Utils.formatNum(bal.balance)}</strong> ${Utils.esc(m.unit)} • متوسط التكلفة <strong>${Utils.money(bal.avgCost)}</strong> • قيمة المخزون <strong>${Utils.money(bal.value)}</strong>`;
    const priceInput = document.getElementById('moveUnitPrice');
    if (priceInput && !priceInput.value) priceInput.value = bal.avgCost > 0 ? bal.avgCost.toFixed(4) : '';
  },

  saveMove(type) {
    const form = document.getElementById('matMoveForm');
    const fd = new FormData(form);
    const materialId = fd.get('materialId');
    const date = fd.get('date');
    let qty = Utils.toNum(fd.get('qty'));

    if (!materialId) return Toast.error('بيانات ناقصة', 'اختر الصنف');
    if (type !== 'adjust' && qty <= 0) return Toast.error('كمية غير صحيحة', 'أدخل كمية أكبر من صفر');
    if (type === 'adjust' && qty === 0) return Toast.error('فرق صفر', 'لا توجد تسوية مطلوبة');

    const mat = Storage.find('materials', materialId);
    const bal = DB.materialBalance(materialId);
    if (type === 'out' && qty > bal.balance) {
      return Toast.error('رصيد غير كافٍ', `الرصيد الحالي ${Utils.formatNum(bal.balance)} ${mat.unit} فقط`);
    }
    if (DB.isDateLocked(date)) {
      return Toast.error('فترة مقفلة', 'الفترة المالية مُقفلة. غيّر التاريخ أو ألغِ الإقفال من الإعدادات');
    }

    const user = Auth.currentUser();
    const move = {
      id: Utils.uid('mmv'),
      no: DB.nextNo('matMove'),
      type,
      materialId,
      materialCode: mat.code,
      materialName: mat.name,
      category: mat.category,
      unit: mat.unit,
      qty,
      date,
      notes: fd.get('notes') || '',
      createdBy: user ? user.id : null,
      createdByName: user ? user.name : '',
      createdAt: Utils.nowDateTime()
    };

    if (type === 'in') {
      const unitPrice = Utils.toNum(fd.get('unitPrice'));
      if (unitPrice <= 0) return Toast.error('سعر غير صحيح', 'أدخل سعر وحدة أكبر من صفر');
      move.unitPrice = unitPrice;
      move.totalValue = Math.round(unitPrice * qty * 100) / 100;
      move.refInvoiceNo = fd.get('refInvoiceNo') || '';
      move.supplierId = fd.get('supplierId') || null;
      move.supplierName = move.supplierId ? DB.supplierName(move.supplierId) : '';
      const payMethod = fd.get('payMethod') || 'credit';
      move.payMethod = payMethod;

      /* الأثر المالي والخزيني حسب وسيلة الدفع */
      if (payMethod === 'cash') {
        const tid = fd.get('treasuryId');
        if (!tid) return Toast.error('خزينة مطلوبة', 'اختر خزينة للدفع النقدي');
        try {
          DB.Treasury.addVoucher({
            type: 'payment', treasuryId: tid, date,
            amount: move.totalValue,
            partyType: 'other',
            notes: 'شراء ' + mat.name + ' (' + move.no + ')'
          });
        } catch (e) {
          return Toast.error('فشل سند الصرف', e.message);
        }
      }
      /* آجل → يُضاف على رصيد المورد */
      if (payMethod === 'credit' && move.supplierId) {
        /* ننشئ فاتورة شراء مبسطة مرتبطة */
        const pur = {
          id: Utils.uid('po'),
          no: DB.nextNo('purchase'),
          supplierId: move.supplierId,
          supplierName: move.supplierName,
          date,
          invNo: move.refInvoiceNo || move.no,
          lines: [{ materialId, materialName: mat.name, qty, unitPrice, amount: move.totalValue }],
          discount: 0, vat: 0,
          total: move.totalValue,
          paid: 0,
          method: 'credit',
          status: 'approved',
          createdAt: Utils.nowDateTime(),
          createdBy: user ? user.id : null,
          autoFromMove: move.no
        };
        Storage.insert('purchases', pur);
        move.purchaseId = pur.id;
        /* ترحيل قيد الشراء الآجل: مخزون مدين / مورد دائن */
        DB.postPurchaseJournal(pur);
      }
    }

    if (type === 'out') {
      move.batchId = fd.get('batchId') || null;
      move.batchNo = move.batchId ? DB.batchNo(move.batchId) : '';
      move.issuedBy = fd.get('issuedBy') || '';
      move.receivedBy = fd.get('receivedBy') || '';
      const avg = DB.materialBalance(materialId).avgCost;
      move.unitCost = avg;
      move.totalValue = Math.round(avg * qty * 100) / 100;
    }
    if (type === 'adjust') {
      move.adjustReason = fd.get('adjustReason') || '';
      move.stocktakeBy = fd.get('stocktakeBy') || '';
      const avg = DB.materialBalance(materialId).avgCost;
      move.unitCost = avg;
      move.totalValue = Math.round(avg * qty * 100) / 100;
    }
    if (type === 'return') {
      move.returnReason = fd.get('returnReason') || '';
    }

    Storage.insert('materialMoves', move);

    /* الأثر المحاسبي */
    try {
      const acc = DB.MAT_CATEGORIES[mat.category].account;
      if (type === 'in' && move.payMethod !== 'credit') {
        /* نقدي: قيد تم ترحيله مع سند الصرف (الخزينة دائن / المخزون مدين) */
        DB.Journal.add({
          date, refType: 'matMove', refId: move.id,
          desc: 'وارد ' + mat.name + ' (' + move.no + ') نقداً',
          lines: [
            { account: acc, debit: move.totalValue, note: 'مخزون ' + mat.name },
            { account: '1100', credit: move.totalValue, note: 'دفع نقدي' }
          ]
        });
      } else if (type === 'in' && move.payMethod === 'credit') {
        /* قيد فاتورة الشراء يتولى الترحيل */
      } else if (type === 'out' && move.batchId) {
        /* استهلاك تشغيلة: يُرحّل عند اعتماد الاستهلاك الفعلي للتشغيلة */
      } else if (type === 'out') {
        DB.Journal.add({
          date, refType: 'matMove', refId: move.id,
          desc: 'صرف ' + mat.name + ' (' + move.no + ')',
          lines: [
            { account: '5100', debit: move.totalValue, note: 'استهلاك' },
            { account: acc, credit: move.totalValue, note: 'مخزون ' + mat.name }
          ]
        });
      } else if (type === 'adjust') {
        const isLoss = qty < 0;
        DB.Journal.add({
          date, refType: 'matMove', refId: move.id,
          desc: 'تسوية ' + mat.name + ' (' + move.no + ') - ' + move.adjustReason,
          lines: isLoss
            ? [
                { account: '5206', debit: Math.abs(move.totalValue), note: 'عجز/هالك' },
                { account: acc, credit: Math.abs(move.totalValue), note: 'مخزون ' + mat.name }
              ]
            : [
                { account: acc, debit: move.totalValue, note: 'زيادة جرد' },
                { account: '4200', credit: move.totalValue, note: 'زيادة جرد' }
              ]
        });
      }
    } catch (e) {
      Toast.error('محاسبة', e.message);
    }

    Audit.log(type === 'in' ? 'create' : type === 'out' ? 'dispatch' : 'update', 'materialMove', move.id, {
      newValue: move.no,
      notes: `${{ in: 'وارد', out: 'صرف', adjust: 'تسوية', return: 'مرتجع' }[type]} ${mat.name} كمية ${qty} ${mat.unit}`
    });

    Toast.success('تم الحفظ', `حركة ${move.no} - ${mat.name} (${qty} ${mat.unit})`);
    Modal.close();
    this._renderPanel();
    Notifications.checkMaterialStock();
  },

  /* ============ سجل الحركات ============ */
  _renderMoves(panel) {
    const moves = Storage.list('materialMoves').slice().reverse().slice(0, 300);
    const typeBadge = { in: 'badge-green', out: 'badge-gold', adjust: 'badge-orange', return: 'badge-blue' };
    const typeLabel = { in: 'وارد', out: 'صرف', adjust: 'تسوية', return: 'مرتجع' };
    panel.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>⇄ سجل حركات المخزون (آخر ${moves.length})</h3>
          <div class="actions">
            <button class="btn btn-outline" onclick="Reports.exportTableExcel('حركات المواد', ['رقم الحركة','النوع','الصنف','الفئة','الكمية','الوحدة','التاريخ','المرجع'], Materials._movesRows())">💾 تصدير Excel</button>
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>رقم</th><th>النوع</th><th>الصنف</th><th>الفئة</th><th>الكمية</th><th>الوحدة</th><th>التكلفة</th><th>المرجع</th><th>التاريخ</th><th>المستخدم</th></tr></thead>
              <tbody>
                ${moves.length === 0 ? `<tr><td colspan="10"><div class="empty-state"><p>لا توجد حركات بعد</p></div></td></tr>` : ''}
                ${moves.map(m => {
                  let ref = m.batchNo || m.supplierName || m.adjustReason || m.returnReason || '—';
                  return `<tr>
                    <td class="fw-600">${Utils.esc(m.no)}</td>
                    <td><span class="badge ${typeBadge[m.type] || 'badge-gray'}">${typeLabel[m.type] || m.type}</span></td>
                    <td>${Utils.esc(m.materialName)}</td>
                    <td>${DB.MAT_CATEGORIES[m.category]?.label || m.category}</td>
                    <td class="fw-600">${m.type === 'adjust' && m.qty > 0 ? '+' : ''}${Utils.formatNum(m.qty)}</td>
                    <td>${Utils.esc(m.unit)}</td>
                    <td>${m.totalValue ? Utils.money(m.totalValue) : '—'}</td>
                    <td style="font-size:11px">${Utils.esc(ref)}</td>
                    <td>${Utils.formatDate(m.date)}</td>
                    <td>${Utils.esc(m.createdByName || '—')}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  _movesRows() {
    const typeLabel = { in: 'وارد', out: 'صرف', adjust: 'تسوية', return: 'مرتجع' };
    return Storage.list('materialMoves').slice().reverse().map(m => [
      m.no, typeLabel[m.type] || m.type, m.materialName,
      DB.MAT_CATEGORIES[m.category]?.label || m.category,
      m.qty, m.unit, m.totalValue || '',
      m.batchNo || m.supplierName || m.adjustReason || m.returnReason || '',
      m.date, m.createdByName || ''
    ]);
  },

  /* ============ الجرد ============ */
  _renderStocktake(panel) {
    const mats = Storage.list('materials').filter(m => !m.archived);
    panel.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>📋 جرد المخزون - المقارنة الدفترية بالفعلي</h3>
        </div>
        <div class="card-body">
          ${mats.length === 0 ? '<div class="empty-state"><p>لا توجد أصناف</p></div>' : `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الصنف</th><th>الفئة</th><th>الوحدة</th><th>الرصيد الدفتري</th><th>الرصيد الفعلي</th><th>الفرق</th><th>قيمة الفرق</th><th></th></tr></thead>
              <tbody>
                ${mats.map(m => {
                  const bal = DB.materialBalance(m.id);
                  return `<tr>
                    <td class="fw-600">${Utils.esc(m.code)} - ${Utils.esc(m.name)}</td>
                    <td>${DB.MAT_CATEGORIES[m.category]?.label}</td>
                    <td>${Utils.esc(m.unit)}</td>
                    <td>${Utils.formatNum(bal.balance)}</td>
                    <td><input type="number" step="0.01" id="st_${m.id}" class="form-control form-control-sm" style="max-width:120px" placeholder="الفعلي"></td>
                    <td id="stdiff_${m.id}">—</td>
                    <td id="stval_${m.id}">—</td>
                    <td><button class="btn btn-primary btn-sm" onclick="Materials.postStocktake('${m.id}')">تسوية الفرق</button></td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
          <div class="alert alert-info mt-3">
            أدخل الرصيد الفعلي بعد العد، ثم اضغط "تسوية الفرق" لإنشاء حركة تسوية موثقة باسم المسؤول وسببها، مع أثر محاسبي للعجز أو الزيادة.
          </div>
          `}
        </div>
      </div>
    `;
    /* حساب الفرق لحظياً */
    mats.forEach(m => {
      const input = document.getElementById('st_' + m.id);
      input.addEventListener('input', () => {
        const bal = DB.materialBalance(m.id);
        const actual = Utils.toNum(input.value, NaN);
        const diffCell = document.getElementById('stdiff_' + m.id);
        const valCell = document.getElementById('stval_' + m.id);
        if (isNaN(actual)) { diffCell.textContent = '—'; valCell.textContent = '—'; return; }
        const diff = actual - bal.balance;
        diffCell.innerHTML = `<span class="badge ${diff === 0 ? 'badge-green' : diff > 0 ? 'badge-blue' : 'badge-red'}">${diff > 0 ? '+' : ''}${Utils.formatNum(diff)}</span>`;
        valCell.textContent = Utils.money(diff * bal.avgCost);
      });
    });
  },

  postStocktake(materialId) {
    const input = document.getElementById('st_' + materialId);
    if (!input || input.value === '') return Toast.warning('لا يوجد إدخال', 'أدخل الرصيد الفعلي أولاً');
    const actual = Utils.toNum(input.value);
    const bal = DB.materialBalance(materialId);
    const diff = actual - bal.balance;
    if (diff === 0) return Toast.info('لا يوجد فرق', 'الرصيد الفعلي مطابق للدفتري');
    const mat = Storage.find('materials', materialId);
    const reason = prompt('سبب التسوية (مثال: عجز جرد - تلف):', diff < 0 ? 'عجز جرد' : 'زيادة جرد');
    if (!reason) return;
    const user = Auth.currentUser();
    const move = {
      id: Utils.uid('mmv'),
      no: DB.nextNo('matMove'),
      type: 'adjust',
      materialId,
      materialCode: mat.code,
      materialName: mat.name,
      category: mat.category,
      unit: mat.unit,
      qty: diff,
      date: Utils.today(),
      adjustReason: reason,
      stocktakeBy: user ? user.name : '',
      notes: `جرد: دفتري ${bal.balance} / فعلي ${actual}`,
      createdBy: user ? user.id : null,
      createdByName: user ? user.name : '',
      createdAt: Utils.nowDateTime()
    };
    const avg = bal.avgCost;
    move.unitCost = avg;
    move.totalValue = Math.round(avg * diff * 100) / 100;
    Storage.insert('materialMoves', move);

    try {
      const acc = DB.MAT_CATEGORIES[mat.category].account;
      if (diff < 0) {
        DB.Journal.add({
          date: Utils.today(), refType: 'matMove', refId: move.id,
          desc: 'تسوية عجز ' + mat.name + ' - ' + reason,
          lines: [
            { account: '5206', debit: Math.abs(move.totalValue), note: 'عجز جرد' },
            { account: acc, credit: Math.abs(move.totalValue), note: 'مخزون ' + mat.name }
          ]
        });
      } else {
        DB.Journal.add({
          date: Utils.today(), refType: 'matMove', refId: move.id,
          desc: 'تسوية زيادة ' + mat.name + ' - ' + reason,
          lines: [
            { account: acc, debit: move.totalValue, note: 'زيادة جرد' },
            { account: '4200', credit: move.totalValue, note: 'زيادة جرد' }
          ]
        });
      }
    } catch (e) {
      Toast.error('محاسبة', e.message);
    }

    Audit.log('update', 'materialMove', move.id, {
      newValue: move.no,
      notes: `جرد ${mat.name}: دفتري ${bal.balance} فعلي ${actual} فرق ${diff} (${reason})`
    });
    Toast.success('تمت التسوية', `${mat.name}: فرق ${Utils.formatNum(diff)} ${mat.unit}`);
    this._renderStocktake(document.getElementById('matPanel'));
    Notifications.checkMaterialStock();
  }
};
