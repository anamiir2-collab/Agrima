/* ============================================
   print.js - قوالب الطباعة A4
   فاتورة بيع • سند قبض/صرف • فاتورة شراء
   أمر تحميل • كشف حساب عميل • كشف خزينة • مصروف
   ترويسة الشركة + رقم المستند + التوقيعات + ترقيم الصفحات
   ============================================ */

const Print = {
  /* فتح نافذة طباعة منسقة A4 */
  open(title, bodyHtml, meta = {}) {
    const settings = Storage.obj('settings');
    const companyName = settings.companyName || 'مصنع الورق';
    const cur = settings.currency || 'ج.م';
    const win = window.open('', '_blank', 'width=900,height=650');
    if (!win) {
      Toast.warning('منع النوافذ', 'المتصفح منع فتح نافذة الطباعة - اسمح بالنوافذ المنبثقة');
      return;
    }
    win.document.write(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<title>${Utils.esc(title)}</title>
<style>
  @page { size: A4; margin: 12mm 10mm; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: 'Cairo', 'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif; font-size: 12px; color:#1b2e23; line-height:1.55; }
  .doc-header { display:flex; justify-content:space-between; align-items:flex-start; border-bottom: 3px solid #1b4332; padding-bottom: 8px; margin-bottom: 12px; }
  .doc-header h1 { font-size: 17px; color:#1b4332; margin-bottom: 2px; }
  .doc-header .sub { font-size: 10px; color:#5a6b60; }
  .doc-meta { text-align:left; font-size: 11px; }
  .doc-meta div { margin-bottom: 2px; }
  .doc-title { text-align:center; background:#1b4332; color:#fff; padding:6px 10px; font-size:14px; font-weight:700; border-radius:4px; margin-bottom:10px; }
  table { width:100%; border-collapse: collapse; margin-bottom: 10px; }
  th, td { border: 1px solid #b5c4ad; padding: 5px 8px; text-align: right; }
  th { background: #edf2eb; font-weight: 700; font-size: 11px; }
  tfoot td { background:#edf2eb; font-weight:700; }
  .info-grid { display:grid; grid-template-columns:1fr 1fr; gap: 4px 18px; margin-bottom: 10px; font-size: 11.5px; }
  .info-grid div b { color:#1b4332; }
  .totals { width: 55%; margin-left:auto; margin-right:0; }
  .signatures { display:flex; justify-content:space-between; margin-top: 26px; padding-top: 8px; }
  .signatures div { text-align:center; font-size: 11px; width: 30%; border-top: 1px dashed #5a6b60; padding-top: 6px; }
  .foot-note { text-align:center; font-size: 9.5px; color:#5a6b60; margin-top: 14px; border-top: 1px solid #d4dcce; padding-top: 5px; }
  .print-footer { display:none; }
  @media print {
    .no-print { display:none !important; }
    .print-footer {
      display:block !important;
      position:fixed !important;
      left:0 !important; right:0 !important; bottom:-8mm !important;
      width:100% !important;
      padding:2mm 0 0 !important;
      border-top:.25mm solid #555 !important;
      background:#fff !important; color:#000 !important;
      text-align:center !important; direction:ltr !important;
      white-space:nowrap !important;
      font:400 7pt/1.2 Arial,sans-serif !important;
      z-index:999999 !important;
      -webkit-print-color-adjust:exact !important;
      print-color-adjust:exact !important;
    }
  }
  .print-footer-rights { display:block !important; font:400 7pt/1.2 Arial,sans-serif !important; }
  .print-footer-developer { display:block !important; margin-top:1mm !important; font:400 6.5pt/1.2 Arial,sans-serif !important; }
  .no-print { position:fixed; top:8px; left:8px; padding:8px 16px; background:#1b4332; color:#fff; border:none; border-radius:6px; font-family:inherit; cursor:pointer; font-size:13px; }
</style>
</head>
<body>
<button class="no-print" onclick="window.print()">🖨 طباعة / حفظ PDF</button>
<div class="doc-header">
  <div>
    <h1>${Utils.esc(companyName)}</h1>
    <div class="sub">نظام إدارة مصنع الورق - ERP v2.0</div>
    ${meta.address ? `<div class="sub">${Utils.esc(meta.address)}</div>` : ''}
    ${meta.taxId ? `<div class="sub">الرقم الضريبي: ${Utils.esc(meta.taxId)}</div>` : ''}
  </div>
  <div class="doc-meta">
    <div><b>المستند:</b> ${Utils.esc(title)}</div>
    ${meta.docNo ? `<div><b>الرقم:</b> ${Utils.esc(meta.docNo)}</div>` : ''}
    <div><b>التاريخ:</b> ${Utils.esc(meta.date || Utils.today())}</div>
    ${meta.extra || ''}
  </div>
</div>
<div class="doc-title">${Utils.esc(title)}</div>
${bodyHtml}
<div class="signatures">
  <div>${meta.sig1 || 'المُعد'}</div>
  <div>${meta.sig2 || 'المعتمد'}</div>
  <div>${meta.sig3 || 'المستلم'}</div>
</div>
<div class="foot-note">طُبع من نظام إدارة مصنع الورق بتاريخ ${Utils.nowDateTime()}${meta.pageNote || ''}</div>
<div class="print-footer"><span class="print-footer-rights">AMIRIX | Smart Paper Manufacturing ERP — All Rights Reserved © 2026</span><span class="print-footer-developer">Developed by: Amir Anwar Mohamed</span></div>
</body>
</html>`);
    win.document.close();
    setTimeout(() => { try { win.focus(); } catch (e) { } }, 300);
    Audit.log('backup_export', 'setting', null, { notes: `طباعة مستند: ${title}${meta.docNo ? ' (' + meta.docNo + ')' : ''}` });
  },

  /* نقطة الدخول الموحدة */
  doc(type, id) {
    const map = {
      invoice: '_docInvoice',
      voucher: '_docVoucher',
      purchase: '_docPurchase',
      loading: '_docLoading',
      customer_statement: '_docCustomerStatement',
      treasury_statement: '_docTreasuryStatement',
      expense: '_docExpense'
    };
    if (this[map[type]]) this[map[type]](id);
    else Toast.warning('غير متاح', 'لا يوجد قالب طباعة لهذا المستند');
  },

  _docInvoice(id) {
    const inv = Storage.find('invoices', id);
    if (!inv) return;
    const settings = Storage.obj('settings');
    const cust = Storage.find('customers', inv.customerId);
    const subtotal = (inv.lines || []).reduce((s, l) => s + l.amount, 0);
    const body = `
      <div class="info-grid">
        <div><b>العميل:</b> ${Utils.esc(inv.customerName || '')}</div>
        <div><b>التاريخ:</b> ${Utils.formatDateAr(inv.date)}</div>
        <div><b>هاتف العميل:</b> ${Utils.esc(cust?.phone || '—')}</div>
        <div><b>النوع:</b> ${inv.taxType === 'tax' ? 'فاتورة ضريبية' : 'فاتورة غير ضريبية'}</div>
        ${cust?.address ? `<div><b>العنوان:</b> ${Utils.esc(cust.address)}</div>` : ''}
        ${cust?.taxId ? `<div><b>الرقم الضريبي للعميل:</b> ${Utils.esc(cust.taxId)}</div>` : ''}
      </div>
      <table>
        <thead><tr><th>#</th><th>كود البكرة</th><th>المقاس</th><th>الجرام</th><th>النوع</th><th>الوزن (كجم)</th><th>سعر الطن</th><th>القيمة</th></tr></thead>
        <tbody>
          ${(inv.lines || []).map((l, i) => `<tr>
            <td>${i + 1}</td><td class="fw-600">${Utils.esc(l.code)}</td><td>${Utils.esc(l.size)}</td>
            <td>${Utils.esc(l.gram)}</td><td>${Utils.esc(l.type)}</td>
            <td>${Utils.formatNum(l.weight, 1)}</td><td>${Utils.money(l.unitPrice)}</td><td>${Utils.money(l.amount)}</td>
          </tr>`).join('')}
        </tbody>
        <tfoot>
          <tr><td colspan="7">الإجمالي قبل الخصم</td><td>${Utils.money(subtotal)} ${Utils.esc(settings.currency || 'ج.م')}</td></tr>
          <tr><td colspan="7">الخصم</td><td>${Utils.money(inv.discount || 0)}</td></tr>
          ${inv.vat ? `<tr><td colspan="7">ضريبة القيمة المضافة (${Utils.esc(inv.vatRate || 0)}%)</td><td>${Utils.money(inv.vat)}</td></tr>` : ''}
          <tr><td colspan="7">الإجمالي النهائي</td><td>${Utils.money(inv.total)} ${Utils.esc(settings.currency || 'ج.م')}</td></tr>
          <tr><td colspan="7">المدفوع</td><td>${Utils.money(inv.paid || 0)}</td></tr>
          <tr><td colspan="7">المتبقي</td><td>${Utils.money(Utils.toNum(inv.total) - Utils.toNum(inv.paid || 0))}</td></tr>
        </tfoot>
      </table>
      ${(inv.lines || []).length ? `<div class="info-grid">
        <div><b>عدد البكر:</b> ${(inv.lines || []).length}</div>
        <div><b>إجمالي الوزن:</b> ${Utils.formatNum((inv.lines || []).reduce((s, l) => s + l.weight, 0), 1)} كجم</div>
      </div>` : ''}
      ${inv.notes ? `<div><b>ملاحظات:</b> ${Utils.esc(inv.notes)}</div>` : ''}
    `;
    this.open('فاتورة بيع ' + inv.no, body, {
      docNo: inv.no, date: inv.date,
      sig1: 'المبيعات', sig2: 'المحاسب', sig3: 'المستلم'
    });
  },

  _docVoucher(id) {
    const v = Storage.find('vouchers', id);
    if (!v) return;
    let party = '—';
    if (v.partyType === 'customer') party = DB.customerName(v.partyId) || '—';
    else if (v.partyType === 'supplier') party = DB.supplierName(v.partyId) || '—';
    const isReceipt = v.type === 'receipt';
    const body = `
      <div class="info-grid">
        <div><b>الخزينة:</b> ${Utils.esc(v.treasuryName || '')}</div>
        <div><b>التاريخ:</b> ${Utils.formatDateAr(v.date)}</div>
        <div><b>الطرف:</b> ${Utils.esc(party)}</div>
        <div><b>وسيلة الدفع:</b> ${{ cash: 'نقدي', cheque: 'شيك', bank: 'تحويل بنكي' }[v.method] || v.method}</div>
        ${v.invoiceId ? `<div><b>مرتبط بفاتورة:</b> ${Utils.esc((DB.find('invoices', v.invoiceId) || {}).no || '')}</div>` : ''}
        ${v.purchaseId ? `<div><b>مرتبط بفاتورة شراء:</b> ${Utils.esc((DB.find('purchases', v.purchaseId) || {}).no || '')}</div>` : ''}
        ${v.toTreasuryId ? `<div><b>محوّل إلى:</b> ${Utils.esc((DB.find('treasuries', v.toTreasuryId) || {}).name || '')}</div>` : ''}
      </div>
      <table>
        <tbody>
          <tr><th style="width:30%">المبلغ</th><td style="font-size:16px;font-weight:800">${Utils.money(v.amount)} ${Utils.esc(Storage.obj('settings').currency || 'ج.م')}</td></tr>
          <tr><th>مطفوظ؟</th><td>${isReceipt ? 'استلمنا المبلغ أعلاه' : 'دُفع المبلغ أعلاه'}</td></tr>
          <tr><th>البيان</th><td>${Utils.esc(v.notes || '—')}</td></tr>
          <tr><th>حالة السند</th><td>${v.status === 'cancelled' ? 'ملغي (بحركة عكسية)' : 'ساري'}</td></tr>
        </tbody>
      </table>
    `;
    this.open((isReceipt ? 'سند قبض ' : v.type === 'transfer' ? 'سند تحويل ' : 'سند صرف ') + v.no, body, {
      docNo: v.no, date: v.date,
      sig1: 'المحاسب', sig2: isReceipt ? 'أمين الخزينة' : 'المُصرف', sig3: 'المستلم'
    });
  },

  _docPurchase(id) {
    const p = Storage.find('purchases', id);
    if (!p) return;
    const settings = Storage.obj('settings');
    const body = `
      <div class="info-grid">
        <div><b>المورد:</b> ${Utils.esc(p.supplierName || '')}</div>
        <div><b>التاريخ:</b> ${Utils.formatDateAr(p.date)}</div>
        <div><b>فاتورة المورد:</b> ${Utils.esc(p.invNo || '—')}</div>
        <div><b>طريقة الدفع:</b> ${{ cash: 'نقدي', credit: 'آجل', partial: 'دفع جزئي' }[p.method] || p.method}</div>
      </div>
      <table>
        <thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>سعر الوحدة</th><th>القيمة</th></tr></thead>
        <tbody>
          ${(p.lines || []).map((l, i) => `<tr><td>${i + 1}</td><td>${Utils.esc(l.materialName)}</td><td>${Utils.formatNum(l.qty)}</td><td>${Utils.money(l.unitPrice, 4)}</td><td>${Utils.money(l.amount)}</td></tr>`).join('')}
        </tbody>
        <tfoot>
          <tr><td colspan="4">الإجمالي</td><td>${Utils.money(p.total)} ${Utils.esc(settings.currency || 'ج.م')}</td></tr>
          <tr><td colspan="4">الخصم / الضريبة</td><td>${Utils.money(p.discount || 0)} / ${Utils.money(p.vat || 0)}</td></tr>
          <tr><td colspan="4">المدفوع</td><td>${Utils.money(p.paid || 0)}</td></tr>
          <tr><td colspan="4">المتبقي للمورد</td><td>${Utils.money(Utils.toNum(p.total) - Utils.toNum(p.paid || 0))}</td></tr>
        </tfoot>
      </table>
    `;
    this.open('فاتورة شراء ' + p.no, body, {
      docNo: p.no, date: p.date,
      sig1: 'المشتريات', sig2: 'المحاسب', sig3: 'أمين المخزن'
    });
  },

  _docLoading(id) {
    const s = Storage.find('shipments', id);
    if (!s) return;
    const coils = (s.coils || []).map(cid => Storage.find('coils', cid)).filter(Boolean);
    const ds = Loading.DELIVERY_STATUS[s.deliveryStatus || 'loaded'] || { label: '—' };
    const body = `
      <div class="info-grid">
        <div><b>العميل:</b> ${Utils.esc(s.companyName)}</div>
        <div><b>التاريخ:</b> ${Utils.formatDateAr(s.date)} ${s.time || ''}</div>
        <div><b>السيارة:</b> ${Utils.esc(s.vehicle)}</div>
        <div><b>السائق:</b> ${Utils.esc(s.driver)}</div>
        <div><b>مسؤول التحميل:</b> ${Utils.esc(s.loadingOfficer || s.loadedBy || '—')}</div>
        <div><b>حالة الأمر:</b> ${Utils.esc(ds.label)}</div>
        ${s.invoiceNo ? `<div><b>الفاتورة:</b> ${Utils.esc(s.invoiceNo)}</div>` : ''}
        ${s.deliveredAt ? `<div><b>سُلمت في:</b> ${Utils.esc(s.deliveredAt)} - المستلم: ${Utils.esc(s.deliveredTo || '')}</div>` : ''}
      </div>
      <table>
        <thead><tr><th>#</th><th>كود البكرة</th><th>المقاس</th><th>الجرام</th><th>النوع</th><th>الوزن (كجم)</th><th>الوصلات</th></tr></thead>
        <tbody>
          ${coils.map((c, i) => `<tr><td>${i + 1}</td><td class="fw-600">${Utils.esc(c.code)}</td><td>${Utils.esc(c.size)}</td><td>${Utils.esc(c.gram)}</td><td>${Utils.esc(c.type)}</td><td>${Utils.formatNum(c.weight, 1)}</td><td>${c.joints}</td></tr>`).join('')}
        </tbody>
        <tfoot><tr><td colspan="5">الإجمالي</td><td>${Utils.formatNum(s.totalWeight, 1)}</td><td></td></tr></tfoot>
      </table>
      ${s.deliveryNotes ? `<div><b>ملاحظات التسليم:</b> ${Utils.esc(s.deliveryNotes)}</div>` : ''}
    `;
    this.open('أمر تحميل ' + s.orderNumber, body, {
      docNo: s.orderNumber, date: s.date,
      sig1: 'مسؤول التحميل', sig2: 'أمين المخزن', sig3: 'سائق السيارة'
    });
  },

  _docCustomerStatement(id) {
    const cust = Storage.find('customers', id);
    if (!cust) return;
    const rows = Customers.statementRows(id);
    const bal = DB.customerBalance(id);
    const body = `
      <div class="info-grid">
        <div><b>العميل:</b> ${Utils.esc(cust.name)}</div>
        <div><b>الكود:</b> ${Utils.esc(cust.code)}</div>
        <div><b>الهاتف:</b> ${Utils.esc(cust.phone || '—')}</div>
        <div><b>الرقم الضريبي:</b> ${Utils.esc(cust.taxId || '—')}</div>
      </div>
      <table>
        <thead><tr><th>التاريخ</th><th>المستند</th><th>الوصف</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead>
        <tbody>
          ${rows.map(r => `<tr><td>${Utils.formatDate(r.date)}</td><td>${Utils.esc(r.doc)}</td><td>${Utils.esc(r.desc || '')}</td><td>${r.debit ? Utils.money(r.debit) : '—'}</td><td>${r.credit ? Utils.money(r.credit) : '—'}</td><td>${Utils.money(r.balance)}</td></tr>`).join('')}
        </tbody>
        <tfoot><tr><td colspan="5">الرصيد النهائي المستحق</td><td>${Utils.money(bal)} ${Utils.esc(Storage.obj('settings').currency || 'ج.م')}</td></tr></tfoot>
      </table>
    `;
    this.open('كشف حساب العميل ' + cust.name, body, {
      docNo: cust.code, date: Utils.today(),
      sig1: 'المحاسب', sig2: 'المدير المالي', sig3: 'العميل'
    });
  },

  _docTreasuryStatement() {
    if (typeof Finance.showDailyStatement === 'function') {
      /* استخدم آخر كشف معروض إن وجد */
      const last = Finance._lastDaily;
      if (!last) {
        Toast.warning('ولّد الكشف أولاً', 'اضغط "عرض الكشف" ثم اطبع');
        return;
      }
      const body = `
        <div class="info-grid">
          <div><b>الخزينة:</b> ${Utils.esc(last.tr.name)}</div>
          <div><b>الفترة:</b> ${Utils.formatDate(last.from)} إلى ${Utils.formatDate(last.to)}</div>
          <div><b>رصيد أول الفترة:</b> ${Utils.money(last.opening)}</div>
          <div><b>رصيد آخر الفترة:</b> ${Utils.money(last.closing)}</div>
        </div>
        <table>
          <thead><tr><th>التاريخ</th><th>السند</th><th>النوع</th><th>الطرف</th><th>مقبوض</th><th>مدفوع</th><th>الرصيد</th></tr></thead>
          <tbody>
            ${last.rows.map(r => `<tr><td>${Utils.formatDate(r.v.date)}</td><td>${Utils.esc(r.v.no)}</td><td>${r.dir}</td><td>${Utils.esc(r.party || r.v.notes || '')}</td><td>${['قبض', 'تحويل داخل'].includes(r.dir) ? Utils.money(r.amount) : '—'}</td><td>${['صرف', 'تحويل خارج'].includes(r.dir) ? Utils.money(r.amount) : '—'}</td><td>${Utils.money(r.bal)}</td></tr>`).join('')}
          </tbody>
          <tfoot><tr><td colspan="6">رصيد آخر الفترة</td><td>${Utils.money(last.closing)}</td></tr></tfoot>
        </table>
      `;
      this.open('كشف خزينة ' + last.tr.name, body, {
        docNo: last.tr.code || '', date: Utils.today(),
        sig1: 'أمين الخزينة', sig2: 'المحاسب', sig3: 'المدير'
      });
    }
  },

  _docExpense(id) {
    const e = Storage.find('expenses', id);
    if (!e) return;
    const body = `
      <div class="info-grid">
        <div><b>التاريخ:</b> ${Utils.formatDateAr(e.date)}</div>
        <div><b>النوع:</b> ${Utils.esc(e.type)}</div>
        <div><b>مركز التكلفة:</b> ${Utils.esc(e.costCenter || '—')}</div>
        <div><b>المستفيد:</b> ${Utils.esc(e.payee || '—')}</div>
        <div><b>رقم المستند:</b> ${Utils.esc(e.docNo || '—')}</div>
        <div><b>طريقة الدفع:</b> ${{ cash: 'نقدي', bank: 'بنكي', cheque: 'شيك' }[e.method] || e.method}</div>
      </div>
      <table>
        <tbody>
          <tr><th style="width:30%">المبلغ</th><td style="font-size:16px;font-weight:800">${Utils.money(e.amount)} ${Utils.esc(Storage.obj('settings').currency || 'ج.م')}</td></tr>
          <tr><th>الوصف</th><td>${Utils.esc(e.desc || '—')}</td></tr>
        </tbody>
      </table>
    `;
    this.open('سند مصروف ' + e.no, body, {
      docNo: e.no, date: e.date,
      sig1: 'المُعد', sig2: 'المحاسب', sig3: 'المستفيد'
    });
  }
};
