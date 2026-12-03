/* =========================================================================
   customer-profiles.js — ملفات متابعة العملاء داخل AMIRIX
   Read-only aggregation over existing customers, reservations and vouchers.
   No financial fields, duplicate records, or changes to stock calculations.
   ========================================================================= */
(function (global) {
  'use strict';
  const App = global.App;
  const UI = global.UI;
  const { el, esc, fmtNum, fmtDate, toast, confirmDialog, openModal, closeModal, t } = UI;
  const PROFILE_KEY = 'amirix_customer_profile_selected';
  const ar = () => UI.getLang() === 'ar';
  let customerAliases = new Map();
  const customerKey = (name) => {
    const key = App.canonicalCustomer(String(name || '').trim());
    return customerAliases.get(key) || key;
  };
  const indexCustomerAliases = (records) => {
    customerAliases = new Map();
    (records || []).forEach((c) => {
      const canonical = App.canonicalCustomer(String(c.name || '').trim());
      if (!canonical) return;
      customerAliases.set(canonical, canonical);
      (Array.isArray(c.aliases) ? c.aliases : []).forEach((alias) => {
        const old = App.canonicalCustomer(String(alias || '').trim());
        if (old) customerAliases.set(old, canonical);
      });
    });
  };
  const isRealCustomer = (name) => !!name && name !== 'الإنتاج' && name !== 'رصيد اول المدة';
  const readSelected = () => {
    try { return global.localStorage.getItem(PROFILE_KEY) || ''; } catch (e) { return ''; }
  };
  const saveSelected = (name) => {
    try { global.localStorage.setItem(PROFILE_KEY, name); } catch (e) {}
  };
  const reservationData = () => App.getCustomerReservationData
    ? App.getCustomerReservationData()
    : { reservations: [], transfers: [] };
  const vouchers = () => App.collectVouchers
    ? App.collectVouchers(App.state.transactions || [], App.state.permits || [])
    : [];

  function activityFor(name, data, docs) {
    const key = customerKey(name);
    const reservations = data.reservations.filter((r) => customerKey(r.customer) === key);
    const transfers = data.transfers.filter((x) =>
      customerKey(x.fromCustomer) === key || customerKey(x.toCustomer) === key);
    const customerDocs = docs.filter((d) => customerKey(d.customer) === key);
    const issued = customerDocs.filter((d) => d.status === 'approved');
    const reservedQty = reservations.reduce((sum, r) =>
      sum + (r.items || []).reduce((n, it) => n + Math.max(0, (Number(it.required) || 0) - (Number(it.cancelled) || 0)), 0), 0);
    const issuedQty = issued.reduce((sum, d) => sum + (Number(d.totalRolls) || 0), 0);
    return {
      reservations, transfers, docs: customerDocs, issued,
      reservedQty, issuedQty,
      incomingQty: transfers.filter((x) => x.status === 'active' && customerKey(x.toCustomer) === key)
        .reduce((sum, x) => sum + (Number(x.qty) || 0), 0),
    };
  }

  function renderCustomers(host) {
    const data = reservationData();
    const docs = vouchers();
    const names = new Set();
    (App.state.transactions || []).forEach((r) => {
      if ((Number(r.outQty) || 0) > 0 && isRealCustomer(customerKey(r.customer))) names.add(customerKey(r.customer));
    });
    data.reservations.forEach((r) => { if (isRealCustomer(customerKey(r.customer))) names.add(customerKey(r.customer)); });
    data.transfers.forEach((x) => {
      if (isRealCustomer(customerKey(x.toCustomer))) names.add(customerKey(x.toCustomer));
      if (isRealCustomer(customerKey(x.fromCustomer))) names.add(customerKey(x.fromCustomer));
    });
    docs.forEach((d) => { if (isRealCustomer(customerKey(d.customer))) names.add(customerKey(d.customer)); });

    global.DB.getAll('customers').then((saved) => {
      indexCustomerAliases(saved);
      saved.forEach((c) => { if (isRealCustomer(customerKey(c.name))) names.add(customerKey(c.name)); });
      const normalizedNames = new Set([...names].map(customerKey));
      const records = [...normalizedNames].sort((a, b) => a.localeCompare(b, 'ar')).map((name) => {
        const rec = saved.find((c) => customerKey(c.name) === name) || null;
        return Object.assign({ name, rec }, activityFor(name, data, docs));
      });

      host.innerHTML =
        '<div class="page-head"><h2>' + (ar() ? 'العملاء' : 'Customers') + '</h2>' +
          '<div class="head-actions"><button class="btn btn-primary" id="cu-add">+ ' + (ar() ? 'عميل جديد' : 'New customer') + '</button></div></div>' +
        '<div class="card filters"><input type="search" id="cu-search" placeholder="' + (ar() ? 'بحث باسم العميل…' : 'Search customer…') + '"></div>' +
        '<div class="card table-wrap"><table class="data-table"><thead><tr>' +
          '<th>' + (ar() ? 'اسم العميل' : 'Customer') + '</th>' +
          '<th class="num">' + (ar() ? 'الحجوزات' : 'Reservations') + '</th>' +
          '<th class="num">' + (ar() ? 'أذون الصرف' : 'Issue documents') + '</th>' +
          '<th class="num">' + (ar() ? 'البكر المصروفة' : 'Issued bales') + '</th>' +
          '<th>' + (ar() ? 'الملف' : 'Profile') + '</th><th class="actions-cell">' + t('actions') + '</th>' +
        '</tr></thead><tbody id="cu-rows"></tbody></table></div>' +
        '<p class="muted small" style="margin:8px 2px">' +
          (ar() ? 'بيانات المتابعة تُجمع تلقائيًا من الحجوزات وأذون الصرف الحالية، دون إنشاء سجلات مكررة.' :
            'Activity is collected from existing reservations and issue documents; no duplicate records are created.') +
        '</p>';

      function editCustomer(id) {
        global.DB.getAll('customers').then((all) => {
          const cur = id == null ? null : all.find((c) => Number(c.id) === Number(id));
          const node = el('<div>' +
            '<label class="field"><span>' + (ar() ? 'اسم العميل' : 'Customer name') + ' *</span><input id="c-name" type="text" value="' + esc(cur ? cur.name : '') + '"></label>' +
            '<label class="field"><span>' + t('notes') + '</span><input id="c-notes" type="text" value="' + esc(cur ? (cur.notes || '') : '') + '"></label>' +
            '<div class="form-error" id="c-err"></div><div class="confirm-actions">' +
            '<button class="btn btn-primary" id="c-save">' + t('save') + '</button>' +
            '<button class="btn btn-ghost" id="c-cancel">' + t('cancel') + '</button></div></div>');
          openModal(node, { title: cur ? (ar() ? 'تعديل بيانات العميل' : 'Edit customer') : (ar() ? 'عميل جديد' : 'New customer') });
          node.querySelector('#c-cancel').addEventListener('click', closeModal);
          node.querySelector('#c-save').addEventListener('click', async () => {
            const name = node.querySelector('#c-name').value.trim();
            const notes = node.querySelector('#c-notes').value.trim();
            const err = node.querySelector('#c-err');
            if (!name) { err.textContent = ar() ? 'اسم العميل مطلوب' : 'Customer name is required'; return; }
            const duplicate = all.find((c) => customerKey(c.name) === customerKey(name) && (!cur || c.id !== cur.id));
            if (duplicate) { err.textContent = ar() ? 'العميل موجود بالفعل' : 'Customer already exists'; return; }
            if (cur) await global.DB.put('customers', Object.assign({}, cur, { name, notes, aliases: [...new Set([...(cur.aliases || []), ...(cur.name !== name ? [cur.name] : [])])], updatedAt: new Date().toISOString() }));
            else await global.DB.add('customers', { name, notes, source: 'manual', createdAt: new Date().toISOString() });
            closeModal();
            toast(ar() ? 'تم حفظ بيانات العميل' : 'Customer saved', 'ok');
            renderCustomers(host);
          });
        });
      }

      function draw() {
        const q = host.querySelector('#cu-search').value.trim().toLocaleLowerCase();
        const list = records.filter((r) => !q || r.name.toLocaleLowerCase().includes(q));
        host.querySelector('#cu-rows').innerHTML = list.length ? list.map((r) =>
          '<tr><td data-label="' + (ar() ? 'العميل' : 'Customer') + '"><strong>' + esc(r.name) + '</strong></td>' +
          '<td class="num">' + fmtNum(r.reservations.length) + '</td>' +
          '<td class="num">' + fmtNum(r.docs.length) + '</td>' +
          '<td class="num">' + fmtNum(r.issuedQty) + '</td>' +
          '<td><button class="btn btn-primary btn-sm" data-open="' + esc(r.name) + '">' + (ar() ? 'فتح ملف العميل' : 'Open profile') + '</button></td>' +
          '<td class="actions-cell">' +
            (r.rec ? '<button class="icon-btn" data-edit="' + esc(r.rec.id) + '" title="' + t('edit') + '">✎</button>' +
              '<button class="icon-btn danger" data-del="' + esc(r.rec.id) + '" title="' + t('del') + '">🗑</button>' : '—') +
          '</td></tr>').join('') :
          '<tr><td colspan="6" class="empty">' + (ar() ? 'لا يوجد عملاء مطابقون' : 'No matching customers') + '</td></tr>';

        host.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
          saveSelected(b.dataset.open);
          App.navigate('customer-profile');
        }));
        host.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => editCustomer(Number(b.dataset.edit))));
        host.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
          const rec = all.find((c) => Number(c.id) === Number(b.dataset.del));
          if (!rec) return;
          const a = activityFor(rec.name, data, docs);
          if (a.reservations.length || a.transfers.length || a.docs.length ||
              (App.state.transactions || []).some((x) => customerKey(x.customer) === customerKey(rec.name) && (Number(x.outQty) || 0) > 0)) {
            toast(ar() ? 'لا يمكن حذف عميل له حجوزات أو أذون صرف أو حركات محفوظة' : 'Customer has linked activity and cannot be deleted', 'err');
            return;
          }
          const ok = await confirmDialog({ title: ar() ? 'حذف عميل' : 'Delete customer',
            message: (ar() ? 'حذف بيانات العميل ' : 'Delete customer ') + rec.name + '؟', danger: true });
          if (!ok) return;
          await global.DB.del('customers', rec.id);
          toast(ar() ? 'تم حذف العميل' : 'Customer deleted', 'ok');
          renderCustomers(host);
        }));
      }
      host.querySelector('#cu-add').addEventListener('click', () => editCustomer(null));
      host.querySelector('#cu-search').addEventListener('input', draw);
      draw();
    }).catch((e) => {
      host.innerHTML = '<div class="card"><div class="form-error">' + esc(String(e.message || e)) + '</div></div>';
    });
  }

  function renderCustomerProfile(host) {
    const name = readSelected();
    if (!name) {
      host.innerHTML = '<div class="card"><p>' + (ar() ? 'اختر عميلًا من قائمة العملاء أولًا.' : 'Choose a customer from the customer list.') + '</p><button class="btn btn-primary" id="cp-back">' + (ar() ? 'العودة للعملاء' : 'Back to customers') + '</button></div>';
      host.querySelector('#cp-back').addEventListener('click', () => App.navigate('customers'));
      return;
    }
    const data = reservationData();
    const docs = vouchers();
    global.DB.getAll('customers').then((saved) => {
      indexCustomerAliases(saved);
      const rec = saved.find((c) => customerKey(c.name) === customerKey(name) || (c.aliases || []).some((x) => customerKey(x) === customerKey(name))) || null;
      const a = activityFor(name, data, docs);
      const reservationRows = [];
      a.reservations.forEach((r) => (r.items || []).forEach((it) => reservationRows.push({
        date: r.date, seq: r.seq, quality: App.productFamily(it.quality), gsm: it.gsm, size: it.size,
        required: it.required, transferred: it.transferred, cancelled: it.cancelled, remaining: it.remaining,
        status: r.cancelled ? 'cancelled' : r.status, notes: r.notes || '',
      })));
      const transferRows = a.transfers.slice().sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')));
      const docsRows = a.docs.slice().sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')));
      const from = (date) => !host.querySelector('#cp-from')?.value || date >= host.querySelector('#cp-from').value;
      const to = (date) => !host.querySelector('#cp-to')?.value || date <= host.querySelector('#cp-to').value;

      host.innerHTML =
        '<div class="page-head"><div><div class="muted small">' + (ar() ? 'ملف متابعة العميل' : 'Customer activity profile') + '</div><h2>' + esc(name) + '</h2></div>' +
        '<div class="head-actions"><button class="btn btn-ghost" id="cp-back">← ' + (ar() ? 'كل العملاء' : 'All customers') + '</button>' +
        '<button class="btn btn-primary" id="cp-print">طباعة كشف المتابعة</button></div></div>' +
        '<div class="cp-summary">' +
          '<div class="card cp-stat"><span>' + (ar() ? 'عدد الحجوزات' : 'Reservations') + '</span><strong>' + fmtNum(a.reservations.length) + '</strong></div>' +
          '<div class="card cp-stat"><span>' + (ar() ? 'إجمالي البكر المحجوزة' : 'Reserved bales') + '</span><strong>' + fmtNum(a.reservedQty) + '</strong></div>' +
          '<div class="card cp-stat"><span>' + (ar() ? 'عدد أذون الصرف' : 'Issue documents') + '</span><strong>' + fmtNum(a.docs.length) + '</strong></div>' +
          '<div class="card cp-stat"><span>' + (ar() ? 'إجمالي البكر المصروفة' : 'Issued bales') + '</span><strong>' + fmtNum(a.issuedQty) + '</strong></div>' +
        '</div>' +
        '<div class="card cp-info"><div><span class="muted small">' + (ar() ? 'اسم العميل' : 'Customer') + '</span><strong>' + esc(name) + '</strong></div>' +
          '<div><span class="muted small">' + t('notes') + '</span><strong>' + esc(rec && rec.notes ? rec.notes : '—') + '</strong></div>' +
          '<button class="btn btn-ghost btn-sm" id="cp-edit">' + (ar() ? 'تعديل بيانات العميل' : 'Edit customer') + '</button></div>' +
        '<div class="card filters cp-filters"><label class="field"><span>' + t('from') + '</span><input type="date" id="cp-from"></label>' +
          '<label class="field"><span>' + t('to') + '</span><input type="date" id="cp-to"></label>' +
          '<button class="btn btn-ghost" id="cp-clear">' + t('reset') + '</button></div>' +
        '<div class="card"><div class="card-head-row"><h3>' + (ar() ? 'الحجوزات' : 'Reservations') + '</h3></div><div class="table-wrap" id="cp-reservations"></div></div>' +
        '<div class="card"><div class="card-head-row"><h3>' + (ar() ? 'أذون الصرف' : 'Issue documents') + '</h3></div><div class="table-wrap" id="cp-documents"></div></div>' +
        '<div class="card"><div class="card-head-row"><h3>' + (ar() ? 'تحويلات الحجوزات' : 'Reservation transfers') + '</h3></div><div class="table-wrap" id="cp-transfers"></div></div>';

      const statusText = (s) => s === 'cancelled' ? (ar() ? 'ملغى' : 'Cancelled') :
        s === 'transferred' ? (ar() ? 'محوّل بالكامل' : 'Fully transferred') :
        s === 'draft' ? (ar() ? 'مسودة' : 'Draft') :
        s === 'approved' ? (ar() ? 'معتمد' : 'Approved') : (ar() ? 'مفتوح' : 'Open');
      function drawTables() {
        const rr = reservationRows.filter((x) => from(x.date || '') && to(x.date || ''));
        host.querySelector('#cp-reservations').innerHTML = rr.length ?
          '<table class="data-table"><thead><tr><th>' + t('date') + '</th><th>' + (ar() ? 'رقم الحجز' : 'Reservation') + '</th><th>' + t('quality') + '</th><th>' + t('gsm') + '</th><th>' + t('size') + '</th><th class="num">' + (ar() ? 'المطلوب' : 'Required') + '</th><th class="num">' + (ar() ? 'المحوّل' : 'Transferred') + '</th><th class="num">' + (ar() ? 'الملغى' : 'Cancelled') + '</th><th class="num">' + (ar() ? 'المتبقي' : 'Remaining') + '</th><th>' + (ar() ? 'الحالة' : 'Status') + '</th></tr></thead><tbody>' +
          rr.map((x) => '<tr><td>' + fmtDate(x.date) + '</td><td>#' + fmtNum(x.seq) + '</td><td>' + esc(x.quality) + '</td><td>' + fmtNum(x.gsm) + '</td><td>' + fmtNum(x.size) + '</td><td class="num">' + fmtNum(x.required) + '</td><td class="num">' + fmtNum(x.transferred) + '</td><td class="num">' + fmtNum(x.cancelled) + '</td><td class="num"><strong>' + fmtNum(x.remaining) + '</strong></td><td>' + statusText(x.status) + '</td></tr>').join('') +
          '</tbody></table>' : '<div class="empty">' + (ar() ? 'لا توجد حجوزات خلال الفترة المحددة' : 'No reservations in this period') + '</div>';

        const dd = docsRows.filter((x) => from(x.date || '') && to(x.date || ''));
        host.querySelector('#cp-documents').innerHTML = dd.length ?
          '<table class="data-table"><thead><tr><th>' + t('date') + '</th><th>' + t('docNo') + '</th><th>' + t('classification') + '</th><th>' + (ar() ? 'الحالة' : 'Status') + '</th><th class="num">' + (ar() ? 'عدد البكر' : 'Bales') + '</th><th>' + (ar() ? 'تفاصيل الأصناف' : 'Items') + '</th></tr></thead><tbody>' +
          dd.map((d) => '<tr><td>' + fmtDate(d.date) + '</td><td><strong>' + esc(d.permitNo || '—') + '</strong></td><td>' + esc(d.cls || '—') + '</td><td>' + statusText(d.status) + '</td><td class="num">' + fmtNum(d.totalRolls) + '</td><td>' + esc((d.lines || []).map((l) => App.productFamily(l.quality) + ' / ' + l.gsm + 'g / ' + l.size + ' (' + l.qty + ')').join('، ') || '—') + '</td></tr>').join('') +
          '</tbody></table>' : '<div class="empty">' + (ar() ? 'لا توجد أذون صرف خلال الفترة المحددة' : 'No issue documents in this period') + '</div>';

        const tt = transferRows.filter((x) => from(x.date || '') && to(x.date || ''));
        host.querySelector('#cp-transfers').innerHTML = tt.length ?
          '<table class="data-table"><thead><tr><th>' + t('date') + '</th><th>' + (ar() ? 'الاتجاه' : 'Direction') + '</th><th>' + (ar() ? 'من عميل' : 'From') + '</th><th>' + (ar() ? 'إلى عميل' : 'To') + '</th><th>' + t('quality') + '</th><th>' + t('gsm') + '</th><th>' + t('size') + '</th><th class="num">' + (ar() ? 'عدد البكر' : 'Bales') + '</th><th>' + (ar() ? 'الحالة' : 'Status') + '</th></tr></thead><tbody>' +
          tt.map((x) => '<tr><td>' + fmtDate(x.date) + '</td><td>' + (customerKey(x.fromCustomer) === customerKey(name) ? (ar() ? 'تحويل صادر' : 'Sent') : (ar() ? 'تحويل وارد' : 'Received')) + '</td><td>' + esc(x.fromCustomer || '—') + '</td><td>' + esc(x.toCustomer || '—') + '</td><td>' + esc(App.productFamily(x.quality)) + '</td><td>' + fmtNum(x.gsm) + '</td><td>' + fmtNum(x.size) + '</td><td class="num">' + fmtNum(x.qty) + '</td><td>' + (x.status === 'active' ? (ar() ? 'ساري' : 'Active') : (ar() ? 'ملغى' : 'Cancelled')) + '</td></tr>').join('') +
          '</tbody></table>' : '<div class="empty">' + (ar() ? 'لا توجد تحويلات' : 'No transfers') + '</div>';
      }
      host.querySelector('#cp-back').addEventListener('click', () => App.navigate('customers'));
      host.querySelector('#cp-edit').addEventListener('click', () => {
        const node = el('<div><label class="field"><span>' + (ar() ? 'اسم العميل' : 'Customer name') + '</span><input id="cp-name" value="' + esc(rec ? rec.name : name) + '"></label>' +
          '<label class="field"><span>' + t('notes') + '</span><input id="cp-notes" value="' + esc(rec ? rec.notes || '' : '') + '"></label>' +
          '<div class="form-error" id="cp-error"></div><div class="confirm-actions"><button class="btn btn-primary" id="cp-save">' + t('save') + '</button><button class="btn btn-ghost" id="cp-cancel">' + t('cancel') + '</button></div></div>');
        openModal(node, { title: ar() ? 'تعديل بيانات العميل' : 'Edit customer' });
        node.querySelector('#cp-cancel').addEventListener('click', closeModal);
        node.querySelector('#cp-save').addEventListener('click', async () => {
          const newName = node.querySelector('#cp-name').value.trim();
          const notes = node.querySelector('#cp-notes').value.trim();
          if (!newName) { node.querySelector('#cp-error').textContent = ar() ? 'الاسم مطلوب' : 'Name required'; return; }
          const all = await global.DB.getAll('customers');
          const duplicate = all.find((x) => customerKey(x.name) === customerKey(newName) && (!rec || x.id !== rec.id));
          if (duplicate) { node.querySelector('#cp-error').textContent = ar() ? 'الاسم موجود بالفعل' : 'Name already exists'; return; }
          if (rec) await global.DB.put('customers', Object.assign({}, rec, { name: newName, notes, aliases: [...new Set([...(rec.aliases || []), ...(rec.name !== newName ? [rec.name] : [])])], updatedAt: new Date().toISOString() }));
          else await global.DB.add('customers', { name: newName, notes, aliases: newName !== name ? [name] : [], source: 'manual', createdAt: new Date().toISOString() });
          saveSelected(newName);
          closeModal();
          App.navigate('customer-profile');
        });
      });
      const refresh = () => drawTables();
      ['#cp-from', '#cp-to'].forEach((s) => host.querySelector(s).addEventListener('change', refresh));
      host.querySelector('#cp-clear').addEventListener('click', () => {
        host.querySelector('#cp-from').value = '';
        host.querySelector('#cp-to').value = '';
        drawTables();
      });
      host.querySelector('#cp-print').addEventListener('click', () => {
        const f = host.querySelector('#cp-from').value;
        const t0 = host.querySelector('#cp-to').value;
        const events = [];
        reservationRows.filter((x) => from(x.date || '') && to(x.date || '')).forEach((x) => {
          events.push([fmtDate(x.date), 'حجز #' + x.seq, x.quality + ' — ' + x.gsm + ' جرام — ' + x.size, fmtNum(x.required), statusText(x.status)]);
        });
        docsRows.filter((x) => from(x.date || '') && to(x.date || '')).forEach((d) => {
          events.push([fmtDate(d.date), 'إذن ' + (d.permitNo || '—'), (d.lines || []).map((l) => App.productFamily(l.quality) + ' — ' + l.gsm + ' جرام — ' + l.size).join('، '), fmtNum(d.totalRolls), statusText(d.status)]);
        });
        transferRows.filter((x) => from(x.date || '') && to(x.date || '')).forEach((x) => {
          events.push([fmtDate(x.date), 'تحويل حجز', (x.fromCustomer || '') + ' ← ' + (x.toCustomer || '') + ' — ' + App.productFamily(x.quality) + ' — ' + x.gsm + ' جرام — ' + x.size, fmtNum(x.qty), x.status === 'active' ? 'ساري' : 'ملغى']);
        });
        events.sort((x, y) => String(x[0]).localeCompare(String(y[0])));
        const totalIssued = docsRows.filter((d) => d.status === 'approved' && from(d.date || '') && to(d.date || ''))
          .reduce((sum, d) => sum + (Number(d.totalRolls) || 0), 0);
        App.printModel({
          title: 'كشف متابعة العميل — ' + name,
          subtitle: [(f || t0) ? ('الفترة: ' + (f ? fmtDate(f) : 'البداية') + ' — ' + (t0 ? fmtDate(t0) : 'حتى اليوم')) : 'كل الفترات'],
          headers: ['التاريخ', 'نوع الحركة / الرقم', 'التفاصيل', 'عدد البكر', 'الحالة'],
          rows: events,
          totalsRow: ['إجمالي المتابعة', '', '', fmtNum(totalIssued) + ' مصروفة', ''],
          summary: ['عدد الحجوزات: ' + fmtNum(reservationRows.filter((x) => from(x.date || '') && to(x.date || '')).length),
            'عدد أذون الصرف: ' + fmtNum(docsRows.filter((x) => from(x.date || '') && to(x.date || '')).length),
            'إجمالي البكر المصروفة المعتمدة: ' + fmtNum(totalIssued)],
        });
      });
      drawTables();
    }).catch((e) => {
      host.innerHTML = '<div class="card"><div class="form-error">' + esc(String(e.message || e)) + '</div></div>';
    });
  }

  App.registerView('customers', renderCustomers);
  App.registerView('customer-profile', renderCustomerProfile);
  global.addEventListener('amirix:customer-activity-updated', () => {
    const route = App.currentRoute();
    if (route === 'customers' || route === 'customer-profile') App.rerender();
  });
  UI.EventBus.on('data', () => {
    const route = App.currentRoute();
    if (route === 'customers' || route === 'customer-profile') App.rerender();
  });
  UI.EventBus.on('lang', () => {
    const route = App.currentRoute();
    if (route === 'customers' || route === 'customer-profile') App.rerender();
  });
})(window);
