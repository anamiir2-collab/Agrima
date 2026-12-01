/* ============================================
   finance.js - النظام المالي المتكامل
   الخزائن والسندات • المصروفات • المشتريات والموردون
   شجرة الحسابات • القيود اليومية • دفتر الأستاذ
   ميزان المراجعة • قائمة الدخل • الميزانية • الإقفال
   ============================================ */

const Finance = {
  _activeTab: 'treasury',

  render(container) {
    const tab = this._activeTab;
    container.innerHTML = `
      <div class="tabs tabs-scroll">
        <button class="tab-btn ${tab === 'treasury' ? 'active' : ''}" data-tab="treasury">💰 الخزائن والسندات</button>
        <button class="tab-btn ${tab === 'purchases' ? 'active' : ''}" data-tab="purchases">🛒 المشتريات</button>
        <button class="tab-btn ${tab === 'suppliers' ? 'active' : ''}" data-tab="suppliers">الموردون</button>
        <button class="tab-btn ${tab === 'expenses' ? 'active' : ''}" data-tab="expenses">المصروفات</button>
        <button class="tab-btn ${tab === 'accounts' ? 'active' : ''}" data-tab="accounts">شجرة الحسابات</button>
        <button class="tab-btn ${tab === 'journal' ? 'active' : ''}" data-tab="journal">القيود اليومية</button>
        <button class="tab-btn ${tab === 'ledger' ? 'active' : ''}" data-tab="ledger">دفتر الأستاذ</button>
        <button class="tab-btn ${tab === 'trial' ? 'active' : ''}" data-tab="trial">ميزان المراجعة</button>
        <button class="tab-btn ${tab === 'income' ? 'active' : ''}" data-tab="income">قائمة الدخل</button>
        <button class="tab-btn ${tab === 'balance' ? 'active' : ''}" data-tab="balance">الميزانية العمومية</button>
      </div>
      <div id="finPanel"></div>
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
    const panel = document.getElementById('finPanel');
    if (!panel) return;
    const map = {
      treasury: '_rTreasury', purchases: '_rPurchases', suppliers: '_rSuppliers',
      expenses: '_rExpenses', accounts: '_rAccounts', journal: '_rJournal',
      ledger: '_rLedger', trial: '_rTrial', income: '_rIncome', balance: '_rBalance'
    };
    this[map[this._activeTab]](panel);
  },

  canFin() {
    return Auth.isAdmin() || Auth.isRole('accountant');
  },

  /* ============ الخزائن والسندات ============ */
  _rTreasury(panel) {
    const treasuries = Storage.list('treasuries');
    const vouchers = Storage.list('vouchers').slice().reverse().slice(0, 200);
    const cur = Storage.obj('settings').currency || 'ج.م';
    const totalBal = treasuries.reduce((s, t) => s + DB.Treasury.balance(t.id), 0);

    const typeLabels = { receipt: 'سند قبض', payment: 'سند صرف', transfer: 'تحويل' };
    const typeBadges = { receipt: 'badge-green', payment: 'badge-red', transfer: 'badge-blue' };

    panel.innerHTML = `
      <div class="stats-grid mb-4">
        ${treasuries.map(t => `
          <div class="stat-card is-blue">
            <div class="stat-icon">💰</div>
            <div class="stat-label">${Utils.esc(t.name)}</div>
            <div class="stat-value">${Utils.money(DB.Treasury.balance(t.id), 0)}</div>
            <div class="stat-foot">رصيد ${cur} • افتتاحي ${Utils.money(t.openingBalance, 0)}</div>
          </div>`).join('') || '<div class="stat-card is-gold"><div class="stat-icon">!</div><div class="stat-label">لا توجد خزائن</div></div>'}
        <div class="stat-card is-green"><div class="stat-icon">Σ</div><div class="stat-label">إجمالي النقدية</div><div class="stat-value">${Utils.money(totalBal, 0)}</div><div class="stat-foot">${cur}</div></div>
      </div>

      <div class="card mb-4">
        <div class="card-header">
          <h3>🧾 السندات</h3>
          <div class="actions">
            ${this.canFin() ? `
              <button class="btn btn-success" onclick="Finance.openVoucherForm('receipt')">+ سند قبض</button>
              <button class="btn btn-danger" onclick="Finance.openVoucherForm('payment')">+ سند صرف</button>
              <button class="btn btn-outline" onclick="Finance.openTransferForm()">⇄ تحويل بين الخزائن</button>
              ${treasuries.length ? `<button class="btn btn-outline" onclick="Finance.openTreasuryForm()">+ خزينة جديدة</button>` : ''}
            ` : ''}
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <div class="filter-bar" style="padding:14px 20px 0">
            <select id="vcTypeFilter" class="form-control form-control-sm" onchange="Finance._filterVouchers()">
              <option value="">كل الأنواع</option>
              <option value="receipt">سندات قبض</option>
              <option value="payment">سندات صرف</option>
              <option value="transfer">تحويلات</option>
            </select>
          </div>
          <div class="table-wrap mt-3">
            <table class="data-table">
              <thead><tr><th>الرقم</th><th>النوع</th><th>الخزينة</th><th>التاريخ</th><th>المبلغ</th><th>الطرف</th><th>البيان</th><th>المستخدم</th><th></th></tr></thead>
              <tbody id="vcTbody">
                ${vouchers.length === 0 ? '<tr><td colspan="9"><div class="empty-state"><p>لا توجد سندات بعد</p></div></td></tr>' : ''}
                ${vouchers.map(v => {
                  let party = '—';
                  if (v.partyType === 'customer') party = DB.customerName(v.partyId) || '—';
                  else if (v.partyType === 'supplier') party = DB.supplierName(v.partyId) || '—';
                  else if (v.type === 'transfer') party = 'إلى ' + (DB.find('treasuries', v.toTreasuryId)?.name || '');
                  return `<tr data-vtype="${v.type}" data-vsearch="${Utils.esc((v.no + ' ' + party + ' ' + (v.notes || '')).toLowerCase())}">
                    <td class="fw-600">${Utils.esc(v.no)}</td>
                    <td><span class="badge ${typeBadges[v.type] || 'badge-gray'}">${typeLabels[v.type] || v.type}</span></td>
                    <td>${Utils.esc(v.treasuryName || '—')}</td>
                    <td>${Utils.formatDate(v.date)}</td>
                    <td class="fw-600">${Utils.money(v.amount)} ${cur}</td>
                    <td>${Utils.esc(party)}</td>
                    <td style="font-size:11px">${Utils.esc(v.notes || '—')}</td>
                    <td>${Utils.esc(v.createdByName || '—')}</td>
                    <td>
                      <div class="row-actions">
                        <button class="btn btn-outline btn-sm" onclick="Print.doc('voucher', '${v.id}')">🖨</button>
                        ${this.canFin() ? `<button class="btn btn-ghost btn-sm" onclick="Finance.cancelVoucher('${v.id}')" title="إلغاء بحركة عكسية">✕</button>` : ''}
                      </div>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3>📅 كشف الخزينة اليومي</h3></div>
        <div class="card-body">
          <div class="form-grid mb-3">
            <div class="form-group">
              <label>الخزينة</label>
              <select id="dailyTreasury" class="form-control">
                ${treasuries.map(t => `<option value="${t.id}">${Utils.esc(t.name)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label>من تاريخ</label>
              <input type="date" id="dailyFrom" class="form-control" value="${Utils.today()}">
            </div>
            <div class="form-group">
              <label>إلى تاريخ</label>
              <input type="date" id="dailyTo" class="form-control" value="${Utils.today()}">
            </div>
            <div class="form-group" style="display:flex;align-items:flex-end;gap:8px">
              <button class="btn btn-primary" onclick="Finance.showDailyStatement()">عرض الكشف</button>
              <button class="btn btn-outline" onclick="Print.doc('treasury_statement')">🖨 طباعة</button>
            </div>
          </div>
          <div id="dailyStatementOut"></div>
        </div>
      </div>
    `;
  },

  _filterVouchers() {
    const t = document.getElementById('vcTypeFilter').value;
    document.querySelectorAll('#vcTbody tr[data-vtype]').forEach(tr => {
      tr.style.display = !t || tr.dataset.vtype === t ? '' : 'none';
    });
  },

  openTreasuryForm() {
    const body = `
      <form id="treasuryForm">
        <div class="form-grid">
          <div class="form-group">
            <label>كود الخزينة <span class="req">*</span></label>
            <input type="text" name="code" required class="form-control" placeholder="TH2">
          </div>
          <div class="form-group">
            <label>اسم الخزينة <span class="req">*</span></label>
            <input type="text" name="name" required class="form-control" placeholder="خزينة المصنع">
          </div>
          <div class="form-group">
            <label>رصيد أول المدة</label>
            <input type="number" name="openingBalance" step="0.01" value="0" class="form-control">
          </div>
          <div class="form-group">
            <label>المسؤول</label>
            <input type="text" name="responsible" class="form-control">
          </div>
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Finance.saveTreasury()">حفظ</button>
    `;
    Modal.open('خزينة جديدة', body, footer, 'sm');
  },

  saveTreasury() {
    const fd = new FormData(document.getElementById('treasuryForm'));
    const data = {
      code: (fd.get('code') || '').trim(),
      name: (fd.get('name') || '').trim(),
      openingBalance: Utils.toNum(fd.get('openingBalance')),
      responsible: fd.get('responsible') || '',
      active: true
    };
    if (!data.code || !data.name) return Toast.error('بيانات ناقصة', 'الكود والاسم مطلوبان');
    data.id = Utils.uid('tr');
    data.createdAt = Utils.nowDateTime();
    Storage.insert('treasuries', data);
    Audit.log('create', 'treasury', data.id, { newValue: data.name, notes: `إضافة خزينة ${data.name}` });
    Toast.success('تم', `تمت إضافة الخزينة ${data.name}`);
    Modal.close();
    this._renderPanel();
  },

  openVoucherForm(type) {
    if (!this.canFin()) return Toast.error('صلاحية', 'السندات للمحاسب أو المدير فقط');
    const treasuries = Storage.list('treasuries').filter(t => t.active);
    if (!treasuries.length) return Toast.warning('لا توجد خزائن', 'أضف خزينة أولاً');
    const customers = Storage.list('customers').filter(c => c.active);
    const suppliers = Storage.list('suppliers');

    /* فواتير غير مسددة للربط */
    const openInvoices = Storage.list('invoices').filter(i => i.status === 'approved');
    const openPurchases = Storage.list('purchases').filter(p => p.status === 'approved' && Utils.toNum(p.total) - Utils.toNum(p.paid) > 0);

    const body = `
      <form id="voucherForm">
        <div class="form-grid">
          <div class="form-group">
            <label>النوع</label>
            <input type="text" class="form-control" value="${type === 'receipt' ? 'سند قبض' : 'سند صرف'}" readonly>
          </div>
          <div class="form-group">
            <label>الخزينة <span class="req">*</span></label>
            <select name="treasuryId" required class="form-control">
              ${treasuries.map(t => `<option value="${t.id}">${Utils.esc(t.name)} (الرصيد: ${Utils.money(DB.Treasury.balance(t.id), 0)})</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>التاريخ <span class="req">*</span></label>
            <input type="date" name="date" required value="${Utils.today()}" class="form-control">
          </div>
          <div class="form-group">
            <label>المبلغ <span class="req">*</span></label>
            <input type="number" name="amount" step="0.01" min="0.01" required class="form-control">
          </div>
          ${type === 'receipt' ? `
          <div class="form-group">
            <label>طرف السند</label>
            <select name="partyType" id="vcPartyType" class="form-control" onchange="Finance._toggleParty()">
              <option value="customer">عميل</option>
              <option value="other">آخر (بدون ربط)</option>
            </select>
          </div>
          <div class="form-group" id="vcPartyGroup">
            <label>العميل</label>
            <select name="partyId" id="vcPartyId" class="form-control" onchange="Finance._loadOpenInvoices()">
              ${customers.map(c => `<option value="${c.id}">${Utils.esc(c.name)} (رصيده: ${Utils.money(DB.customerBalance(c.id), 0)})</option>`).join('')}
            </select>
          </div>
          <div class="form-group" id="vcInvoiceGroup" style="display:none">
            <label>ربط بفاتورة (اختياري)</label>
            <select name="invoiceId" id="vcInvoiceId" class="form-control">
              <option value="">— بدون ربط —</option>
            </select>
          </div>` : `
          <div class="form-group">
            <label>طرف السند</label>
            <select name="partyType" id="vcPartyType" class="form-control" onchange="Finance._toggleParty()">
              <option value="supplier">مورد</option>
              <option value="other">آخر (بدون ربط)</option>
            </select>
          </div>
          <div class="form-group" id="vcPartyGroup">
            <label>المورد</label>
            <select name="partyId" id="vcPartyId" class="form-control">
              ${suppliers.map(s => `<option value="${s.id}">${Utils.esc(s.name)} (مستحق عليه: ${Utils.money(DB.supplierBalance(s.id), 0)})</option>`).join('')}
            </select>
          </div>
          <div class="form-group" id="vcInvoiceGroup" style="display:none">
            <label>ربط بفاتورة شراء (اختياري)</label>
            <select name="purchaseId" id="vcPurchaseId" class="form-control">
              <option value="">— بدون ربط —</option>
              ${openPurchases.map(p => `<option value="${p.id}">${Utils.esc(p.no)} - ${Utils.esc(p.supplierName || '')} - متبقي ${Utils.money(Utils.toNum(p.total) - Utils.toNum(p.paid))}</option>`).join('')}
            </select>
          </div>`}
          <div class="form-group">
            <label>وسيلة الدفع</label>
            <select name="method" class="form-control">
              <option value="cash">نقدي</option>
              <option value="cheque">شيك</option>
              <option value="bank">تحويل بنكي</option>
            </select>
          </div>
        </div>
        <div class="form-group mt-2">
          <label>البيان / ملاحظات</label>
          <textarea name="notes" rows="2" class="form-control"></textarea>
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Finance.saveVoucher('${type}')">حفظ السند وترحيله</button>
    `;
    Modal.open(type === 'receipt' ? 'سند قبض جديد' : 'سند صرف جديد', body, footer, 'md');
    this._currentVoucherType = type;
  },

  _toggleParty() {
    const pt = document.getElementById('vcPartyType').value;
    const grp = document.getElementById('vcInvoiceGroup');
    const partyGrp = document.getElementById('vcPartyGroup');
    if (pt === 'other') {
      partyGrp.style.display = 'none';
      if (grp) grp.style.display = 'none';
    } else {
      partyGrp.style.display = '';
      if (grp && this._currentVoucherType === 'receipt') { grp.style.display = ''; this._loadOpenInvoices(); }
    }
  },

  _loadOpenInvoices() {
    const custId = document.getElementById('vcPartyId').value;
    const grp = document.getElementById('vcInvoiceId');
    if (!grp) return;
    const invs = Storage.list('invoices').filter(i => i.status === 'approved' && i.customerId === custId);
    grp.innerHTML = '<option value="">— بدون ربط —</option>' + invs.map(i =>
      `<option value="${i.id}">${Utils.esc(i.no)} - إجمالي ${Utils.money(i.total)} - مدفوع ${Utils.money(i.paid || 0)}</option>`).join('');
  },

  saveVoucher(type) {
    const form = document.getElementById('voucherForm');
    const fd = new FormData(form);
    try {
      const v = DB.Treasury.addVoucher({
        type,
        treasuryId: fd.get('treasuryId'),
        date: fd.get('date'),
        amount: fd.get('amount'),
        partyType: fd.get('partyType') || null,
        partyId: fd.get('partyType') === 'other' ? null : (fd.get('partyId') || null),
        invoiceId: type === 'receipt' ? (fd.get('invoiceId') || null) : null,
        purchaseId: type === 'payment' ? (fd.get('purchaseId') || null) : null,
        method: fd.get('method'),
        notes: fd.get('notes') || ''
      });
      /* تحديث مدفوع الفاتورة المرتبطة */
      if (type === 'receipt' && v.invoiceId) {
        const inv = Storage.find('invoices', v.invoiceId);
        if (inv) {
          const newPaid = Math.round((Utils.toNum(inv.paid) + Utils.toNum(v.amount)) * 100) / 100;
          Storage.update('invoices', inv.id, {
            paid: newPaid,
            status: newPaid >= Utils.toNum(inv.total) ? 'approved' : inv.status
          });
        }
      }
      if (type === 'payment' && v.purchaseId) {
        const p = Storage.find('purchases', v.purchaseId);
        if (p) {
          Storage.update('purchases', p.id, { paid: Math.round((Utils.toNum(p.paid) + Utils.toNum(v.amount)) * 100) / 100 });
        }
      }
      Toast.success('تم الحفظ', `السند ${v.no} بمبلغ ${Utils.money(v.amount)} - تم ترحيل القيد`);
      Modal.close();
      this._renderPanel();
    } catch (e) {
      Toast.error('فشل', e.message);
    }
  },

  openTransferForm() {
    const treasuries = Storage.list('treasuries').filter(t => t.active);
    if (treasuries.length < 2) return Toast.warning('خزينتان مطلوبتان', 'التحويل يحتاج خزينتين على الأقل');
    const body = `
      <form id="transferForm">
        <div class="form-grid">
          <div class="form-group">
            <label>من خزينة <span class="req">*</span></label>
            <select name="treasuryId" required class="form-control">
              ${treasuries.map(t => `<option value="${t.id}">${Utils.esc(t.name)} (${Utils.money(DB.Treasury.balance(t.id), 0)})</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>إلى خزينة <span class="req">*</span></label>
            <select name="toTreasuryId" required class="form-control">
              ${treasuries.map(t => `<option value="${t.id}">${Utils.esc(t.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>التاريخ <span class="req">*</span></label>
            <input type="date" name="date" required value="${Utils.today()}" class="form-control">
          </div>
          <div class="form-group">
            <label>المبلغ <span class="req">*</span></label>
            <input type="number" name="amount" step="0.01" min="0.01" required class="form-control">
          </div>
        </div>
        <div class="form-group mt-2">
          <label>ملاحظات</label>
          <input type="text" name="notes" class="form-control">
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Finance.saveTransfer()">تنفيذ التحويل</button>
    `;
    Modal.open('تحويل بين الخزائن', body, footer, 'sm');
  },

  saveTransfer() {
    const fd = new FormData(document.getElementById('transferForm'));
    const from = fd.get('treasuryId');
    const to = fd.get('toTreasuryId');
    if (from === to) return Toast.error('نفس الخزينة', 'اختر خزينتين مختلفتين');
    try {
      const v = DB.Treasury.addVoucher({
        type: 'transfer', treasuryId: from, toTreasuryId: to,
        date: fd.get('date'), amount: fd.get('amount'),
        notes: fd.get('notes') || ''
      });
      Toast.success('تم التحويل', `السند ${v.no} بمبلغ ${Utils.money(v.amount)}`);
      Modal.close();
      this._renderPanel();
    } catch (e) {
      Toast.error('فشل', e.message);
    }
  },

  cancelVoucher(id) {
    const v = Storage.find('vouchers', id);
    if (!v) return;
    if (!this.canFin()) return Toast.error('صلاحية', 'الإلغاء للمحاسب أو المدير');
    Modal.confirm(`إلغاء السند ${v.no}؟ سيتم إنشاء حركة عكسية موثقة بدل الحذف، وعكس أثره المحاسبي.`, () => {
      Storage.update('vouchers', id, { status: 'cancelled', cancelledAt: Utils.nowDateTime() });
      /* عكس القيد المرتبط */
      const je = Storage.list('journal').find(j => j.refType === 'voucher' && j.refId === id && !j.reversed);
      if (je) {
        try { DB.Journal.reverse(je.id, 'إلغاء السند ' + v.no); } catch (e) { Toast.error('محاسبة', e.message); }
      }
      /* خصم المدفوع من الفاتورة/الشراء المرتبطة */
      if (v.invoiceId) {
        const inv = Storage.find('invoices', v.invoiceId);
        if (inv) Storage.update('invoices', inv.id, { paid: Math.max(0, Utils.toNum(inv.paid) - Utils.toNum(v.amount)) });
      }
      if (v.purchaseId) {
        const p = Storage.find('purchases', v.purchaseId);
        if (p) Storage.update('purchases', p.id, { paid: Math.max(0, Utils.toNum(p.paid) - Utils.toNum(v.amount)) });
      }
      Audit.log('cancel', 'voucher', id, { notes: `إلغاء السند ${v.no} بمبلغ ${Utils.money(v.amount)} - حركة عكسية` });
      Toast.success('تم الإلغاء', 'تم عكس أثر السند');
      this._renderPanel();
    });
  },

  showDailyStatement() {
    const tid = document.getElementById('dailyTreasury').value;
    const from = document.getElementById('dailyFrom').value;
    const to = document.getElementById('dailyTo').value;
    const tr = Storage.find('treasuries', tid);
    if (!tr) return;
    /* رصيد أول الفترة: الافتتاحي + كل السندات قبل from */
    let opening = Utils.toNum(tr.openingBalance);
    Storage.list('vouchers').filter(v => v.status !== 'cancelled' && v.date < from).forEach(v => {
      if (v.type === 'receipt' && v.treasuryId === tid) opening += Utils.toNum(v.amount);
      if (v.type === 'payment' && v.treasuryId === tid) opening -= Utils.toNum(v.amount);
      if (v.type === 'transfer') {
        if (v.treasuryId === tid) opening -= Utils.toNum(v.amount);
        if (v.toTreasuryId === tid) opening += Utils.toNum(v.amount);
      }
    });
    const moves = Storage.list('vouchers')
      .filter(v => v.status !== 'cancelled' && v.date >= from && v.date <= to &&
        (v.treasuryId === tid || v.toTreasuryId === tid))
      .sort((a, b) => (a.date + (a.createdAt || '')).localeCompare(b.date + (b.createdAt || '')));
    let bal = opening;
    const rows = moves.map(v => {
      let dir = '', amount = 0;
      if (v.type === 'receipt' && v.treasuryId === tid) { dir = 'قبض'; amount = Utils.toNum(v.amount); bal += amount; }
      else if (v.type === 'payment' && v.treasuryId === tid) { dir = 'صرف'; amount = Utils.toNum(v.amount); bal -= amount; }
      else if (v.type === 'transfer' && v.treasuryId === tid) { dir = 'تحويل خارج'; amount = Utils.toNum(v.amount); bal -= amount; }
      else if (v.type === 'transfer' && v.toTreasuryId === tid) { dir = 'تحويل داخل'; amount = Utils.toNum(v.amount); bal += amount; }
      let party = '';
      if (v.partyType === 'customer') party = DB.customerName(v.partyId);
      else if (v.partyType === 'supplier') party = DB.supplierName(v.partyId);
      return { v, dir, amount, bal: Math.round(bal * 100) / 100, party };
    });
    this._lastDaily = { tr, from, to, opening, rows, closing: bal };
    document.getElementById('dailyStatementOut').innerHTML = `
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>التاريخ</th><th>السند</th><th>النوع</th><th>الطرف</th><th>مقبوض</th><th>مدفوع</th><th>الرصيد</th></tr></thead>
          <tbody>
            <tr style="background:var(--c-gray-100)"><td colspan="4"><strong>رصيد أول الفترة (${Utils.formatDate(from)})</strong></td><td>—</td><td>—</td><td class="fw-600">${Utils.money(opening)}</td></tr>
            ${rows.length === 0 ? '<tr><td colspan="7">لا توجد حركات في هذه الفترة</td></tr>' : ''}
            ${rows.map(r => `<tr>
              <td>${Utils.formatDate(r.v.date)}</td>
              <td class="fw-600">${Utils.esc(r.v.no)}</td>
              <td>${r.dir}</td>
              <td>${Utils.esc(r.party || r.v.notes || '—')}</td>
              <td style="color:var(--c-green)">${['قبض', 'تحويل داخل'].includes(r.dir) ? Utils.money(r.amount) : '—'}</td>
              <td style="color:var(--c-red)">${['صرف', 'تحويل خارج'].includes(r.dir) ? Utils.money(r.amount) : '—'}</td>
              <td class="fw-600">${Utils.money(r.bal)}</td>
            </tr>`).join('')}
          </tbody>
          <tfoot><tr style="background:var(--c-gray-100);font-weight:700"><td colspan="6">رصيد آخر الفترة (${Utils.formatDate(to)})</td><td>${Utils.money(bal)}</td></tr></tfoot>
        </table>
      </div>
    `;
  },

  /* ============ المشتريات ============ */
  _rPurchases(panel) {
    const purchases = Storage.list('purchases').slice().reverse().slice(0, 100);
    const cur = Storage.obj('settings').currency || 'ج.م';
    const total = purchases.filter(p => p.status === 'approved').reduce((s, p) => s + Utils.toNum(p.total), 0);
    const unpaid = purchases.filter(p => p.status === 'approved').reduce((s, p) => s + (Utils.toNum(p.total) - Utils.toNum(p.paid)), 0);

    panel.innerHTML = `
      <div class="stats-grid mb-4">
        <div class="stat-card is-blue"><div class="stat-icon">🛒</div><div class="stat-label">عدد الفواتير</div><div class="stat-value">${purchases.length}</div></div>
        <div class="stat-card is-gold"><div class="stat-icon">Σ</div><div class="stat-label">إجمالي المشتريات</div><div class="stat-value">${Utils.money(total, 0)}</div><div class="stat-foot">${cur}</div></div>
        <div class="stat-card is-red"><div class="stat-icon">!</div><div class="stat-label">مستحق للموردين من الشراء</div><div class="stat-value">${Utils.money(unpaid, 0)}</div><div class="stat-foot">${cur}</div></div>
      </div>
      <div class="card">
        <div class="card-header">
          <h3>🛒 فواتير المشتريات</h3>
          <div class="actions">
            ${this.canFin() ? `<button class="btn btn-primary" onclick="Finance.openPurchaseForm()">+ فاتورة شراء جديدة</button>` : ''}
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الرقم</th><th>المورد</th><th>التاريخ</th><th>رقم فاتورة المورد</th><th>الأصناف</th><th>الإجمالي</th><th>المدفوع</th><th>المتبقي</th><th>الحالة</th><th></th></tr></thead>
              <tbody>
                ${purchases.length === 0 ? '<tr><td colspan="10"><div class="empty-state"><p>لا توجد فواتير شراء بعد</p></div></td></tr>' : ''}
                ${purchases.map(p => {
                  const rem = Math.round((Utils.toNum(p.total) - Utils.toNum(p.paid)) * 100) / 100;
                  return `<tr>
                    <td class="fw-600">${Utils.esc(p.no)}</td>
                    <td>${Utils.esc(p.supplierName || '—')}</td>
                    <td>${Utils.formatDate(p.date)}</td>
                    <td>${Utils.esc(p.invNo || '—')}</td>
                    <td>${(p.lines || []).length} صنف</td>
                    <td>${Utils.money(p.total)}</td>
                    <td>${Utils.money(p.paid || 0)}</td>
                    <td style="color:${rem > 0 ? 'var(--c-red)' : 'var(--c-green)'}">${Utils.money(rem)}</td>
                    <td><span class="badge ${p.status === 'approved' ? 'badge-green' : 'badge-gray'}">${p.status === 'approved' ? 'معتمدة' : 'مسودة'}</span></td>
                    <td>
                      <div class="row-actions">
                        <button class="btn btn-outline btn-sm" onclick="Finance.viewPurchase('${p.id}')">عرض</button>
                        ${this.canFin() && p.status === 'draft' ? `<button class="btn btn-success btn-sm" onclick="Finance.approvePurchase('${p.id}')">اعتماد</button>` : ''}
                        ${this.canFin() && p.status === 'approved' ? `<button class="btn btn-outline btn-sm" onclick="Print.doc('purchase', '${p.id}')">🖨</button>` : ''}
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

  openPurchaseForm() {
    if (!this.canFin()) return Toast.error('صلاحية', 'المشتريات للمحاسب أو المدير فقط');
    const suppliers = Storage.list('suppliers');
    const mats = Storage.list('materials').filter(m => !m.archived);
    if (!suppliers.length) return Toast.warning('لا يوجد موردون', 'أضف مورداً أولاً من تبويب الموردون');
    if (!mats.length) return Toast.warning('لا توجد أصناف', 'أضف أصناف المواد أولاً');

    const body = `
      <form id="purchaseForm">
        <div class="form-grid mb-3">
          <div class="form-group">
            <label>المورد <span class="req">*</span></label>
            <select name="supplierId" required class="form-control">
              ${suppliers.map(s => `<option value="${s.id}">${Utils.esc(s.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>التاريخ <span class="req">*</span></label>
            <input type="date" name="date" required value="${Utils.today()}" class="form-control">
          </div>
          <div class="form-group">
            <label>رقم فاتورة المورد</label>
            <input type="text" name="invNo" class="form-control">
          </div>
          <div class="form-group">
            <label>طريقة الدفع</label>
            <select name="method" class="form-control">
              <option value="credit">آجل</option>
              <option value="cash">نقدي كامل</option>
              <option value="partial">دفع جزئي</option>
            </select>
          </div>
        </div>
        <h4 class="mb-2">الأصناف</h4>
        <div id="purLines">
          <div class="form-grid pur-line" style="grid-template-columns: 2fr 1fr 1fr 1fr auto">
            <select name="purMat" class="form-control form-control-sm">
              ${mats.map(m => `<option value="${m.id}">[${DB.MAT_CATEGORIES[m.category].label}] ${Utils.esc(m.code)} - ${Utils.esc(m.name)}</option>`).join('')}
            </select>
            <input type="number" step="0.01" name="purQty" class="form-control form-control-sm" placeholder="الكمية">
            <input type="number" step="0.0001" name="purPrice" class="form-control form-control-sm" placeholder="سعر الوحدة">
            <input type="text" name="purAmount" class="form-control form-control-sm" placeholder="القيمة" readonly>
            <button type="button" class="btn btn-ghost btn-sm" onclick="this.closest('div').remove()">✕</button>
          </div>
        </div>
        <button type="button" class="btn btn-outline btn-sm mt-2" onclick="Finance._addPurLine()">+ صنف</button>
        <div class="form-grid mt-3" style="grid-template-columns: repeat(3,1fr)">
          <div class="form-group">
            <label>الخصم</label>
            <input type="number" name="discount" step="0.01" value="0" class="form-control" id="purDiscount" oninput="Finance._calcPurchaseTotal()">
          </div>
          <div class="form-group">
            <label>الضريبة (مبلغ)</label>
            <input type="number" name="vat" step="0.01" value="0" class="form-control" id="purVat" oninput="Finance._calcPurchaseTotal()">
          </div>
          <div class="form-group">
            <label>الإجمالي النهائي</label>
            <input type="text" id="purTotal" class="form-control fw-600" readonly>
          </div>
        </div>
        <div class="form-group" id="purPaidGroup" style="display:none">
          <label>المدفوع الآن</label>
          <input type="number" name="paid" step="0.01" value="0" class="form-control">
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Finance.savePurchase('draft')">حفظ كمسودة</button>
      <button class="btn btn-success" onclick="Finance.savePurchase('approved')">حفظ واعتماد</button>
    `;
    Modal.open('فاتورة شراء جديدة', body, footer, 'lg');

    document.querySelectorAll('#purLines input[name="purQty"], #purLines input[name="purPrice"]').forEach(inp => {
      inp.addEventListener('input', () => Finance._calcPurLine(inp));
    });
    document.querySelector('#purchaseForm select[name="method"]').addEventListener('change', (e) => {
      document.getElementById('purPaidGroup').style.display = e.target.value === 'partial' ? '' : 'none';
    });
    this._calcPurchaseTotal();
  },

  _addPurLine() {
    const mats = Storage.list('materials').filter(m => !m.archived);
    const div = document.createElement('div');
    div.className = 'form-grid pur-line';
    div.style.cssText = 'grid-template-columns: 2fr 1fr 1fr 1fr auto';
    div.innerHTML = `
      <select name="purMat" class="form-control form-control-sm">
        ${mats.map(m => `<option value="${m.id}">[${DB.MAT_CATEGORIES[m.category].label}] ${Utils.esc(m.code)} - ${Utils.esc(m.name)}</option>`).join('')}
      </select>
      <input type="number" step="0.01" name="purQty" class="form-control form-control-sm" placeholder="الكمية">
      <input type="number" step="0.0001" name="purPrice" class="form-control form-control-sm" placeholder="سعر الوحدة">
      <input type="text" name="purAmount" class="form-control form-control-sm" placeholder="القيمة" readonly>
      <button type="button" class="btn btn-ghost btn-sm" onclick="this.closest('div').remove()">✕</button>
    `;
    document.getElementById('purLines').appendChild(div);
    div.querySelectorAll('input[name="purQty"], input[name="purPrice"]').forEach(inp => {
      inp.addEventListener('input', () => Finance._calcPurLine(inp));
    });
  },

  _calcPurLine(inp) {
    const div = inp.closest('div.pur-line');
    const qty = Utils.toNum(div.querySelector('input[name="purQty"]').value);
    const price = Utils.toNum(div.querySelector('input[name="purPrice"]').value);
    div.querySelector('input[name="purAmount"]').value = (qty * price).toFixed(2);
    this._calcPurchaseTotal();
  },

  _calcPurchaseTotal() {
    let sum = 0;
    document.querySelectorAll('#purLines .pur-line').forEach(div => {
      sum += Utils.toNum(div.querySelector('input[name="purAmount"]').value);
    });
    const discount = Utils.toNum(document.getElementById('purDiscount')?.value);
    const vat = Utils.toNum(document.getElementById('purVat')?.value);
    const el = document.getElementById('purTotal');
    if (el) el.value = Utils.money(Math.max(sum - discount + vat, 0));
  },

  _readPurchaseLines() {
    const lines = [];
    document.querySelectorAll('#purLines .pur-line').forEach(div => {
      const matId = div.querySelector('select[name="purMat"]').value;
      const qty = Utils.toNum(div.querySelector('input[name="purQty"]').value);
      const price = Utils.toNum(div.querySelector('input[name="purPrice"]').value);
      if (matId && qty > 0) {
        const mat = Storage.find('materials', matId);
        lines.push({ materialId: matId, materialName: mat ? mat.name : '', qty, unitPrice: price, amount: Math.round(qty * price * 100) / 100 });
      }
    });
    return lines;
  },

  savePurchase(status) {
    const fd = new FormData(document.getElementById('purchaseForm'));
    const lines = this._readPurchaseLines();
    if (!lines.length) return Toast.error('لا توجد أصناف', 'أضف صنفاً واحداً على الأقل بكمية');
    const supplierId = fd.get('supplierId');
    const date = fd.get('date');
    const discount = Utils.toNum(fd.get('discount'));
    const vat = Utils.toNum(fd.get('vat'));
    const total = Math.max(lines.reduce((s, l) => s + l.amount, 0) - discount + vat, 0);
    let paid = 0;
    const method = fd.get('method');
    if (method === 'cash') paid = total;
    else if (method === 'partial') paid = Math.min(Utils.toNum(fd.get('paid')), total);

    const user = Auth.currentUser();
    const pur = {
      id: Utils.uid('po'),
      no: DB.nextNo('purchase'),
      supplierId,
      supplierName: DB.supplierName(supplierId),
      date,
      invNo: fd.get('invNo') || '',
      lines,
      discount, vat,
      total: Math.round(total * 100) / 100,
      paid: 0,
      method,
      status: 'draft',
      createdAt: Utils.nowDateTime(),
      createdBy: user ? user.id : null,
      createdByName: user ? user.name : ''
    };
    Storage.insert('purchases', pur);
    if (status === 'approved') {
      this._approvePurchaseInternal(pur.id, paid, method);
    } else {
      Audit.log('create', 'purchase', pur.id, { newValue: pur.no, notes: `مسودة فاتورة شراء ${pur.no}` });
      Toast.success('تم الحفظ', `مسودة الفاتورة ${pur.no} - اعتمدها لتحديث المخزون`);
    }
    Modal.close();
    this._renderPanel();
  },

  _approvePurchaseInternal(purId, paidNow, method) {
    const pur = Storage.find('purchases', purId);
    if (!pur || pur.status === 'approved') return;
    const user = Auth.currentUser();
    const date = pur.date;

    Storage.update('purchases', purId, { status: 'approved', approvedAt: Utils.nowDateTime(), approvedBy: user?.name });

    /* تحديث المخزون: حركة وارد لكل سطر (مرتبطة بالفاتورة - لا تكرار) */
    pur.lines.forEach(l => {
      const mat = Storage.find('materials', l.materialId);
      if (!mat) return;
      const move = {
        id: Utils.uid('mmv'),
        no: DB.nextNo('matMove'),
        type: 'in',
        materialId: mat.id,
        materialCode: mat.code,
        materialName: mat.name,
        category: mat.category,
        unit: mat.unit,
        qty: l.qty,
        unitPrice: l.unitPrice,
        totalValue: l.amount,
        date,
        refInvoiceNo: pur.invNo || pur.no,
        supplierId: pur.supplierId,
        supplierName: pur.supplierName,
        payMethod: 'from_purchase',
        purchaseId: pur.id,
        notes: 'وارد من فاتورة شراء ' + pur.no,
        createdBy: user ? user.id : null,
        createdByName: user ? user.name : '',
        createdAt: Utils.nowDateTime()
      };
      Storage.insert('materialMoves', move);
    });

    /* سند صرف للمدفوع النقدي (لا يتكرر) */
    if (paidNow > 0 && method !== 'credit') {
      const treasuries = Storage.list('treasuries').filter(t => t.active);
      if (treasuries.length) {
        try {
          DB.Treasury.addVoucher({
            type: 'payment', treasuryId: treasuries[0].id, date,
            amount: paidNow, partyType: 'supplier', partyId: pur.supplierId,
            purchaseId: pur.id, method: 'cash',
            notes: 'سداد جزئي/كامل لفاتورة الشراء ' + pur.no
          });
          Storage.update('purchases', purId, { paid: paidNow });
        } catch (e) {
          Toast.error('سند الصرف', e.message);
        }
      }
    }

    /* ترحيل القيد */
    DB.postPurchaseJournal(Storage.find('purchases', purId));

    Audit.log('approve', 'purchase', purId, {
      newValue: pur.no,
      notes: `اعتماد فاتورة شراء ${pur.no} بقيمة ${Utils.money(pur.total)} - تحديث المخزون ورصيد المورد`
    });
    Toast.success('تم الاعتماد', `الفاتورة ${pur.no}: تحديث ${pur.lines.length} صنف بالمخزون ورصيد المورد`);
    Notifications.checkMaterialStock();
  },

  approvePurchase(id) {
    const pur = Storage.find('purchases', id);
    if (!pur || pur.status !== 'draft') return;
    const method = pur.method;
    let paidNow = 0;
    if (method === 'cash') paidNow = Utils.toNum(pur.total);
    this._approvePurchaseInternal(id, paidNow, method);
    this._renderPanel();
  },

  viewPurchase(id) {
    const p = Storage.find('purchases', id);
    if (!p) return;
    const cur = Storage.obj('settings').currency || 'ج.م';
    const body = `
      <div class="grid-2 mb-3">
        <table class="data-table">
          <tr><th>رقم الفاتورة</th><td class="fw-600">${Utils.esc(p.no)}</td></tr>
          <tr><th>المورد</th><td>${Utils.esc(p.supplierName || '—')}</td></tr>
          <tr><th>التاريخ</th><td>${Utils.formatDateAr(p.date)}</td></tr>
          <tr><th>فاتورة المورد</th><td>${Utils.esc(p.invNo || '—')}</td></tr>
          <tr><th>الحالة</th><td><span class="badge ${p.status === 'approved' ? 'badge-green' : 'badge-gray'}">${p.status === 'approved' ? 'معتمدة' : 'مسودة'}</span></td></tr>
        </table>
        <table class="data-table">
          <tr><th>الإجمالي</th><td class="fw-600">${Utils.money(p.total)} ${cur}</td></tr>
          <tr><th>الخصم</th><td>${Utils.money(p.discount || 0)}</td></tr>
          <tr><th>الضريبة</th><td>${Utils.money(p.vat || 0)}</td></tr>
          <tr><th>المدفوع</th><td>${Utils.money(p.paid || 0)}</td></tr>
          <tr><th>المتبقي</th><td style="color:${Utils.toNum(p.total) - Utils.toNum(p.paid) > 0 ? 'var(--c-red)' : 'var(--c-green)'}">${Utils.money(Utils.toNum(p.total) - Utils.toNum(p.paid))}</td></tr>
        </table>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>الصنف</th><th>الكمية</th><th>سعر الوحدة</th><th>القيمة</th></tr></thead>
          <tbody>
            ${(p.lines || []).map(l => `<tr><td>${Utils.esc(l.materialName)}</td><td>${Utils.formatNum(l.qty)}</td><td>${Utils.money(l.unitPrice, 4)}</td><td>${Utils.money(l.amount)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إغلاق</button>
      ${this.canFin() && p.status === 'draft' ? `<button class="btn btn-success" onclick="Modal.close(); Finance.approvePurchase('${id}')">اعتماد الفاتورة</button>` : ''}
      ${p.status === 'approved' ? `<button class="btn btn-outline" onclick="Print.doc('purchase', '${id}')">🖨 طباعة</button>` : ''}
    `;
    Modal.open('فاتورة الشراء ' + p.no, body, footer, 'lg');
  },

  /* ============ الموردون ============ */
  _rSuppliers(panel) {
    const suppliers = Storage.list('suppliers');
    const cur = Storage.obj('settings').currency || 'ج.م';
    const totalDue = suppliers.reduce((s, sup) => s + DB.supplierBalance(sup.id), 0);

    panel.innerHTML = `
      <div class="stats-grid mb-4">
        <div class="stat-card is-blue"><div class="stat-icon">▣</div><div class="stat-label">عدد الموردين</div><div class="stat-value">${suppliers.length}</div></div>
        <div class="stat-card is-red"><div class="stat-icon">Σ</div><div class="stat-label">إجمالي المستحقات للموردين</div><div class="stat-value">${Utils.money(totalDue, 0)}</div><div class="stat-foot">${cur}</div></div>
      </div>
      <div class="card">
        <div class="card-header">
          <h3>▣ الموردون</h3>
          ${this.canFin() ? `<button class="btn btn-primary" onclick="Finance.openSupplierForm()">+ مورد جديد</button>` : ''}
        </div>
        <div class="card-body" style="padding:0">
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الكود</th><th>الاسم</th><th>الهاتف</th><th>الرقم الضريبي</th><th>إجمالي المشتريات</th><th>المدفوع</th><th>الرصيد المستحق</th><th></th></tr></thead>
              <tbody>
                ${suppliers.length === 0 ? '<tr><td colspan="8"><div class="empty-state"><p>لا يوجد موردون. اضغط "+ مورد جديد"</p></div></td></tr>' : ''}
                ${suppliers.map(s => {
                  const purchases = Storage.list('purchases').filter(p => p.supplierId === s.id && p.status === 'approved');
                  const totalPur = purchases.reduce((sum, p) => sum + Utils.toNum(p.total), 0);
                  const paid = purchases.reduce((sum, p) => sum + Utils.toNum(p.paid), 0);
                  const bal = DB.supplierBalance(s.id);
                  return `<tr>
                    <td class="fw-600">${Utils.esc(s.code)}</td>
                    <td>${Utils.esc(s.name)}</td>
                    <td>${Utils.esc(s.phone || '—')}</td>
                    <td>${Utils.esc(s.taxId || '—')}</td>
                    <td>${Utils.money(totalPur, 0)}</td>
                    <td>${Utils.money(paid, 0)}</td>
                    <td class="fw-600" style="color:${bal > 0 ? 'var(--c-red)' : 'var(--c-green)'}">${Utils.money(bal)}</td>
                    <td>
                      <div class="row-actions">
                        <button class="btn btn-outline btn-sm" onclick="Finance.viewSupplierStatement('${s.id}')">كشف حساب</button>
                        ${this.canFin() ? `<button class="btn btn-outline btn-sm" onclick="Finance.openSupplierForm('${s.id}')">✎</button>` : ''}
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

  openSupplierForm(editId = null) {
    const edit = editId ? Storage.find('suppliers', editId) : null;
    const body = `
      <form id="supplierForm">
        <div class="form-grid">
          <div class="form-group">
            <label>كود المورد <span class="req">*</span></label>
            <input type="text" name="code" required value="${edit ? Utils.esc(edit.code) : 'SP' + (Storage.list('suppliers').length + 1)}" class="form-control">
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
          ${!edit ? `
          <div class="form-group">
            <label>رصيد أول المدة (دائن +)</label>
            <input type="number" name="openingBalance" step="0.01" value="0" class="form-control">
          </div>` : ''}
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Finance.saveSupplier(${edit ? `'${edit.id}'` : 'null'})">حفظ</button>
    `;
    Modal.open(edit ? 'تعديل مورد' : 'مورد جديد', body, footer, 'md');
  },

  saveSupplier(editId) {
    const fd = new FormData(document.getElementById('supplierForm'));
    const data = {
      code: (fd.get('code') || '').trim(),
      name: (fd.get('name') || '').trim(),
      phone: fd.get('phone') || '',
      address: fd.get('address') || '',
      taxId: fd.get('taxId') || ''
    };
    if (!data.code || !data.name) return Toast.error('بيانات ناقصة', 'الكود والاسم مطلوبان');
    const dup = Storage.list('suppliers').find(s => s.code === data.code && s.id !== editId);
    if (dup) return Toast.error('كود مكرر', 'الكود مستخدم بالفعل');
    if (editId) {
      Storage.update('suppliers', editId, data);
      Audit.log('update', 'supplier', editId, { newValue: data.name, notes: `تعديل مورد ${data.name}` });
      Toast.success('تم', 'تم التعديل');
    } else {
      data.id = Utils.uid('sp');
      data.openingBalance = Utils.toNum(fd.get('openingBalance'));
      data.createdAt = Utils.nowDateTime();
      Storage.insert('suppliers', data);
      Audit.log('create', 'supplier', data.id, { newValue: data.name, notes: `إضافة مورد ${data.name}` });
      Toast.success('تم', `تمت إضافة المورد ${data.name}`);
    }
    Modal.close();
    this._renderPanel();
  },

  viewSupplierStatement(supId) {
    const sup = Storage.find('suppliers', supId);
    if (!sup) return;
    let bal = Utils.toNum(sup.openingBalance);
    const rows = [];
    if (bal !== 0) rows.push({ date: sup.createdAt, doc: 'رصيد أول المدة', debit: 0, credit: bal, balance: bal });
    const items = [];
    Storage.list('purchases').forEach(p => {
      if (p.supplierId === supId && p.status === 'approved') {
        items.push({ date: p.date, doc: 'فاتورة شراء ' + p.no, debit: 0, credit: Utils.toNum(p.total) });
        if (Utils.toNum(p.paid) > 0) items.push({ date: p.date, doc: 'مدفوع مع ' + p.no, debit: Utils.toNum(p.paid), credit: 0 });
      }
    });
    Storage.list('vouchers').forEach(v => {
      if (v.partyType === 'supplier' && v.partyId === supId && v.status !== 'cancelled') {
        items.push({ date: v.date, doc: 'سند صرف ' + v.no, debit: Utils.toNum(v.amount), credit: 0 });
      }
    });
    items.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    items.forEach(it => {
      bal = Math.round((bal + it.credit - it.debit) * 100) / 100;
      rows.push({ ...it, balance: bal });
    });
    const cur = Storage.obj('settings').currency || 'ج.م';
    const body = `
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>التاريخ</th><th>المستند</th><th>مدين (سداد)</th><th>دائن (مشتريات)</th><th>الرصيد</th></tr></thead>
          <tbody>
            ${rows.map(r => `<tr>
              <td>${Utils.formatDate(r.date)}</td>
              <td class="fw-600">${Utils.esc(r.doc)}</td>
              <td>${r.debit ? Utils.money(r.debit) : '—'}</td>
              <td>${r.credit ? Utils.money(r.credit) : '—'}</td>
              <td class="fw-600">${Utils.money(r.balance)}</td>
            </tr>`).join('') || '<tr><td colspan="5">لا توجد حركات</td></tr>'}
          </tbody>
          <tfoot><tr style="background:var(--c-gray-100);font-weight:700"><td colspan="4">المستحق للمورد</td><td>${Utils.money(DB.supplierBalance(supId))} ${cur}</td></tr></tfoot>
        </table>
      </div>
    `;
    Modal.open('كشف حساب المورد ' + sup.name, body, '<button class="btn btn-ghost" onclick="Modal.close()">إغلاق</button>', 'lg');
  },

  /* ============ المصروفات ============ */
  EXPENSE_ACCOUNTS: {
    'كهرباء': '5202', 'مياه': '5202', 'عمالة': '5201', 'أجور': '5201',
    'صيانة': '5203', 'قطع غيار': '5203', 'وقود': '5204', 'نقل': '5205', 'أخرى': '5301'
  },

  _rExpenses(panel) {
    const expenses = Storage.list('expenses').slice().reverse().slice(0, 100);
    const cur = Storage.obj('settings').currency || 'ج.م';
    const total = expenses.filter(e => e.status !== 'cancelled').reduce((s, e) => s + Utils.toNum(e.amount), 0);

    panel.innerHTML = `
      <div class="stats-grid mb-4">
        <div class="stat-card is-blue"><div class="stat-icon">💰</div><div class="stat-label">عدد المصروفات</div><div class="stat-value">${expenses.length}</div></div>
        <div class="stat-card is-red"><div class="stat-icon">Σ</div><div class="stat-label">إجمالي المصروفات</div><div class="stat-value">${Utils.money(total, 0)}</div><div class="stat-foot">${cur}</div></div>
      </div>
      <div class="card">
        <div class="card-header">
          <h3>💰 المصروفات</h3>
          <div class="actions">
            ${this.canFin() ? `<button class="btn btn-primary" onclick="Finance.openExpenseForm()">+ مصروف جديد</button>` : ''}
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الرقم</th><th>التاريخ</th><th>النوع</th><th>مركز التكلفة</th><th>المبلغ</th><th>طريقة الدفع</th><th>المستفيد</th><th>المستند</th><th>الوصف</th><th></th></tr></thead>
              <tbody>
                ${expenses.length === 0 ? '<tr><td colspan="10"><div class="empty-state"><p>لا توجد مصروفات بعد</p></div></td></tr>' : ''}
                ${expenses.map(e => `<tr>
                  <td class="fw-600">${Utils.esc(e.no)}</td>
                  <td>${Utils.formatDate(e.date)}</td>
                  <td>${Utils.esc(e.type)}</td>
                  <td>${Utils.esc(e.costCenter || '—')}</td>
                  <td class="fw-600">${Utils.money(e.amount)} ${cur}</td>
                  <td>${e.method === 'cash' ? 'نقدي' : e.method === 'bank' ? 'بنكي' : 'شيك'}</td>
                  <td>${Utils.esc(e.payee || '—')}</td>
                  <td>${Utils.esc(e.docNo || '—')}</td>
                  <td style="font-size:11px">${Utils.esc(e.desc || '—')}</td>
                  <td>
                    <div class="row-actions">
                      <button class="btn btn-outline btn-sm" onclick="Print.doc('expense', '${e.id}')">🖨</button>
                      ${this.canFin() && e.status !== 'cancelled' ? `<button class="btn btn-ghost btn-sm" onclick="Finance.cancelExpense('${e.id}')">✕</button>` : ''}
                    </div>
                  </td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  openExpenseForm() {
    if (!this.canFin()) return Toast.error('صلاحية', 'المصروفات للمحاسب أو المدير فقط');
    const treasuries = Storage.list('treasuries').filter(t => t.active);
    if (!treasuries.length) return Toast.warning('لا توجد خزائن', 'أضف خزينة أولاً');
    const body = `
      <form id="expenseForm">
        <div class="form-grid">
          <div class="form-group">
            <label>التاريخ <span class="req">*</span></label>
            <input type="date" name="date" required value="${Utils.today()}" class="form-control">
          </div>
          <div class="form-group">
            <label>نوع المصروف <span class="req">*</span></label>
            <select name="type" required class="form-control">
              ${Object.keys(this.EXPENSE_ACCOUNTS).map(t => `<option>${t}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>مركز التكلفة</label>
            <select name="costCenter" class="form-control">
              <option value="صناعي">صناعي</option>
              <option value="إداري">إداري</option>
              <option value="مبيعات">مبيعات</option>
              <option value="نقل">نقل</option>
            </select>
          </div>
          <div class="form-group">
            <label>المبلغ <span class="req">*</span></label>
            <input type="number" name="amount" step="0.01" min="0.01" required class="form-control">
          </div>
          <div class="form-group">
            <label>طريقة الدفع</label>
            <select name="method" class="form-control">
              <option value="cash">نقدي</option>
              <option value="bank">بنكي</option>
              <option value="cheque">شيك</option>
            </select>
          </div>
          <div class="form-group">
            <label>الخزينة <span class="req">*</span></label>
            <select name="treasuryId" required class="form-control">
              ${treasuries.map(t => `<option value="${t.id}">${Utils.esc(t.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>المستفيد</label>
            <input type="text" name="payee" class="form-control">
          </div>
          <div class="form-group">
            <label>رقم المستند</label>
            <input type="text" name="docNo" class="form-control" placeholder="رقم الفاتورة/الإيصال">
          </div>
        </div>
        <div class="form-group mt-2">
          <label>الوصف</label>
          <textarea name="desc" rows="2" class="form-control"></textarea>
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Finance.saveExpense()">حفظ وترحيل</button>
    `;
    Modal.open('مصروف جديد', body, footer, 'md');
  },

  saveExpense() {
    if (!this.canFin()) return;
    const fd = new FormData(document.getElementById('expenseForm'));
    const user = Auth.currentUser();
    const date = fd.get('date');
    const amount = Utils.toNum(fd.get('amount'));
    const type = fd.get('type');
    if (amount <= 0) return Toast.error('مبلغ غير صحيح', 'أدخل مبلغاً أكبر من صفر');

    const exp = {
      id: Utils.uid('ex'),
      no: DB.nextNo('expense'),
      date, type,
      costCenter: fd.get('costCenter'),
      amount,
      method: fd.get('method'),
      treasuryId: fd.get('treasuryId'),
      payee: fd.get('payee') || '',
      docNo: fd.get('docNo') || '',
      desc: fd.get('desc') || '',
      status: 'approved',
      createdBy: user ? user.id : null,
      createdByName: user ? user.name : '',
      createdAt: Utils.nowDateTime()
    };

    /* سند الصرف من الخزينة */
    try {
      const v = DB.Treasury.addVoucher({
        type: 'payment', treasuryId: exp.treasuryId, date,
        amount, partyType: 'other',
        notes: `مصروف ${exp.no}: ${type} - ${exp.payee || ''}`
      });
      exp.voucherId = v.id;
    } catch (e) {
      return Toast.error('فشل سند الصرف', e.message);
    }

    /* قيد المصروف */
    try {
      const acc = this.EXPENSE_ACCOUNTS[type] || '5301';
      DB.Journal.add({
        date, refType: 'expense', refId: exp.id,
        desc: `مصروف ${exp.no}: ${type}${exp.payee ? ' - ' + exp.payee : ''}`,
        lines: [
          { account: acc, debit: amount, note: type },
          { account: '5206', credit: amount, note: 'تحميل على المصروفات الصناعية' }
        ]
      });
    } catch (e) {
      Toast.error('محاسبة', e.message);
    }

    Storage.insert('expenses', exp);
    Audit.log('create', 'expense', exp.id, {
      newValue: exp.no,
      notes: `مصروف ${exp.no}: ${type} بمبلغ ${Utils.money(amount)} - ${exp.costCenter}`
    });
    Toast.success('تم الحفظ', `المصروف ${exp.no} بمبلغ ${Utils.money(amount)} وتم ترحيله`);
    Modal.close();
    this._renderPanel();
  },

  cancelExpense(id) {
    const e = Storage.find('expenses', id);
    if (!e) return;
    Modal.confirm(`إلغاء المصروف ${e.no}؟ سيتم عمل حركة عكسية موثقة.`, () => {
      Storage.update('expenses', id, { status: 'cancelled', cancelledAt: Utils.nowDateTime() });
      const je = Storage.list('journal').find(j => j.refType === 'expense' && j.refId === id && !j.reversed);
      if (je) { try { DB.Journal.reverse(je.id, 'إلغاء المصروف ' + e.no); } catch (err) { Toast.error('محاسبة', err.message); } }
      if (e.voucherId) this.cancelVoucher(e.voucherId);
      Audit.log('cancel', 'expense', id, { notes: `إلغاء المصروف ${e.no}` });
      Toast.success('تم الإلغاء', 'تم عكس أثر المصروف');
      this._renderPanel();
    });
  },

  /* ============ شجرة الحسابات ============ */
  _rAccounts(panel) {
    const accounts = Storage.list('accounts').sort((a, b) => a.code.localeCompare(b.code));
    const types = { asset: 'أصول', liability: 'التزامات', equity: 'حقوق ملكية', revenue: 'إيرادات', expense: 'مصروفات' };
    panel.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>🌳 شجرة الحسابات (دليل الحسابات)</h3>
          ${this.canFin() ? `<button class="btn btn-primary" onclick="Finance.openAccountForm()">+ حساب جديد</button>` : ''}
        </div>
        <div class="card-body" style="padding:0">
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الكود</th><th>الحساب</th><th>النوع</th><th>الرصيد الحالي</th><th></th></tr></thead>
              <tbody>
                ${accounts.map(a => {
                  const bal = DB.Journal.accountBalance(a.code);
                  const parent = a.parent ? accounts.find(x => x.id === a.parent) : null;
                  return `<tr style="${parent ? 'background:var(--c-gray-50)' : 'font-weight:700'}">
                    <td class="fw-600">${a.code}</td>
                    <td>${parent ? '└ ' : ''}${Utils.esc(a.name)}</td>
                    <td><span class="badge badge-blue">${types[a.type] || a.type}</span></td>
                    <td class="fw-600">${Utils.money(a.isGroup ? 0 : bal.balance)}</td>
                    <td>${this.canFin() && !a.system ? `<button class="btn btn-outline btn-sm" onclick="Finance.openAccountForm('${a.id}')">✎</button>` : ''}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  openAccountForm(editId = null) {
    const edit = editId ? Storage.find('accounts', editId) : null;
    const body = `
      <form id="accountForm">
        <div class="form-grid">
          <div class="form-group">
            <label>كود الحساب <span class="req">*</span></label>
            <input type="text" name="code" required value="${edit ? Utils.esc(edit.code) : ''}" class="form-control" placeholder="مثال: 5302">
          </div>
          <div class="form-group">
            <label>اسم الحساب <span class="req">*</span></label>
            <input type="text" name="name" required value="${edit ? Utils.esc(edit.name) : ''}" class="form-control">
          </div>
          <div class="form-group">
            <label>النوع <span class="req">*</span></label>
            <select name="type" required class="form-control">
              ${[['asset', 'أصول'], ['liability', 'التزامات'], ['equity', 'حقوق ملكية'], ['revenue', 'إيرادات'], ['expense', 'مصروفات']].map(([k, v]) => `<option value="${k}" ${edit && edit.type === k ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>الحساب الأب</label>
            <select name="parent" class="form-control">
              <option value="">— حساب رئيسي —</option>
              ${Storage.list('accounts').filter(a => a.isGroup).map(a => `<option value="${a.id}" ${edit && edit.parent === a.id ? 'selected' : ''}>${a.code} - ${Utils.esc(a.name)}</option>`).join('')}
            </select>
          </div>
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Finance.saveAccount(${edit ? `'${edit.id}'` : 'null'})">حفظ</button>
    `;
    Modal.open(edit ? 'تعديل حساب' : 'حساب جديد', body, footer, 'sm');
  },

  saveAccount(editId) {
    const fd = new FormData(document.getElementById('accountForm'));
    const code = (fd.get('code') || '').trim();
    const name = (fd.get('name') || '').trim();
    if (!code || !name) return Toast.error('بيانات ناقصة', 'الكود والاسم مطلوبان');
    const dup = Storage.list('accounts').find(a => a.code === code && a.id !== editId);
    if (dup) return Toast.error('كود مكرر', 'كود الحساب مستخدم بالفعل');
    const data = { code, name, type: fd.get('type'), parent: fd.get('parent') || null };
    if (editId) {
      Storage.update('accounts', editId, data);
      Audit.log('update', 'setting', editId, { notes: `تعديل حساب ${name}` });
    } else {
      data.id = 'ac_' + code;
      data.isGroup = false;
      data.createdAt = Utils.nowDateTime();
      Storage.insert('accounts', data);
      Audit.log('create', 'setting', data.id, { notes: `إضافة حساب ${code} - ${name}` });
      Toast.success('تم', `تمت إضافة الحساب ${name}`);
    }
    Modal.close();
    this._renderPanel();
  },

  /* ============ القيود اليومية ============ */
  _rJournal(panel) {
    const entries = Storage.list('journal').slice().reverse().slice(0, 100);
    const cur = Storage.obj('settings').currency || 'ج.م';
    panel.innerHTML = `
      <div class="card mb-4">
        <div class="card-header">
          <h3>📓 القيود اليومية (دفتر اليومية)</h3>
          <div class="actions">
            ${this.canFin() ? `<button class="btn btn-primary" onclick="Finance.openJournalForm()">+ قيد يدوي</button>` : ''}
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <div class="filter-bar" style="padding:14px 20px 0">
            <input type="text" id="jeSearch" placeholder="بحث برقم القيد أو البيان..." class="form-control form-control-sm">
          </div>
          <div class="table-wrap mt-3">
            <table class="data-table">
              <thead><tr><th>الرقم</th><th>التاريخ</th><th>البيان</th><th>المرجع</th><th>مدين</th><th>دائن</th><th>الحالة</th><th></th></tr></thead>
              <tbody id="jeTbody">
                ${entries.length === 0 ? '<tr><td colspan="8"><div class="empty-state"><p>لا توجد قيود بعد - كل حركة مالية معتمدة تنشئ قيداً تلقائياً</p></div></td></tr>' : ''}
                ${entries.map(j => {
                  const dr = j.lines.reduce((s, l) => s + l.debit, 0);
                  return `<tr data-jsearch="${Utils.esc((j.no + ' ' + (j.desc || '')).toLowerCase())}">
                    <td class="fw-600">${Utils.esc(j.no)}</td>
                    <td>${Utils.formatDate(j.date)}</td>
                    <td style="font-size:12px">${Utils.esc(j.desc || '—')}</td>
                    <td><span class="badge ${j.auto ? 'badge-blue' : 'badge-gray'}">${j.auto ? 'تلقائي' : 'يدوي'}</span></td>
                    <td>${Utils.money(dr)}</td>
                    <td>${Utils.money(dr)}</td>
                    <td>${j.reversed ? '<span class="badge badge-red">معكوس</span>' : '<span class="badge badge-green">مرحّل</span>'}</td>
                    <td>
                      <div class="row-actions">
                        <button class="btn btn-outline btn-sm" onclick="Finance.viewJournal('${j.id}')">عرض</button>
                        ${this.canFin() && !j.reversed ? `<button class="btn btn-ghost btn-sm" onclick="Finance.reverseJournal('${j.id}')" title="عكس القيد">↩</button>` : ''}
                      </div>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="alert alert-info" style="margin:0 0 16px">
        كل حركة مالية معتمدة (فاتورة شراء/بيع، سند، مصروف، استهلاك تشغيلة) تنشئ قيداً متوازناً مرتبطاً بمصدرها.
        لا تُحذف القيود المعتمدة أبداً — الإلغاء أو التصحيح يتم بحركة عكسية موثقة. لا يتكرر ترحيل نفس العملية.
      </div>
    `;
    document.getElementById('jeSearch').addEventListener('input', Utils.debounce(() => {
      const q = document.getElementById('jeSearch').value.toLowerCase().trim();
      document.querySelectorAll('#jeTbody tr[data-jsearch]').forEach(tr => {
        tr.style.display = !q || tr.dataset.jsearch.includes(q) ? '' : 'none';
      });
    }, 250));
  },

  openJournalForm() {
    if (!this.canFin()) return;
    const accounts = Storage.list('accounts').filter(a => !a.isGroup);
    const body = `
      <form id="journalForm">
        <div class="form-grid mb-3">
          <div class="form-group">
            <label>التاريخ <span class="req">*</span></label>
            <input type="date" name="date" required value="${Utils.today()}" class="form-control">
          </div>
          <div class="form-group">
            <label>البيان <span class="req">*</span></label>
            <input type="text" name="desc" required class="form-control" placeholder="وصف القيد">
          </div>
        </div>
        <h4 class="mb-2">سطور القيد</h4>
        <div id="jeLines">
          ${[0, 1].map(i => `
          <div class="form-grid je-line" style="grid-template-columns: 2fr 1fr 1fr auto">
            <select name="jeAcc" class="form-control form-control-sm">
              ${accounts.map(a => `<option value="${a.code}">${a.code} - ${Utils.esc(a.name)}</option>`).join('')}
            </select>
            <input type="number" step="0.01" name="jeDebit" class="form-control form-control-sm" placeholder="مدين" ${i === 0 ? 'value="0"' : ''}>
            <input type="number" step="0.01" name="jeCredit" class="form-control form-control-sm" placeholder="دائن" ${i === 1 ? 'value="0"' : ''}>
            <button type="button" class="btn btn-ghost btn-sm" onclick="this.closest('div').remove()">✕</button>
          </div>`).join('')}
        </div>
        <button type="button" class="btn btn-outline btn-sm mt-2" onclick="Finance._addJeLine()">+ سطر</button>
        <div class="alert alert-info mt-2" id="jeBalanceHint">أدخل سطرين على الأقل - يجب أن يتساوى المدين مع الدائن</div>
      </form>
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إلغاء</button>
      <button class="btn btn-primary" onclick="Finance.saveJournal()">ترحيل القيد</button>
    `;
    Modal.open('قيد يومية يدوي', body, footer, 'lg');
  },

  _addJeLine() {
    const accounts = Storage.list('accounts').filter(a => !a.isGroup);
    const div = document.createElement('div');
    div.className = 'form-grid je-line';
    div.style.cssText = 'grid-template-columns: 2fr 1fr 1fr auto';
    div.innerHTML = `
      <select name="jeAcc" class="form-control form-control-sm">
        ${accounts.map(a => `<option value="${a.code}">${a.code} - ${Utils.esc(a.name)}</option>`).join('')}
      </select>
      <input type="number" step="0.01" name="jeDebit" class="form-control form-control-sm" placeholder="مدين">
      <input type="number" step="0.01" name="jeCredit" class="form-control form-control-sm" placeholder="دائن">
      <button type="button" class="btn btn-ghost btn-sm" onclick="this.closest('div').remove()">✕</button>
    `;
    document.getElementById('jeLines').appendChild(div);
  },

  saveJournal() {
    const fd = new FormData(document.getElementById('journalForm'));
    const lines = [];
    document.querySelectorAll('#jeLines .je-line').forEach(div => {
      const acc = div.querySelector('select[name="jeAcc"]').value;
      const debit = Utils.toNum(div.querySelector('input[name="jeDebit"]').value);
      const credit = Utils.toNum(div.querySelector('input[name="jeCredit"]').value);
      if (acc && (debit || credit)) lines.push({ account: acc, debit, credit });
    });
    if (lines.length < 2) return Toast.error('قيد ناقص', 'القيد المزدوج يحتاج سطرين على الأقل');
    try {
      const je = DB.Journal.add({
        date: fd.get('date'),
        refType: 'manual', refId: null,
        desc: fd.get('desc'),
        lines, auto: false
      });
      Toast.success('تم الترحيل', `القيد ${je.no} متوازن ومرحّل`);
      Modal.close();
      this._renderPanel();
    } catch (e) {
      Toast.error('قيد غير صالح', e.message);
    }
  },

  viewJournal(id) {
    const j = Storage.find('journal', id);
    if (!j) return;
    const accName = code => {
      const a = Storage.list('accounts').find(x => x.code === code);
      return a ? `${a.code} - ${a.name}` : code;
    };
    const body = `
      <div class="mb-3">
        <strong>القيد:</strong> ${Utils.esc(j.no)} • <strong>التاريخ:</strong> ${Utils.formatDateAr(j.date)}<br>
        <strong>البيان:</strong> ${Utils.esc(j.desc || '—')} • <strong>المرجع:</strong> ${j.auto ? Utils.esc(j.refType || '') : 'يدوي'} • بواسطة: ${Utils.esc(j.createdByName || '')}
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th><th>ملاحظة</th></tr></thead>
          <tbody>
            ${j.lines.map(l => `<tr>
              <td class="fw-600">${Utils.esc(accName(l.account))}</td>
              <td>${l.debit ? Utils.money(l.debit) : '—'}</td>
              <td>${l.credit ? Utils.money(l.credit) : '—'}</td>
              <td style="font-size:11px">${Utils.esc(l.note || '')}</td>
            </tr>`).join('')}
          </tbody>
          <tfoot><tr style="background:var(--c-gray-100);font-weight:700">
            <td>الإجمالي</td>
            <td>${Utils.money(j.lines.reduce((s, l) => s + l.debit, 0))}</td>
            <td>${Utils.money(j.lines.reduce((s, l) => s + l.credit, 0))}</td>
            <td></td>
          </tr></tfoot>
        </table>
      </div>
      ${j.reversalOf ? '<div class="alert alert-warning mt-3">هذا قيد عكسي لقيد آخر</div>' : ''}
      ${j.reversed ? '<div class="alert alert-danger mt-3">هذا القيد معكوس بحركة عكسية</div>' : ''}
    `;
    const footer = `
      <button class="btn btn-ghost" onclick="Modal.close()">إغلاق</button>
      ${this.canFin() && !j.reversed ? `<button class="btn btn-danger" onclick="Finance.reverseJournal('${id}')">↩ عكس القيد</button>` : ''}
    `;
    Modal.open('القيد ' + j.no, body, footer, 'lg');
  },

  reverseJournal(id) {
    const j = Storage.find('journal', id);
    if (!j) return;
    const reason = prompt('سبب عكس القيد ' + j.no + ':');
    if (!reason) return;
    try {
      DB.Journal.reverse(id, reason);
      Toast.success('تم العكس', 'تم إنشاء قيد عكسي موثق');
      this._renderPanel();
    } catch (e) {
      Toast.error('فشل', e.message);
    }
  },

  /* ============ دفتر الأستاذ ============ */
  _rLedger(panel) {
    const accounts = Storage.list('accounts').filter(a => !a.isGroup);
    panel.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>📚 دفتر الأستاذ</h3></div>
        <div class="card-body">
          <div class="form-grid mb-3">
            <div class="form-group">
              <label>الحساب <span class="req">*</span></label>
              <select id="ledgerAcc" class="form-control">
                ${accounts.map(a => `<option value="${a.code}">${a.code} - ${Utils.esc(a.name)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group" style="display:flex;align-items:flex-end">
              <button class="btn btn-primary" onclick="Finance.showLedger()">عرض الحركات</button>
            </div>
          </div>
          <div id="ledgerOut"><div class="empty-state"><p>اختر حساباً لعرض حركاته</p></div></div>
        </div>
      </div>
    `;
  },

  showLedger() {
    const code = document.getElementById('ledgerAcc').value;
    const acc = Storage.list('accounts').find(a => a.code === code);
    const entries = Storage.list('journal').filter(j => !j.reversed && j.lines.some(l => l.account === code))
      .sort((a, b) => (a.date + a.createdAt).localeCompare(b.date + b.createdAt));
    let bal = 0;
    const rows = entries.map(j => {
      const line = j.lines.find(l => l.account === code);
      bal += (line.debit || 0) - (line.credit || 0);
      return { j, line, bal: Math.round(bal * 100) / 100 };
    });
    document.getElementById('ledgerOut').innerHTML = `
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>التاريخ</th><th>القيد</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead>
          <tbody>
            ${rows.length === 0 ? '<tr><td colspan="6">لا توجد حركات على هذا الحساب</td></tr>' : ''}
            ${rows.map(r => `<tr>
              <td>${Utils.formatDate(r.j.date)}</td>
              <td class="fw-600">${Utils.esc(r.j.no)}</td>
              <td style="font-size:12px">${Utils.esc(r.j.desc || '')}</td>
              <td>${r.line.debit ? Utils.money(r.line.debit) : '—'}</td>
              <td>${r.line.credit ? Utils.money(r.line.credit) : '—'}</td>
              <td class="fw-600">${Utils.money(r.bal)}</td>
            </tr>`).join('')}
          </tbody>
          <tfoot><tr style="background:var(--c-gray-100);font-weight:700"><td colspan="5">الرصيد النهائي (${acc ? Utils.esc(acc.name) : code})</td><td>${Utils.money(bal)}</td></tr></tfoot>
        </table>
      </div>
    `;
  },

  /* ============ ميزان المراجعة ============ */
  _rTrial(panel) {
    const accounts = Storage.list('accounts').filter(a => !a.isGroup);
    let totalDr = 0, totalCr = 0;
    const rows = accounts.map(a => {
      const bal = DB.Journal.accountBalance(a.code);
      totalDr += bal.debit;
      totalCr += bal.credit;
      return { a, bal };
    });
    panel.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>⚖ ميزان المراجعة</h3>
          <div class="actions">
            <button class="btn btn-outline btn-sm" onclick="Reports.exportTableExcel('ميزان المراجعة', ['الكود','الحساب','إجمالي مدين','إجمالي دائن','الرصيد'], Finance._trialRows())">💾 تصدير Excel</button>
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الكود</th><th>الحساب</th><th>إجمالي مدين</th><th>إجمالي دائن</th><th>الرصيد (مدين/دائن)</th></tr></thead>
              <tbody>
                ${rows.map(({ a, bal }) => `<tr>
                  <td class="fw-600">${a.code}</td>
                  <td>${Utils.esc(a.name)}</td>
                  <td>${bal.debit ? Utils.money(bal.debit) : '—'}</td>
                  <td>${bal.credit ? Utils.money(bal.credit) : '—'}</td>
                  <td class="fw-600">${bal.balance >= 0 ? Utils.money(bal.balance) + ' مدين' : Utils.money(-bal.balance) + ' دائن'}</td>
                </tr>`).join('')}
              </tbody>
              <tfoot>
                <tr style="background:var(--c-gray-100);font-weight:700">
                  <td colspan="2">الإجماليات</td>
                  <td>${Utils.money(totalDr)}</td>
                  <td>${Utils.money(totalCr)}</td>
                  <td style="color:${Math.abs(totalDr - totalCr) < 0.01 ? 'var(--c-green)' : 'var(--c-red)'}">${Math.abs(totalDr - totalCr) < 0.01 ? '✓ متوازن' : '✕ غير متوازن!'}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  _trialRows() {
    return Storage.list('accounts').filter(a => !a.isGroup).map(a => {
      const bal = DB.Journal.accountBalance(a.code);
      return [a.code, a.name, bal.debit, bal.credit, bal.balance];
    });
  },

  /* ============ قائمة الدخل ============ */
  _rIncome(panel) {
    const revenueAccounts = Storage.list('accounts').filter(a => !a.isGroup && a.type === 'revenue');
    const expenseAccounts = Storage.list('accounts').filter(a => !a.isGroup && a.type === 'expense');
    const revenue = revenueAccounts.reduce((s, a) => {
      const bal = DB.Journal.accountBalance(a.code);
      return s + (a.code === '4200' ? -bal.balance : bal.credit - bal.debit);
    }, 0);
    const expenses = expenseAccounts.reduce((s, a) => s + (DB.Journal.accountBalance(a.code).balance), 0);
    const net = revenue - expenses;
    const cur = Storage.obj('settings').currency || 'ج.م';

    /* تفاصيل COGS من المبيعات */
    const salesTotal = Storage.list('invoices').filter(i => i.status === 'approved').reduce((s, i) => s + Utils.toNum(i.total) - Utils.toNum(i.vat), 0);
    const cogs = Storage.list('invoices').filter(i => i.status === 'approved').reduce((s, i) => s + Utils.toNum(i.cogs || 0), 0);
    const grossProfit = salesTotal - cogs;

    panel.innerHTML = `
      <div class="stats-grid mb-4">
        <div class="stat-card is-green"><div class="stat-icon">↑</div><div class="stat-label">إجمالي الإيرادات</div><div class="stat-value">${Utils.money(revenue, 0)}</div></div>
        <div class="stat-card is-red"><div class="stat-icon">↓</div><div class="stat-label">إجمالي المصروفات</div><div class="stat-value">${Utils.money(expenses, 0)}</div></div>
        <div class="stat-card ${net >= 0 ? 'is-green' : 'is-red'}"><div class="stat-icon">Σ</div><div class="stat-label">${net >= 0 ? 'صافي الربح' : 'صافي الخسارة'}</div><div class="stat-value">${Utils.money(Math.abs(net), 0)}</div><div class="stat-foot">${cur}</div></div>
      </div>
      <div class="card">
        <div class="card-header"><h3>📈 قائمة الدخل</h3></div>
        <div class="card-body">
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>البند</th><th>القيمة (${cur})</th></tr></thead>
              <tbody>
                <tr style="font-weight:700"><td>الإيرادات</td><td></td></tr>
                ${revenueAccounts.map(a => {
                  const bal = DB.Journal.accountBalance(a.code);
                  const v = a.code === '4200' ? -bal.balance : bal.credit - bal.debit;
                  return `<tr><td>└ ${Utils.esc(a.name)}</td><td>${Utils.money(v)}</td></tr>`;
                }).join('')}
                <tr style="background:var(--c-gray-100);font-weight:700"><td>إجمالي الإيرادات</td><td>${Utils.money(revenue)}</td></tr>
                <tr style="font-weight:700"><td>المصروفات</td><td></td></tr>
                ${expenseAccounts.map(a => {
                  const v = DB.Journal.accountBalance(a.code).balance;
                  if (v === 0) return '';
                  return `<tr><td>└ ${Utils.esc(a.name)}</td><td>${Utils.money(v)}</td></tr>`;
                }).join('')}
                <tr style="background:var(--c-gray-100);font-weight:700"><td>إجمالي المصروفات</td><td>${Utils.money(expenses)}</td></tr>
                <tr style="background:var(--c-navy);color:#fff;font-weight:800"><td>${net >= 0 ? 'صافي الربح' : 'صافي الخسارة'}</td><td>${Utils.money(Math.abs(net))}</td></tr>
              </tbody>
            </table>
          </div>
          <div class="alert alert-info mt-3" style="margin-top:12px">
            من حركات المبيعات فقط: إجمالي المبيعات (بدون ضريبة) ${Utils.money(salesTotal)} • تكلفة البضاعة المباعة ${Utils.money(cogs)} • <strong>مجمل الربح ${Utils.money(grossProfit)}</strong>
          </div>
        </div>
      </div>
    `;
  },

  /* ============ الميزانية العمومية ============ */
  _rBalance(panel) {
    const cur = Storage.obj('settings').currency || 'ج.م';
    const getBal = code => DB.Journal.accountBalance(code).balance;
    const assets = [
      { name: 'الخزائن والنقدية', v: getBal('1100') },
      { name: 'العملاء (ذمم مدينة)', v: getBal('1200') },
      { name: 'مخزون الدشت', v: getBal('1310') },
      { name: 'مخزون الكرتون', v: getBal('1320') },
      { name: 'مخزون الخامات', v: getBal('1330') },
      { name: 'مخزون البكر الجاهزة', v: getBal('1340') },
      { name: 'مخزون تحت التشغيل', v: getBal('1350') },
      { name: 'ضريبة مدخلة', v: getBal('2300') }
    ].filter(x => Math.abs(x.v) > 0.005);
    const liabilities = [
      { name: 'الموردون (ذمم دائنة)', v: -getBal('2100') },
      { name: 'ضريبة القيمة المضافة المستحقة', v: getBal('2200') }
    ].filter(x => Math.abs(x.v) > 0.005);
    const equity = [
      { name: 'رأس المال', v: -getBal('3100') },
      { name: 'الأرباح المحتفظة', v: -getBal('3200') }
    ].filter(x => Math.abs(x.v) > 0.005);
    /* صافي الربح الفترة الحالية */
    const rev = Storage.list('accounts').filter(a => !a.isGroup && a.type === 'revenue').reduce((s, a) => s + (a.code === '4200' ? -DB.Journal.accountBalance(a.code).balance : DB.Journal.accountBalance(a.code).credit - DB.Journal.accountBalance(a.code).debit), 0);
    const exp = Storage.list('accounts').filter(a => !a.isGroup && a.type === 'expense').reduce((s, a) => s + DB.Journal.accountBalance(a.code).balance, 0);
    const netIncome = rev - exp;
    const totalAssets = assets.reduce((s, x) => s + x.v, 0);
    const totalLiab = liabilities.reduce((s, x) => s + x.v, 0);
    const totalEquity = equity.reduce((s, x) => s + x.v, 0) + netIncome;

    panel.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>🏦 الميزانية العمومية</h3></div>
        <div class="card-body">
          <div class="grid-2">
            <div>
              <h4 class="mb-2">الأصول</h4>
              <table class="data-table">
                <tbody>
                  ${assets.map(x => `<tr><td>${Utils.esc(x.name)}</td><td>${Utils.money(x.v)}</td></tr>`).join('') || '<tr><td colspan="2">لا توجد أصول مسجلة</td></tr>'}
                  <tr style="background:var(--c-gray-100);font-weight:700"><td>إجمالي الأصول</td><td>${Utils.money(totalAssets)}</td></tr>
                </tbody>
              </table>
            </div>
            <div>
              <h4 class="mb-2">الالتزامات وحقوق الملكية</h4>
              <table class="data-table">
                <tbody>
                  <tr style="font-weight:700"><td colspan="2">الالتزامات</td></tr>
                  ${liabilities.map(x => `<tr><td>└ ${Utils.esc(x.name)}</td><td>${Utils.money(x.v)}</td></tr>`).join('') || '<tr><td colspan="2">└ لا توجد التزامات</td></tr>'}
                  <tr style="background:var(--c-gray-100);font-weight:700"><td>إجمالي الالتزامات</td><td>${Utils.money(totalLiab)}</td></tr>
                  <tr style="font-weight:700"><td colspan="2">حقوق الملكية</td></tr>
                  ${equity.map(x => `<tr><td>└ ${Utils.esc(x.name)}</td><td>${Utils.money(x.v)}</td></tr>`).join('') || '<tr><td colspan="2">└ لا يوجد رأس مال مسجل</td></tr>'}
                  <tr><td>└ ${netIncome >= 0 ? 'أرباح الفترة' : 'خسائر الفترة'}</td><td>${Utils.money(netIncome)}</td></tr>
                  <tr style="background:var(--c-gray-100);font-weight:700"><td>إجمالي حقوق الملكية</td><td>${Utils.money(totalEquity)}</td></tr>
                </tbody>
                <tfoot>
                  <tr style="background:var(--c-navy);color:#fff;font-weight:800">
                    <td>إجمالي الالتزامات وحقوق الملكية</td>
                    <td>${Utils.money(totalLiab + totalEquity)}</td>
                  </tr>
                  <tr>
                    <td colspan="2" style="color:${Math.abs(totalAssets - (totalLiab + totalEquity)) < 0.02 ? 'var(--c-green)' : 'var(--c-red)'};font-weight:700">
                      ${Math.abs(totalAssets - (totalLiab + totalEquity)) < 0.02 ? '✓ الميزانية متوازنة' : '⚠ فرق: ' + Utils.money(totalAssets - (totalLiab + totalEquity)) + ' (رأس المال لم يُسجل بعد)'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
  }
};
