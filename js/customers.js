/* ============================================
   customers.js - إدارة العملاء وكشوف الحساب
   العملاء مرتبطون بالشركات القديمة بالمعرف
   ============================================ */

const Customers = {
  _activeTab: 'list',

  render(container) {
    const tab = this._activeTab;
    container.innerHTML = `
      <div class="tabs">
        <button class="tab-btn ${tab === 'list' ? 'active' : ''}" data-tab="list">العملاء</button>
        <button class="tab-btn ${tab === 'statement' ? 'active' : ''}" data-tab="statement">كشف حساب</button>
      </div>
      <div id="custPanel"></div>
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
    const panel = document.getElementById('custPanel');
    if (!panel) return;
    if (this._activeTab === 'statement') this._renderStatement(panel);
    else this._renderList(panel);
  },

  /* ============ قائمة العملاء ============ */
  _renderList(panel) {
    const customers = Storage.list('customers');
    const cur = Storage.obj('settings').currency || 'ج.م';
    let totalDue = 0;
    const rows = customers.map(c => {
      const bal = DB.customerBalance(c.id);
      totalDue += bal;
      const overLimit = c.creditLimit > 0 && bal > c.creditLimit;
      return { c, bal, overLimit };
    });

    panel.innerHTML = `
      <div class="stats-grid mb-4">
        <div class="stat-card is-blue"><div class="stat-icon">▣</div><div class="stat-label">عدد العملاء</div><div class="stat-value">${customers.length}</div></div>
        <div class="stat-card is-gold"><div class="stat-icon">Σ</div><div class="stat-label">إجمالي المديونيات</div><div class="stat-value">${Utils.money(totalDue, 0)}</div><div class="stat-foot">${cur}</div></div>
        <div class="stat-card is-red"><div class="stat-icon">!</div><div class="stat-label">تجاوزوا حد الائتمان</div><div class="stat-value">${rows.filter(r => r.overLimit).length}</div></div>
      </div>
      <div class="card">
        <div class="card-header">
          <h3>▣ العملاء</h3>
          <div class="actions">
            <button class="btn btn-outline" onclick="Customers.exportExcel()">💾 تصدير Excel</button>
            ${(Auth.can('customers') || Auth.isAdmin()) ? `<button class="btn btn-primary" onclick="Customers.openForm()">+ عميل جديد</button>` : ''}
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <div class="filter-bar" style="padding:14px 20px 0">
            <input type="text" id="custSearch" placeholder="بحث بالاسم أو الكود..." class="form-control form-control-sm">
          </div>
          <div class="table-wrap mt-3">
            <table class="data-table">
              <thead><tr>
                <th>الكود</th><th>الاسم</th><th>الهاتف</th><th>الرقم الضريبي</th>
                <th>حد الائتمان</th><th>الرصيد المستحق</th><th>الحالة</th><th></th>
              </tr></thead>
              <tbody id="custTbody">
                ${rows.length === 0 ? '<tr><td colspan="8"><div class="empty-state"><div class="empty-icon">∅</div><p>لا يوجد عملاء. اضغط "+ عميل جديد"</p></div></td></tr>' : ''}
                ${rows.map(({ c, bal, overLimit }) => `<tr data-search="${Utils.esc((c.code + ' ' + c.name).toLowerCase())}">
                  <td class="fw-600">${Utils.esc(c.code)}</td>
                  <td>${Utils.esc(c.name)}${c.companyId ? ' <span class="badge badge-blue" style="font-size:10px">شركة</span>' : ''}</td>
                  <td>${Utils.esc(c.phone || '—')}</td>
                  <td>${Utils.esc(c.taxId || '—')}</td>
                  <td>${c.creditLimit > 0 ? Utils.money(c.creditLimit, 0) : '—'}</td>
                  <td class="fw-600" style="color:${bal > 0 ? 'var(--c-red)' : bal < 0 ? 'var(--c-green)' : 'inherit'}">${Utils.money(bal)} ${cur}</td>
                  <td>${overLimit ? '<span class="badge badge-red">تجاوز الحد</span>' : c.active ? '<span class="badge badge-green">نشط</span>' : '<span class="badge badge-gray">موقوف</span>'}</td>
                  <td>
                    <div class="row-actions">
                      <button class="btn btn-outline btn-sm" onclick="Customers.viewStatement('${c.id}')">كشف حساب</button>
                      ${(Auth.can('customers') || Auth.isAdmin()) ? `<button class="btn btn-outline btn-sm" onclick="Customers.openForm('${c.id}')">✎</button>` : ''}
                    </div>
                  </td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    document.getElementById('custSearch').addEventListener('input', Utils.debounce(() => {
      const q = document.getElementById('custSearch').value.toLowerCase().trim();
      document.querySelectorAll('#custTbody tr[data-search]').forEach(tr => {
        tr.style.display = !q || tr.dataset.search.includes(q) ? '' : 'none';
      });
    }, 250));
  },

  openForm(editId = null) {
    const edit = editId ? Storage.find('customers', editId) : null;
    const body = `
      <form id="customerForm">
        <div class="form-grid">
          <div class="form-group">
            <label>كود العميل <span class="req">*</span></label>
            <input type="text" name="code" required value="${edit ? Utils.esc(edit.code) : 'CU' + (Storage.list('customers').length + 1)}" class="form-control">
          </div>
          <div class="form-group">
            <label>الاسم <span class="req">*</span></label>
            <input type="text" name="name" required value="${edit ? Utils.esc(edit.name) : ''}" class="form-control">
          </div>
          <div class="form-group">
            <label>الهاتف</label>
            <input type="text" name="phone" value="${edit ? Utils.esc(edit.phone || '') : ''}" class="form-control">
          </div>
          <div class="form-group">
            <label>العنوان</label>
            <input type="text" name="address" value="${edit ? Utils.esc(edit.address || '') : ''}" class="form-control">
          </div>
          <div class="form-group">
            <label>الرقم الضريبي</label>
            <input type="text" name="taxId" value="${edit ? Utils.esc(edit.taxId || '') : ''}" class="form-control">
          </div>
          <div class="form-group">
            <label>حد الائتمان</label>
            <input type="number" name="creditLimit" step="0.01" min="0" value="${edit ? edit.creditLimit || '' : ''}" class="form-control" placeholder="0 = بدون حد">
            <div class="form-hint">تنبيه ورفض عند تجاوز الرصيد لهذا الحد</div>
          </div>
          ${!edit ? `
          <div class="form-group">
            <label>رصيد أول المدة (مدين + / دائن -)</label>
            <input type="number" name="openingBalance" step="0.01" value="0" class="form-control">
            <div class="form-hint">رصيد قديم مستحق على العميل قبل استخدام النظام</div>
          </div>` : ''}
          <div class="form-group">
            <label>الحالة</label>
            <select name="active" class="form-control">
              <option value="true" ${edit ? (edit.active ? 'selected' : '') : 'selected'}>نشط</option>
              <option value="false" ${edit && !edit.active ? 'selected' : ''}>موقوف</option>
            </select>
          </div>
        </div>
        <div class="form-group mt-2">
          <label>ملاحظات</label>
          <textarea name="notes" rows="2" class="form-control">${edit ? Utils.esc(edit.notes || '') : ''}</textarea>
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Customers.save(${edit ? `'${edit.id}'` : 'null'})">حفظ</button>
    `;
    Modal.open(edit ? 'تعديل عميل' : 'عميل جديد', body, footer, 'md');
  },

  save(editId) {
    const form = document.getElementById('customerForm');
    const fd = new FormData(form);
    const data = {
      code: (fd.get('code') || '').trim(),
      name: (fd.get('name') || '').trim(),
      phone: fd.get('phone') || '',
      address: fd.get('address') || '',
      taxId: fd.get('taxId') || '',
      creditLimit: Utils.toNum(fd.get('creditLimit')),
      active: fd.get('active') === 'true',
      notes: fd.get('notes') || ''
    };
    if (!data.code || !data.name) return Toast.error('بيانات ناقصة', 'الكود والاسم مطلوبان');
    const dup = Storage.list('customers').find(c => c.code === data.code && c.id !== editId);
    if (dup) return Toast.error('كود مكرر', `الكود ${data.code} مستخدم بالفعل`);

    if (editId) {
      Storage.update('customers', editId, data);
      Audit.log('update', 'customer', editId, { newValue: data.name, notes: `تعديل عميل ${data.name}` });
      Toast.success('تم', 'تم تعديل بيانات العميل');
    } else {
      data.id = Utils.uid('cu');
      data.openingBalance = Utils.toNum(fd.get('openingBalance'));
      data.companyId = null;
      data.createdAt = Utils.nowDateTime();
      Storage.insert('customers', data);
      Audit.log('create', 'customer', data.id, { newValue: data.name, notes: `إضافة عميل ${data.name}` });
      Toast.success('تم', `تمت إضافة العميل ${data.name}`);
    }
    Modal.close();
    this._renderPanel();
  },

  /* ============ كشف الحساب ============ */
  statementRows(custId) {
    const cust = Storage.find('customers', custId);
    const rows = [];
    if (cust && Utils.toNum(cust.openingBalance) !== 0) {
      rows.push({ date: cust.createdAt || '', doc: 'رصيد أول المدة', desc: '', debit: Utils.toNum(cust.openingBalance) > 0 ? Utils.toNum(cust.openingBalance) : 0, credit: Utils.toNum(cust.openingBalance) < 0 ? -Utils.toNum(cust.openingBalance) : 0, balance: Utils.toNum(cust.openingBalance) });
    }
    let bal = cust ? Utils.toNum(cust.openingBalance) : 0;
    const items = [];
    Storage.list('invoices').forEach(inv => {
      if (inv.customerId === custId && inv.status === 'approved') {
        items.push({ date: inv.date, doc: 'فاتورة ' + inv.no, desc: `${(inv.lines || []).length} بكرة`, debit: Utils.toNum(inv.total), credit: 0, ref: inv.id, type: 'invoice' });
        if (Utils.toNum(inv.paid) > 0) {
          items.push({ date: inv.date, doc: 'مدفوع مع فاتورة ' + inv.no, desc: '', debit: 0, credit: Utils.toNum(inv.paid), ref: inv.id, type: 'invoice_paid' });
        }
      }
    });
    Storage.list('vouchers').forEach(v => {
      if (v.partyType === 'customer' && v.partyId === custId && v.status !== 'cancelled') {
        items.push({ date: v.date, doc: 'سند قبض ' + v.no, desc: v.notes || '', debit: 0, credit: Utils.toNum(v.amount), ref: v.id, type: 'voucher' });
      }
    });
    Storage.list('returns').forEach(r => {
      if (r.customerId === custId && r.status === 'approved') {
        items.push({ date: r.date, doc: 'مرتجع ' + r.no, desc: r.reason || '', debit: 0, credit: Utils.toNum(r.creditAmount), ref: r.id, type: 'return' });
      }
    });
    items.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    items.forEach(it => {
      bal = Math.round((bal + it.debit - it.credit) * 100) / 100;
      rows.push({ ...it, balance: bal });
    });
    return rows;
  },

  _renderStatement(panel) {
    const customers = Storage.list('customers');
    panel.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>📄 كشف حساب عميل</h3></div>
        <div class="card-body">
          <div class="form-grid mb-3">
            <div class="form-group">
              <label>العميل <span class="req">*</span></label>
              <select id="stmtCustomer" class="form-control" onchange="Customers.viewStatement(this.value)">
                <option value="">اختر العميل...</option>
                ${customers.map(c => `<option value="${c.id}">${Utils.esc(c.code)} - ${Utils.esc(c.name)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div id="stmtOutput"><div class="empty-state"><p>اختر عميلاً لعرض كشف حسابه التفصيلي</p></div></div>
        </div>
      </div>
    `;
  },

  viewStatement(custId) {
    if (!custId) return;
    if (this._activeTab !== 'statement') {
      this._activeTab = 'statement';
      App.navigate('customers');
      setTimeout(() => this.viewStatement(custId), 50);
      return;
    }
    const sel = document.getElementById('stmtCustomer');
    if (sel) sel.value = custId;
    const cust = Storage.find('customers', custId);
    if (!cust) return;
    const rows = this.statementRows(custId);
    const bal = DB.customerBalance(custId);
    const out = document.getElementById('stmtOutput');
    const cur = Storage.obj('settings').currency || 'ج.م';
    if (!out) return;

    out.innerHTML = `
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>التاريخ</th><th>المستند</th><th>الوصف</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead>
          <tbody>
            ${rows.length === 0 ? '<tr><td colspan="6">لا توجد حركات على هذا العميل</td></tr>' : ''}
            ${rows.map(r => `<tr>
              <td>${Utils.formatDate(r.date)}</td>
              <td class="fw-600">${Utils.esc(r.doc)}</td>
              <td style="font-size:12px">${Utils.esc(r.desc || '')}</td>
              <td>${r.debit ? Utils.money(r.debit) : '—'}</td>
              <td>${r.credit ? Utils.money(r.credit) : '—'}</td>
              <td class="fw-600">${Utils.money(r.balance)}</td>
            </tr>`).join('')}
          </tbody>
          <tfoot>
            <tr style="background:var(--c-gray-100);font-weight:700">
              <td colspan="3">الرصيد النهائي المستحق على العميل</td>
              <td>${Utils.money(rows.reduce((s, r) => s + r.debit, 0))}</td>
              <td>${Utils.money(rows.reduce((s, r) => s + r.credit, 0))}</td>
              <td style="color:${bal > 0 ? 'var(--c-red)' : 'var(--c-green)'}">${Utils.money(bal)} ${cur}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div class="actions mt-3" style="display:flex;gap:8px">
        <button class="btn btn-outline btn-sm" onclick="Print.doc('customer_statement', '${custId}')">🖨 طباعة / PDF</button>
        <button class="btn btn-outline btn-sm" onclick="Customers.exportStatementExcel('${custId}')">💾 تصدير Excel</button>
      </div>
    `;
  },

  exportExcel() {
    const rows = Storage.list('customers').map(c => {
      const bal = DB.customerBalance(c.id);
      return [c.code, c.name, c.phone || '', c.address || '', c.taxId || '', c.creditLimit || 0, bal, c.active ? 'نشط' : 'موقوف'];
    });
    Reports.exportTableExcel('العملاء', ['الكود', 'الاسم', 'الهاتف', 'العنوان', 'الرقم الضريبي', 'حد الائتمان', 'الرصيد المستحق', 'الحالة'], rows);
  },

  exportStatementExcel(custId) {
    const cust = Storage.find('customers', custId);
    if (!cust) return;
    const rows = this.statementRows(custId).map(r => [r.date, r.doc, r.desc || '', r.debit || '', r.credit || '', r.balance]);
    Reports.exportTableExcel('كشف حساب ' + cust.name, ['التاريخ', 'المستند', 'الوصف', 'مدين', 'دائن', 'الرصيد'], rows);
  }
};
