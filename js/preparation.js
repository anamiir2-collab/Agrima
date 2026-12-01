/* ============================================
   preparation.js - التحضيرات والتشغيلات
   تشغيلة تحضير + خلطة (مخطط/فعلي) + اعتماد
   + مقارنة المخطط بالفعلي + تكلفة التشغيلة
   ============================================ */

const Preparation = {
  _activeTab: 'list',

  render(container) {
    const tab = this._activeTab;
    container.innerHTML = `
      <div class="tabs">
        <button class="tab-btn ${tab === 'list' ? 'active' : ''}" data-tab="list">التشغيلات</button>
        <button class="tab-btn ${tab === 'variance' ? 'active' : ''}" data-tab="variance">المخطط مقابل الفعلي</button>
        <button class="tab-btn ${tab === 'cost' ? 'active' : ''}" data-tab="cost">تكاليف التشغيلات</button>
      </div>
      <div id="prepPanel"></div>
    `;
    container.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this._activeTab = btn.dataset.tab;
        container.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this._renderPanel();
      });
    });
    this._renderPanel();
  },

  _renderPanel() {
    const panel = document.getElementById('prepPanel');
    if (!panel) return;
    const tab = this._activeTab;
    if (tab === 'variance') this._renderVariance(panel);
    else if (tab === 'cost') this._renderCosts(panel);
    else this._renderList(panel);
  },

  STATUS: {
    draft: { label: 'مسودة تحضير', badge: 'badge-gray' },
    approved: { label: 'معتمدة التحضير', badge: 'badge-blue' },
    in_production: { label: 'في الإنتاج', badge: 'badge-gold' },
    completed: { label: 'مكتملة', badge: 'badge-green' },
    cancelled: { label: 'ملغاة', badge: 'badge-red' }
  },

  canEdit() {
    return Auth.isAdmin() || Auth.isRole('preparation_officer', 'production_officer', 'dash_officer', 'materials_officer');
  },
  canApprove() {
    return Auth.isAdmin() || Auth.isRole('preparation_officer', 'production_officer');
  },

  /* ============ قائمة التشغيلات ============ */
  _renderList(panel) {
    const batches = Storage.list('batches').slice().reverse();
    const machines = Storage.list('machines');
    const statusBadge = s => this.STATUS[s] || { label: s, badge: 'badge-gray' };

    panel.innerHTML = `
      <div class="card mb-4">
        <div class="card-header">
          <h3>⚗ تشغيلات التحضير (${batches.length})</h3>
          <div class="actions">
            ${this.canEdit() ? `<button class="btn btn-primary" onclick="Preparation.openBatchForm()">+ تشغيلة تحضير جديدة</button>` : ''}
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <div class="filter-bar" style="padding:14px 20px 0">
            <input type="text" id="batchSearch" placeholder="بحث برقم التشغيلة..." class="form-control form-control-sm">
            <select id="batchStatusFilter" class="form-control form-control-sm">
              <option value="">كل الحالات</option>
              ${Object.entries(this.STATUS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
            </select>
          </div>
          <div class="table-wrap mt-3">
            <table class="data-table">
              <thead><tr>
                <th>رقم التشغيلة</th><th>التاريخ</th><th>المنتج</th><th>الجرام المستهدف</th>
                <th>الماكينة</th><th>الوردية</th><th>مسؤول التحضير</th>
                <th>مواد مخططة</th><th>الحالة</th><th></th>
              </tr></thead>
              <tbody id="batchTbody"></tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    const load = () => {
      const q = document.getElementById('batchSearch').value.toLowerCase().trim();
      const st = document.getElementById('batchStatusFilter').value;
      let rows = batches;
      if (q) rows = rows.filter(b => b.no.toLowerCase().includes(q));
      if (st) rows = rows.filter(b => b.status === st);
      document.getElementById('batchTbody').innerHTML = rows.length === 0
        ? `<tr><td colspan="10"><div class="empty-state"><div class="empty-icon">∅</div><p>لا توجد تشغيلات. اضغط "+ تشغيلة تحضير جديدة"</p></div></td></tr>`
        : rows.map(b => {
          const matCount = (b.components || []).length;
          const rollCount = Storage.list('rolls').filter(r => r.batchId === b.id).length;
          return `<tr>
            <td class="fw-600">${Utils.esc(b.no)}</td>
            <td>${Utils.formatDate(b.date)}</td>
            <td>${Utils.esc(b.productType || '—')}</td>
            <td>${Utils.esc(b.targetGram || '—')}</td>
            <td>${b.machineId ? Utils.esc(DB.machineName(b.machineId)) : '—'}</td>
            <td>${Utils.esc(b.shift || '—')}</td>
            <td>${Utils.esc(b.responsible || '—')}</td>
            <td>${matCount} مادة ${rollCount ? `• ${rollCount} رول` : ''}</td>
            <td><span class="badge ${statusBadge(b.status).badge}">${statusBadge(b.status).label}</span></td>
            <td>
              <div class="row-actions">
                <button class="btn btn-outline btn-sm" onclick="Preparation.viewBatch('${b.id}')">عرض</button>
                ${this.canEdit() && ['draft'].includes(b.status) ? `<button class="btn btn-outline btn-sm" onclick="Preparation.openBatchForm('${b.id}')">✎</button>` : ''}
                ${this.canApprove() && b.status === 'draft' ? `<button class="btn btn-primary btn-sm" onclick="Preparation.approveBatch('${b.id}')">اعتماد</button>` : ''}
                ${this.canEdit() && b.status === 'approved' ? `<button class="btn btn-primary btn-sm" onclick="Preparation.startProduction('${b.id}')">بدء الإنتاج</button>` : ''}
                ${this.canEdit() && ['approved', 'in_production'].includes(b.status) ? `<button class="btn btn-success btn-sm" onclick="Preparation.openActualForm('${b.id}')">تسجيل الفعلي</button>` : ''}
                ${this.canApprove() && ['in_production'].includes(b.status) ? `<button class="btn btn-success btn-sm" onclick="Preparation.completeBatch('${b.id}')">إغلاق التشغيلة</button>` : ''}
                ${this.canEdit() && ['draft'].includes(b.status) ? `<button class="btn btn-ghost btn-sm" onclick="Preparation.cancelBatch('${b.id}')">إلغاء</button>` : ''}
              </div>
            </td>
          </tr>`;
        }).join('');
    };
    load();
    document.getElementById('batchSearch').addEventListener('input', Utils.debounce(load, 250));
    document.getElementById('batchStatusFilter').addEventListener('change', load);
  },

  /* ============ إنشاء / تعديل تشغيلة ============ */
  openBatchForm(editId = null) {
    const edit = editId ? Storage.find('batches', editId) : null;
    const mats = Storage.list('materials').filter(m => !m.archived);
    if (!mats.length) return Toast.warning('لا توجد مواد', 'سجل أصناف الدشت والكرتون والخامات أولاً');
    const machines = Storage.list('machines').filter(m => m.active);
    const settings = Storage.obj('settings');

    const byCat = c => mats.filter(m => m.category === c);

    /* أسطر الخلطة الموجودة أو سطر دشت واحد فارغ */
    const components = edit ? (edit.components || []) : [{ materialId: '', plannedQty: '', actualQty: '', notes: '' }];

    const compRow = (c, i) => `
      <tr>
        <td>
          <select name="comp_${i}_mat" class="form-control form-control-sm" required>
            <option value="">اختر المادة...</option>
            ${['dash', 'carton', 'additive'].map(cat => {
              const group = byCat(cat);
              if (!group.length) return '';
              return `<optgroup label="${DB.MAT_CATEGORIES[cat].label}">
                ${group.map(m => `<option value="${m.id}" ${c.materialId === m.id ? 'selected' : ''}>${Utils.esc(m.code)} - ${Utils.esc(m.name)} (${Utils.esc(m.unit)})</option>`).join('')}
              </optgroup>`;
            }).join('')}
          </select>
        </td>
        <td><input type="number" step="0.01" name="comp_${i}_planned" class="form-control form-control-sm" value="${c.plannedQty ?? ''}" placeholder="مخطط"></td>
        <td><input type="number" step="0.01" name="comp_${i}_actual" class="form-control form-control-sm" value="${c.actualQty ?? ''}" placeholder="فعلي (لاحقاً)"></td>
        <td><input type="text" name="comp_${i}_notes" class="form-control form-control-sm" value="${Utils.esc(c.notes || '')}"></td>
        <td><button type="button" class="btn btn-ghost btn-sm" onclick="Preparation._removeCompRow(this)">✕</button></td>
      </tr>`;

    const body = `
      <form id="batchForm">
        <div class="form-grid">
          <div class="form-group">
            <label>رقم التشغيلة</label>
            <input type="text" class="form-control" value="${edit ? Utils.esc(edit.no) : 'تلقائي: ' + (edit ? '' : DB.peekNo('batch') + 1)}" readonly>
          </div>
          <div class="form-group">
            <label>التاريخ <span class="req">*</span></label>
            <input type="date" name="date" required value="${edit ? edit.date : Utils.today()}" class="form-control">
          </div>
          <div class="form-group">
            <label>نوع المنتج <span class="req">*</span></label>
            <select name="productType" required class="form-control">
              ${(settings.defaultPaperTypes || ['فلوت', 'تست معالج']).map(t => `<option ${edit && edit.productType === t ? 'selected' : ''}>${Utils.esc(t)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>الصنف / المقاس</label>
            <input type="text" name="productSize" value="${edit ? Utils.esc(edit.productSize || '') : ''}" class="form-control" placeholder="مثال: 190">
          </div>
          <div class="form-group">
            <label>الجرام المستهدف <span class="req">*</span></label>
            <input type="number" name="targetGram" min="50" required value="${edit ? edit.targetGram : ''}" class="form-control" placeholder="مثال: 125">
          </div>
          <div class="form-group">
            <label>الماكينة / خط الإنتاج</label>
            <select name="machineId" class="form-control">
              <option value="">— بدون —</option>
              ${machines.map(m => `<option value="${m.id}" ${edit && edit.machineId === m.id ? 'selected' : ''}>${Utils.esc(m.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>الوردية <span class="req">*</span></label>
            <select name="shift" required class="form-control">
              <option ${edit && edit.shift === 'صباحية' ? 'selected' : !edit ? 'selected' : ''}>صباحية</option>
              <option ${edit && edit.shift === 'مسائية' ? 'selected' : ''}>مسائية</option>
            </select>
          </div>
          <div class="form-group">
            <label>مسؤول التحضير</label>
            <input type="text" name="responsible" value="${edit ? Utils.esc(edit.responsible || '') : Utils.esc(Auth.currentUser()?.name || '')}" class="form-control">
          </div>
        </div>

        <h4 class="mb-2 mt-3" style="color:var(--c-navy)">مكونات الخلطة (الدشت + الكرتون + الخامات)</h4>
        <div class="table-wrap">
          <table class="data-table" id="compTable">
            <thead><tr><th style="min-width:220px">المادة</th><th>الكمية المخططة</th><th>الكمية الفعلية</th><th>ملاحظات</th><th></th></tr></thead>
            <tbody id="compTbody">${components.map((c, i) => compRow(c, i)).join('')}</tbody>
          </table>
        </div>
        <button type="button" class="btn btn-outline btn-sm mt-2" onclick="Preparation._addCompRow()">+ إضافة مادة للخلطة</button>
        <div class="form-hint mt-2">الكمية الفعلية يمكن تركها فارغة الآن وتسجيلها لاحقاً بعد التحضير الفعلي، مع خصم المخزون عند التسجيل.</div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Preparation.saveBatch(${edit ? `'${edit.id}'` : 'null'})">${edit ? 'حفظ التعديل' : 'حفظ التشغيلة'}</button>
    `;
    Modal.open(edit ? 'تعديل تشغيلة ' + edit.no : 'تشغيلة تحضير جديدة', body, footer, 'lg');
    this._compIndex = components.length;
  },

  _addCompRow() {
    const tbody = document.getElementById('compTbody');
    const i = this._compIndex++;
    const mats = Storage.list('materials').filter(m => !m.archived);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <select name="comp_${i}_mat" class="form-control form-control-sm" required>
          <option value="">اختر المادة...</option>
          ${['dash', 'carton', 'additive'].map(cat => {
            const group = mats.filter(m => m.category === cat);
            if (!group.length) return '';
            return `<optgroup label="${DB.MAT_CATEGORIES[cat].label}">
              ${group.map(m => `<option value="${m.id}">${Utils.esc(m.code)} - ${Utils.esc(m.name)} (${Utils.esc(m.unit)})</option>`).join('')}
            </optgroup>`;
          }).join('')}
        </select>
      </td>
      <td><input type="number" step="0.01" name="comp_${i}_planned" class="form-control form-control-sm" placeholder="مخطط"></td>
      <td><input type="number" step="0.01" name="comp_${i}_actual" class="form-control form-control-sm" placeholder="فعلي (لاحقاً)"></td>
      <td><input type="text" name="comp_${i}_notes" class="form-control form-control-sm"></td>
      <td><button type="button" class="btn btn-ghost btn-sm" onclick="Preparation._removeCompRow(this)">✕</button></td>
    `;
    tbody.appendChild(tr);
  },

  _removeCompRow(btn) {
    btn.closest('tr').remove();
  },

  _readComponents() {
    const comps = [];
    const tbody = document.getElementById('compTbody');
    if (!tbody) return comps;
    tbody.querySelectorAll('tr').forEach(tr => {
      const sel = tr.querySelector('select[name$="_mat"]');
      const matId = sel ? sel.value : '';
      if (!matId) return;
      const planned = tr.querySelector('input[name$="_planned"]');
      const actual = tr.querySelector('input[name$="_actual"]');
      const notes = tr.querySelector('input[name$="_notes"]');
      comps.push({
        materialId: matId,
        plannedQty: Utils.toNum(planned?.value),
        actualQty: Utils.toNum(actual?.value),
        notes: notes?.value || ''
      });
    });
    return comps;
  },

  saveBatch(editId) {
    const form = document.getElementById('batchForm');
    const fd = new FormData(form);
    const comps = this._readComponents();
    if (!comps.length) return Toast.error('خلطة ناقصة', 'أضف مادة واحدة على الأقل للخلطة');
    const user = Auth.currentUser();

    const data = {
      date: fd.get('date'),
      time: Utils.now(),
      productType: fd.get('productType'),
      productSize: fd.get('productSize') || '',
      targetGram: fd.get('targetGram'),
      machineId: fd.get('machineId') || null,
      shift: fd.get('shift'),
      responsible: fd.get('responsible') || '',
      components: comps
    };

    if (editId) {
      const old = Storage.find('batches', editId);
      if (old.status !== 'draft') return Toast.error('غير مسموح', 'لا يمكن تعديل تشغيلة معتمدة - أنشئ تشغيلة جديدة أو استخدم التسويات');
      Storage.update('batches', editId, data);
      Audit.log('update', 'batch', editId, { oldValue: old.no, notes: `تعديل تشغيلة ${old.no}` });
      Toast.success('تم', 'تم تعديل التشغيلة');
    } else {
      data.no = DB.nextNo('batch');
      data.status = 'draft';
      data.producedWeight = 0;
      data.extraCosts = [];
      data.actualPosted = false;
      data.createdBy = user ? user.id : null;
      data.createdByName = user ? user.name : '';
      data.createdAt = Utils.nowDateTime();
      const b = Storage.insert('batches', data);
      Audit.log('create', 'batch', b.id, { newValue: b.no, notes: `إنشاء تشغيلة تحضير ${b.no} - ${comps.length} مادة` });
      Toast.success('تم الحفظ', `تم إنشاء التشغيلة ${b.no} - يجب اعتمادها قبل انتقالها للإنتاج`);
    }
    Modal.close();
    this._renderPanel();
  },

  /* ============ الاعتماد ============ */
  approveBatch(id) {
    if (!this.canApprove()) return Toast.error('صلاحية', 'الاعتماد لمسؤول التحضيرات أو الإنتاج أو المدير');
    const b = Storage.find('batches', id);
    if (!b || b.status !== 'draft') return;
    const user = Auth.currentUser();
    Storage.update('batches', id, {
      status: 'approved',
      approvedBy: user ? user.id : null,
      approvedByName: user ? user.name : '',
      approvedAt: Utils.nowDateTime()
    });
    Audit.log('approve', 'batch', id, {
      newValue: 'approved',
      notes: `اعتماد تحضير التشغيلة ${b.no} بواسطة ${user?.name}`
    });
    Toast.success('تم الاعتماد', `التشغيلة ${b.no} معتمدة ويمكن البدء في الإنتاج والصرف عليها`);
    this._renderPanel();
  },

  startProduction(id) {
    const b = Storage.find('batches', id);
    if (!b || b.status !== 'approved') return;
    Storage.update('batches', id, { status: 'in_production', productionStartedAt: Utils.nowDateTime() });
    Audit.log('status_change', 'batch', id, { oldValue: 'approved', newValue: 'in_production', notes: `بدء إنتاج التشغيلة ${b.no}` });
    Toast.success('تم', `التشغيلة ${b.no} في الإنتاج الآن - سجل الرولات مرتبطاً بها`);
    this._renderPanel();
  },

  cancelBatch(id) {
    const b = Storage.find('batches', id);
    if (!b) return;
    Modal.confirm(`إلغاء التشغيلة ${b.no}؟`, () => {
      Storage.update('batches', id, { status: 'cancelled', cancelledAt: Utils.nowDateTime() });
      Audit.log('cancel', 'batch', id, { notes: `إلغاء التشغيلة ${b.no}` });
      Toast.success('تم', 'تم إلغاء التشغيلة');
      this._renderPanel();
    });
  },

  /* ============ تسجيل الاستهلاك الفعلي ============ */
  openActualForm(batchId) {
    const b = Storage.find('batches', batchId);
    if (!b) return;
    this._currentBatch = b;
    const comps = b.components || [];

    const rows = comps.map((c, i) => {
      const mat = Storage.find('materials', c.materialId);
      if (!mat) return '';
      const bal = DB.materialBalance(mat.id);
      const planned = Utils.toNum(c.plannedQty);
      return `<tr>
        <td class="fw-600">${Utils.esc(mat.code)} - ${Utils.esc(mat.name)}</td>
        <td>${DB.MAT_CATEGORIES[mat.category].label}</td>
        <td>${Utils.esc(mat.unit)}</td>
        <td>${Utils.formatNum(planned)}</td>
        <td><input type="number" step="0.01" id="act_${i}" class="form-control form-control-sm" value="${c.actualQty || ''}" placeholder="الفعلي" oninput="Preparation._calcActualRow(${i})"></td>
        <td id="actdiff_${i}" style="font-size:12px">${c.actualQty ? this._diffBadge(Utils.toNum(c.actualQty) - planned) : '—'}</td>
        <td style="font-size:12px">${Utils.formatNum(bal.balance)} ${Utils.esc(mat.unit)}</td>
      </tr>`;
    }).join('');

    const body = `
      <div class="alert alert-info mb-3">
        تسجيل الاستهلاك الفعلي للتشغيلة <strong>${Utils.esc(b.no)}</strong>.
        سيتم خصم الكميات من مخزون المواد وإنشاء حركات صرف مرتبطة بالتشغيلة، مع أثر محاسبي (تحت التشغيل / مخزون المواد).
        لا يمكن تكرار التسجيل لنفس التشغيلة.
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>المادة</th><th>الفئة</th><th>الوحدة</th><th>المخطط</th><th>الفعلي</th><th>الانحراف</th><th>الرصيد المتاح</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <h4 class="mt-3 mb-2">تكاليف إضافية للتشغيلة (يدوية)</h4>
      <div id="extraRows">
        ${((b.extraCosts || []).length ? b.extraCosts : [{ label: '', amount: '' }]).map((e, i) => `
          <div class="form-grid" style="grid-template-columns: 2fr 1fr auto">
            <input type="text" class="form-control form-control-sm mb-1" id="extra_${i}_label" value="${Utils.esc(e.label)}" placeholder="الوصف (مثال: عمالة إضافية)">
            <input type="number" step="0.01" class="form-control form-control-sm mb-1" id="extra_${i}_amount" value="${e.amount || ''}" placeholder="المبلغ">
            <button type="button" class="btn btn-ghost btn-sm" onclick="this.closest('div').remove()">✕</button>
          </div>`).join('')}
      </div>
      <button type="button" class="btn btn-outline btn-sm mt-2" onclick="Preparation._addExtraRow()">+ تكلفة إضافية</button>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-success" onclick="Preparation.saveActual('${batchId}')">حفظ الفعلي وخصم المخزون</button>
    `;
    Modal.open('تسجيل الاستهلاك الفعلي - ' + b.no, body, footer, 'lg');
  },

  _addExtraRow() {
    const wrap = document.getElementById('extraRows');
    const i = wrap.children.length;
    const div = document.createElement('div');
    div.className = 'form-grid';
    div.style.cssText = 'grid-template-columns: 2fr 1fr auto';
    div.innerHTML = `
      <input type="text" class="form-control form-control-sm mb-1" id="extra_${i}_label" placeholder="الوصف">
      <input type="number" step="0.01" class="form-control form-control-sm mb-1" id="extra_${i}_amount" placeholder="المبلغ">
      <button type="button" class="btn btn-ghost btn-sm" onclick="this.closest('div').remove()">✕</button>
    `;
    wrap.appendChild(div);
  },

  _diffBadge(diff) {
    if (Math.abs(diff) < 0.0001) return '<span class="badge badge-green">مطابق</span>';
    const pct = diff > 0 ? '+' : '';
    return `<span class="badge ${diff > 0 ? 'badge-red' : 'badge-blue'}">${pct}${Utils.formatNum(diff)}</span>`;
  },

  _calcActualRow(i) {
    /* تحديث شارة الانحراف عند الإدخال */
    const b = this._currentBatch;
    if (!b) return;
    const c = (b.components || [])[i];
    if (!c) return;
    const planned = Utils.toNum(c.plannedQty);
    const actual = Utils.toNum(document.getElementById('act_' + i).value);
    const cell = document.getElementById('actdiff_' + i);
    if (cell) cell.innerHTML = document.getElementById('act_' + i).value === '' ? '—' : this._diffBadge(actual - planned);
  },

  saveActual(batchId) {
    const b = Storage.find('batches', batchId);
    if (!b) return;
    if (b.actualPosted) return Toast.error('مكرر', 'تم تسجيل الاستهلاك الفعلي لهذه التشغيلة مسبقاً');
    const user = Auth.currentUser();
    const date = Utils.today();

    /* قراءة الكميات الفعلية */
    const comps = (b.components || []).map((c, i) => {
      const input = document.getElementById('act_' + i);
      return { ...c, actualQty: input ? Utils.toNum(input.value, Utils.toNum(c.actualQty)) : Utils.toNum(c.actualQty) };
    });

    /* التحقق من كفاية الأرصدة قبل أي خصم */
    for (const c of comps) {
      if (c.actualQty <= 0) continue;
      const mat = Storage.find('materials', c.materialId);
      if (!mat) continue;
      const bal = DB.materialBalance(mat.id);
      if (c.actualQty > bal.balance) {
        return Toast.error('رصيد غير كافٍ', `${mat.name}: المطلوب ${Utils.formatNum(c.actualQty)} والمتاح ${Utils.formatNum(bal.balance)} ${mat.unit}`);
      }
    }

    /* إنشاء حركات الصرف + القيد المحاسبي */
    const movesCreated = [];
    let consumptionTotal = 0;
    const jLines = [];
    comps.forEach(c => {
      if (c.actualQty <= 0) return;
      const mat = Storage.find('materials', c.materialId);
      if (!mat) return;
      const avg = DB.materialBalance(mat.id).avgCost;
      const value = Math.round(avg * c.actualQty * 100) / 100;
      consumptionTotal += value;
      const move = {
        id: Utils.uid('mmv'),
        no: DB.nextNo('matMove'),
        type: 'out',
        materialId: mat.id,
        materialCode: mat.code,
        materialName: mat.name,
        category: mat.category,
        unit: mat.unit,
        qty: c.actualQty,
        date,
        batchId: b.id,
        batchNo: b.no,
        issuedBy: user ? user.name : '',
        receivedBy: b.responsible || '',
        unitCost: avg,
        totalValue: value,
        notes: 'استهلاك فعلي لتشغيلة ' + b.no,
        createdBy: user ? user.id : null,
        createdByName: user ? user.name : '',
        createdAt: Utils.nowDateTime()
      };
      Storage.insert('materialMoves', move);
      movesCreated.push(move.no);
      const acc = DB.MAT_CATEGORIES[mat.category].account;
      jLines.push({ account: acc, credit: value, note: mat.name });
    });

    if (!movesCreated.length) return Toast.warning('لا يوجد استهلاك', 'لم تُدخل أي كمية فعلية');

    /* القيد: تحت التشغيل مدين / مواد دائنة */
    if (consumptionTotal > 0) {
      try {
        DB.Journal.add({
          date, refType: 'batch_consumption', refId: b.id,
          desc: 'استهلاك فعلي لمواد التشغيلة ' + b.no,
          lines: [{ account: '1350', debit: Math.round(consumptionTotal * 100) / 100, note: 'تحت التشغيل' }, ...jLines]
        });
      } catch (e) {
        Toast.error('محاسبة', e.message);
      }
    }

    /* التكاليف الإضافية اليدوية */
    const extras = [];
    document.querySelectorAll('#extraRows > div').forEach((div, idx) => {
      const label = div.querySelector('input[id$="_label"]');
      const amount = div.querySelector('input[id$="_amount"]');
      const lbl = label ? label.value.trim() : '';
      const amt = amount ? Utils.toNum(amount.value) : 0;
      if (lbl && amt > 0) extras.push({ label: lbl, amount: amt });
    });

    Storage.update('batches', b.id, {
      components: comps,
      actualPosted: true,
      actualPostedAt: Utils.nowDateTime(),
      actualPostedBy: user ? user.name : '',
      extraCosts: extras.length ? extras : (b.extraCosts || []),
      status: b.status === 'approved' ? 'in_production' : b.status
    });

    Audit.log('dispatch', 'batch', b.id, {
      notes: `تسجيل الاستهلاك الفعلي للتشغيلة ${b.no} - ${movesCreated.length} حركة صرف بقيمة ${Utils.money(consumptionTotal)}`
    });

    Toast.success('تم التسجيل', `تمت خصم ${movesCreated.length} مادة من المخزون بقيمة إجمالية ${Utils.money(consumptionTotal)}`);
    Modal.close();
    this._renderPanel();
  },

  /* ============ إغلاق التشغيلة ============ */
  completeBatch(id) {
    const b = Storage.find('batches', id);
    if (!b || b.status !== 'in_production') return;
    const rolls = Storage.list('rolls').filter(r => r.batchId === id && !r.archived);
    const producedWeight = rolls.reduce((s, r) => s + Utils.toNum(r.weight), 0);
    if (!rolls.length) {
      return Toast.warning('لا يوجد إنتاج', 'لا توجد رولات مرتبطة بهذه التشغيلة - سجل إنتاج الرولات أولاً أو أغلق بدون إنتاج');
    }

    Modal.confirm(
      `إغلاق التشغيلة ${b.no}؟ إجمالي الوزن المنتج: ${Utils.formatNum(producedWeight)} كجم من ${rolls.length} رول. سيتم تحويل قيمة الاستهلاك إلى مخزون البكر.`,
      () => {
        /* قيد التحويل: تحت التشغيل → بكر جاهزة (على قيمة الاستهلاك + الإضافات اليدوية) */
        const bc = DB.batchCost(id);
        const wipValue = Math.round(((bc ? bc.matActual : 0) + (bc ? bc.extras : 0)) * 100) / 100;
        if (wipValue > 0) {
          try {
            DB.Journal.add({
              date: Utils.today(), refType: 'batch_completion', refId: b.id,
              desc: 'تحويل تكلفة التشغيلة ' + b.no + ' إلى مخزون البكر',
              lines: [
                { account: '1340', debit: wipValue, note: 'مخزون بكر جاهزة' },
                { account: '1350', credit: wipValue, note: 'تحت التشغيل' }
              ]
            });
          } catch (e) {
            Toast.error('محاسبة', e.message);
          }
        }
        Storage.update('batches', id, {
          status: 'completed',
          producedWeight,
          completedAt: Utils.nowDateTime(),
          rollCount: rolls.length
        });
        /* إعادة تسعير بكر التشغيلة الموجودة في المخزن بعد معرفة التكلفة الفعلية */
        const coilIds = [];
        rolls.forEach(r => {
          Storage.list('coils').filter(c => c.parentRollId === r.id && !c.archived && ['available', 'reserved', 'preparing'].includes(c.status)).forEach(c => coilIds.push(c.id));
        });
        coilIds.forEach(cid => DB.priceCoil(cid));
        Audit.log('status_change', 'batch', id, {
          oldValue: 'in_production', newValue: 'completed',
          notes: `إغلاق التشغيلة ${b.no} - وزن منتج ${producedWeight} كجم - إعادة تسعير ${coilIds.length} بكرة`
        });
        Toast.success('تم الإغلاق', `التشغيلة ${b.no} مكتملة - تكلفة الطن ${Utils.money(producedWeight > 0 ? (wipValue / (producedWeight / 1000)) : 0)}`);
        this._renderPanel();
      }
    );
  },

  /* ============ عرض تشغيلة ============ */
  viewBatch(id) {
    const b = Storage.find('batches', id);
    if (!b) return;
    const bc = DB.batchCost(id);
    const rolls = Storage.list('rolls').filter(r => r.batchId === id);
    const statusBadge = this.STATUS[b.status] || { label: b.status, badge: 'badge-gray' };
    const settings = Storage.obj('settings');

    const body = `
      <div class="grid-2 mb-3">
        <div>
          <table class="data-table">
            <tr><th>رقم التشغيلة</th><td class="fw-600">${Utils.esc(b.no)}</td></tr>
            <tr><th>التاريخ</th><td>${Utils.formatDateAr(b.date)} ${b.time || ''}</td></tr>
            <tr><th>المنتج</th><td>${Utils.esc(b.productType)} ${b.productSize ? '/ ' + Utils.esc(b.productSize) : ''}</td></tr>
            <tr><th>الجرام المستهدف</th><td>${Utils.esc(b.targetGram)} GSM</td></tr>
            <tr><th>الماكينة</th><td>${b.machineId ? Utils.esc(DB.machineName(b.machineId)) : '—'}</td></tr>
            <tr><th>الوردية</th><td>${Utils.esc(b.shift)}</td></tr>
            <tr><th>مسؤول التحضير</th><td>${Utils.esc(b.responsible || '—')}</td></tr>
            <tr><th>الحالة</th><td><span class="badge ${statusBadge.badge}">${statusBadge.label}</span></td></tr>
            ${b.approvedByName ? `<tr><th>اعتمدتها</th><td>${Utils.esc(b.approvedByName)} - ${Utils.formatDateAr(b.approvedAt)}</td></tr>` : ''}
            ${b.actualPostedBy ? `<tr><th>سجل الفعلي</th><td>${Utils.esc(b.actualPostedBy)} - ${Utils.formatDateAr(b.actualPostedAt)}</td></tr>` : ''}
            <tr><th>الوزن المنتج</th><td>${Utils.formatNum(b.producedWeight || 0)} كجم (${Storage.list('rolls').filter(r => r.batchId === id).length} رول)</td></tr>
          </table>
        </div>
        <div>
          <h4 class="mb-2">تكلفة التشغيلة</h4>
          <table class="data-table">
            <tr><th>تكلفة المواد (مخطط)</th><td>${Utils.money(bc ? bc.matPlanned : 0)}</td></tr>
            <tr><th>تكلفة المواد (فعلي)</th><td class="fw-600">${Utils.money(bc ? bc.matActual : 0)}</td></tr>
            <tr><th>عمالة (معدل/طن)</th><td>${Utils.money(bc ? bc.laborCost : 0)}</td></tr>
            <tr><th>كهرباء (معدل/طن)</th><td>${Utils.money(bc ? bc.elecCost : 0)}</td></tr>
            <tr><th>غير مباشرة (معدل/طن)</th><td>${Utils.money(bc ? bc.overheadCost : 0)}</td></tr>
            <tr><th>إضافات يدوية</th><td>${Utils.money(bc ? bc.extras : 0)}</td></tr>
            <tr><th>الإجمالي الفعلي</th><td class="fw-600">${Utils.money(bc ? bc.total : 0)}</td></tr>
            <tr><th>الوزن المنتج</th><td>${Utils.formatNum(bc ? bc.producedWeight : 0)} كجم</td></tr>
            <tr><th>تكلفة الطن</th><td class="fw-600">${Utils.money(bc ? bc.costPerTon : 0)} ${Utils.esc(settings.currency || 'ج.م')}</td></tr>
            <tr><th>تكلفة الكيلو</th><td>${Utils.money(bc ? bc.costPerKg : 0, 4)}</td></tr>
          </table>
        </div>
      </div>

      <h4 class="mb-2">مكونات الخلطة - المخطط مقابل الفعلي</h4>
      <div class="table-wrap mb-3">
        <table class="data-table">
          <thead><tr><th>المادة</th><th>الفئة</th><th>مخطط</th><th>فعلي</th><th>الفرق</th><th>الانحراف %</th><th>تكلفة مخططة</th><th>تكلفة فعلية</th></tr></thead>
          <tbody>
            ${(bc ? bc.lines : []).map(l => `<tr>
              <td class="fw-600">${Utils.esc(l.name)}</td>
              <td>${Utils.esc(l.category)}</td>
              <td>${Utils.formatNum(l.plannedQty)}</td>
              <td>${Utils.formatNum(l.actualQty)}</td>
              <td>${this._diffBadge(l.qtyDiff)}</td>
              <td>${l.deviationPct > 0 ? '+' : ''}${l.deviationPct.toFixed(1)}%</td>
              <td>${Utils.money(l.plannedCost)}</td>
              <td>${Utils.money(l.actualCost)}</td>
            </tr>`).join('') || '<tr><td colspan="8">لا توجد مواد</td></tr>'}
          </tbody>
        </table>
      </div>

      ${rolls.length ? `
      <h4 class="mb-2">الرولات المنتجة من التشغيلة (${rolls.length})</h4>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>الرول</th><th>التاريخ</th><th>النوع</th><th>الجرام</th><th>الوزن</th><th>الحالة</th></tr></thead>
          <tbody>
            ${rolls.map(r => `<tr>
              <td class="fw-600">${Utils.esc(r.rollNumber)}</td>
              <td>${Utils.formatDate(r.date)}</td>
              <td>${Utils.esc(r.paperType)}</td>
              <td>${Utils.esc(r.gram)}</td>
              <td>${Utils.formatNum(r.weight)} كجم</td>
              <td><span class="badge ${(Utils.ROLL_STATUS[r.status] || {}).badge || 'badge-gray'}">${(Utils.ROLL_STATUS[r.status] || {}).label || r.status}</span></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>` : ''}
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إغلاق</button>
      ${this.canEdit() && ['approved', 'in_production'].includes(b.status) && !b.actualPosted ? `<button class="btn btn-primary" onclick="Modal.close(); Preparation.openActualForm('${id}')">تسجيل الفعلي</button>` : ''}
    `;
    Modal.open('التشغيلة ' + b.no, body, footer, 'lg');
  },

  /* ============ المخطط مقابل الفعلي (تقرير) ============ */
  _renderVariance(panel) {
    const batches = Storage.list('batches').filter(b => b.status !== 'cancelled');
    const rows = [];
    batches.forEach(b => {
      const bc = DB.batchCost(b.id);
      if (!bc) return;
      bc.lines.forEach(l => {
        rows.push({ batch: b.no, date: b.date, ...l });
      });
    });
    const over = rows.filter(r => r.qtyDiff > 0);

    panel.innerHTML = `
      <div class="stats-grid mb-4">
        <div class="stat-card is-blue"><div class="stat-icon">⚗</div><div class="stat-label">عدد التشغيلات</div><div class="stat-value">${batches.length}</div></div>
        <div class="stat-card is-red"><div class="stat-icon">↑</div><div class="stat-label">مواد تجاوزت المخطط</div><div class="stat-value">${over.length}</div></div>
        <div class="stat-card is-gold"><div class="stat-icon">Σ</div><div class="stat-label">إجمالي الانحراف في التكلفة</div><div class="stat-value">${Utils.money(rows.reduce((s, r) => s + r.costDiff, 0))}</div></div>
      </div>
      <div class="card">
        <div class="card-header">
          <h3>📊 المخطط مقابل الفعلي لكل مادة ولكل تشغيلة</h3>
          <div class="actions">
            <button class="btn btn-outline" onclick="Reports.exportTableExcel('المخطط مقابل الفعلي', ['التشغيلة','التاريخ','المادة','الفئة','مخطط','فعلي','الفرق','الانحراف%','تكلفة مخططة','تكلفة فعلية','فرق التكلفة'], Preparation._varianceRows())">💾 تصدير Excel</button>
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <div class="filter-bar" style="padding:14px 20px 0">
            <input type="text" id="varSearch" placeholder="بحث برقم التشغيلة أو المادة..." class="form-control form-control-sm">
          </div>
          <div class="table-wrap mt-3">
            <table class="data-table">
              <thead><tr><th>التشغيلة</th><th>التاريخ</th><th>المادة</th><th>الفئة</th><th>المخطط</th><th>الفعلي</th><th>الفرق</th><th>الانحراف %</th><th>تكلفة مخططة</th><th>تكلفة فعلية</th><th>فرق التكلفة</th></tr></thead>
              <tbody id="varTbody">
                ${rows.length === 0 ? '<tr><td colspan="11"><div class="empty-state"><p>لا توجد تشغيلات بعد</p></div></td></tr>' : ''}
                ${rows.map(r => `<tr data-search="${Utils.esc(r.batch + ' ' + r.name)}">
                  <td class="fw-600">${Utils.esc(r.batch)}</td>
                  <td>${Utils.formatDate(r.date)}</td>
                  <td>${Utils.esc(r.name)}</td>
                  <td>${Utils.esc(r.category)}</td>
                  <td>${Utils.formatNum(r.plannedQty)}</td>
                  <td>${Utils.formatNum(r.actualQty)}</td>
                  <td>${this._diffBadge(r.qtyDiff)}</td>
                  <td style="color:${r.deviationPct > 0 ? 'var(--c-red)' : 'var(--c-green)'}">${r.deviationPct > 0 ? '+' : ''}${r.deviationPct.toFixed(1)}%</td>
                  <td>${Utils.money(r.plannedCost)}</td>
                  <td>${Utils.money(r.actualCost)}</td>
                  <td style="color:${r.costDiff > 0 ? 'var(--c-red)' : 'var(--c-green)'}">${Utils.money(r.costDiff)}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    document.getElementById('varSearch').addEventListener('input', Utils.debounce(() => {
      const q = document.getElementById('varSearch').value.toLowerCase().trim();
      document.querySelectorAll('#varTbody tr[data-search]').forEach(tr => {
        tr.style.display = !q || tr.dataset.search.toLowerCase().includes(q) ? '' : 'none';
      });
    }, 250));
  },

  _varianceRows() {
    const rows = [];
    Storage.list('batches').filter(b => b.status !== 'cancelled').forEach(b => {
      const bc = DB.batchCost(b.id);
      if (!bc) return;
      bc.lines.forEach(l => rows.push([b.no, b.date, l.name, l.category, l.plannedQty, l.actualQty, l.qtyDiff, l.deviationPct.toFixed(1) + '%', l.plannedCost, l.actualCost, l.costDiff]));
    });
    return rows;
  },

  /* ============ تكاليف التشغيلات ============ */
  _renderCosts(panel) {
    const batches = Storage.list('batches').filter(b => b.status !== 'cancelled' && b.status !== 'draft');
    const settings = Storage.obj('settings');
    const rows = batches.map(b => {
      const bc = DB.batchCost(b.id);
      const rolls = Storage.list('rolls').filter(r => r.batchId === b.id);
      return { b, bc, rolls };
    });
    const totalCost = rows.reduce((s, r) => s + (r.bc ? r.bc.total : 0), 0);
    const totalWeight = rows.reduce((s, r) => s + (r.bc ? r.bc.producedWeight : 0), 0);

    panel.innerHTML = `
      <div class="stats-grid mb-4">
        <div class="stat-card is-blue"><div class="stat-icon">⚗</div><div class="stat-label">عدد التشغيلات</div><div class="stat-value">${rows.length}</div></div>
        <div class="stat-card is-gold"><div class="stat-icon">Σ</div><div class="stat-label">إجمالي التكلفة</div><div class="stat-value">${Utils.money(totalCost, 0)}</div><div class="stat-foot">${Utils.esc(settings.currency || 'ج.م')}</div></div>
        <div class="stat-card is-green"><div class="stat-icon">⚖</div><div class="stat-label">إجمالي الوزن المنتج</div><div class="stat-value">${Utils.formatNum(totalWeight / 1000, 2)}</div><div class="stat-foot">طن</div></div>
        <div class="stat-card is-blue"><div class="stat-icon">%</div><div class="stat-label">متوسط تكلفة الطن</div><div class="stat-value">${Utils.money(totalWeight > 0 ? totalCost / (totalWeight / 1000) : 0, 0)}</div></div>
      </div>
      <div class="card">
        <div class="card-header">
          <h3>Σ تكاليف التشغيلات (مباشرة وغير مباشرة)</h3>
          <div class="actions">
            <button class="btn btn-outline" onclick="Reports.exportTableExcel('تكاليف التشغيلات', ['التشغيلة','التاريخ','الحالة','مواد مخططة','مواد فعلية','عمالة','كهرباء','غير مباشرة','إضافات','الإجمالي','الوزن كجم','تكلفة الطن','عدد الرولات'], Preparation._costRows())">💾 تصدير Excel</button>
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>التشغيلة</th><th>التاريخ</th><th>الحالة</th><th>مواد مخططة</th><th>مواد فعلية</th><th>عمالة</th><th>كهرباء</th><th>غير مباشرة</th><th>إضافات</th><th>الإجمالي</th><th>الوزن</th><th>تكلفة الطن</th><th>رولات</th></tr></thead>
              <tbody>
                ${rows.length === 0 ? '<tr><td colspan="13"><div class="empty-state"><p>لا توجد تشغيلات معتمدة بعد</p></div></td></tr>' : ''}
                ${rows.map(({ b, bc, rolls }) => `<tr>
                  <td class="fw-600">${Utils.esc(b.no)}</td>
                  <td>${Utils.formatDate(b.date)}</td>
                  <td><span class="badge ${(this.STATUS[b.status] || {}).badge}">${(this.STATUS[b.status] || {}).label}</span></td>
                  <td>${Utils.money(bc ? bc.matPlanned : 0, 0)}</td>
                  <td>${Utils.money(bc ? bc.matActual : 0, 0)}</td>
                  <td>${Utils.money(bc ? bc.laborCost : 0, 0)}</td>
                  <td>${Utils.money(bc ? bc.elecCost : 0, 0)}</td>
                  <td>${Utils.money(bc ? bc.overheadCost : 0, 0)}</td>
                  <td>${Utils.money(bc ? bc.extras : 0, 0)}</td>
                  <td class="fw-600">${Utils.money(bc ? bc.total : 0, 0)}</td>
                  <td>${Utils.formatNum(bc ? bc.producedWeight : 0)}</td>
                  <td class="fw-600">${Utils.money(bc ? bc.costPerTon : 0, 0)}</td>
                  <td>${rolls.length}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="alert alert-info m-3" style="margin:12px 20px">
            المعدلات المستخدمة: عمالة ${Utils.money(Utils.toNum(settings.laborRatePerTon))}/طن • كهرباء ${Utils.money(Utils.toNum(settings.electricityRatePerTon))}/طن • غير مباشرة ${Utils.money(Utils.toNum(settings.overheadRatePerTon))}/طن — تُعدل من إدارة النظام. التكاليف غير المباشرة توزع على الوزن المنتج.
          </div>
        </div>
      </div>
    `;
  },

  _costRows() {
    return Storage.list('batches').filter(b => !['cancelled', 'draft'].includes(b.status)).map(b => {
      const bc = DB.batchCost(b.id);
      const rolls = Storage.list('rolls').filter(r => r.batchId === b.id).length;
      return [b.no, b.date, (this.STATUS[b.status] || {}).label || b.status,
        bc ? bc.matPlanned : 0, bc ? bc.matActual : 0, bc ? bc.laborCost : 0,
        bc ? bc.elecCost : 0, bc ? bc.overheadCost : 0, bc ? bc.extras : 0,
        bc ? bc.total : 0, bc ? bc.producedWeight : 0, bc ? Math.round(bc.costPerTon) : 0, rolls];
    });
  }
};
