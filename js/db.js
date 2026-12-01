/* ============================================
   db.js - طبقة البيانات v2 (ERP Core)
   - مخطط بيانات مترابط + ترحيل آمن من v1
   - أرقام تسلسلية فريدة
   - تكلفة المتوسط المرجح المتحرك للمواد
   - محرك القيود المحاسبية المزدوجة
   - حساب تكلفة التشغيلة والطن والبكرة
   ============================================ */

const DB = {
  SCHEMA_VERSION: 2,

  /* ================= تهيئة وترحيل ================= */

  migrate() {
    const ver = Storage.get('schemaVersion') || 1;

    if (ver < 2) {
      /* نسخة احتياطية كاملة قبل أي ترحيل - قاعدة لا يمكن تجاوزها */
      const backup = {
        at: Utils.nowDateTime(),
        note: 'نسخة احتياطية تلقائية قبل ترحيل البيانات إلى المخطط v2',
        data: Storage.exportAll()
      };
      Storage.set('backup_pre_v2', backup);
      console.info('[ERP] تم حفظ نسخة احتياطية تلقائية قبل الترحيل (backup_pre_v2)');
    }

    /* إثراء الرولات بحقول v2 دون تغيير القديمة */
    Storage.list('rolls').forEach(r => {
      const up = {};
      if (r.batchId === undefined) up.batchId = null;
      if (r.machineId === undefined) up.machineId = null;
      if (r.operator === undefined) up.operator = '';
      if (Object.keys(up).length) Storage.update('rolls', r.id, up);
    });

    /* إثراء البكر: تكلفة + موقع + حالة الجودة النهائية (القديمة تعتبر مقبولة حتى لا تختفي من المخزن) */
    Storage.list('coils').forEach(c => {
      const up = {};
      if (c.unitCost === undefined) up.unitCost = 0;
      if (c.location === undefined) up.location = '';
      if (c.finalQuality === undefined) up.finalQuality = 'accepted';
      if (c.invoiceId === undefined) up.invoiceId = null;
      if (Object.keys(up).length) Storage.update('coils', c.id, up);
    });

    /* تعيين ماكينة افتراضية إن لم توجد ماكينات ولا توجد حقول ماكينة مستخدمة */
    if (!Storage.list('machines').length) {
      const settings = Storage.obj('settings');
      const machineNames = settings.defaultMachines || ['الخط الأول'];
      const machines = machineNames.map((n, i) => ({
        id: 'mc_' + (i + 1),
        code: 'M' + (i + 1),
        name: n,
        active: true,
        createdAt: Utils.nowDateTime()
      }));
      Storage.set('machines', machines);
    }

    /* تحويل الشركات إلى عملاء ماليين (ربط بالمعرف وليس الاسم) */
    if (Storage.list('customers').length === 0 && Storage.list('companies').length) {
      const customers = Storage.list('companies').map((c, i) => ({
        id: 'cu_' + c.id,
        companyId: c.id,
        code: c.code || ('CU' + (i + 1)),
        name: c.name,
        phone: c.phone || '',
        address: c.address || '',
        taxId: c.taxId || '',
        creditLimit: 0,
        openingBalance: 0,
        notes: '',
        active: true,
        createdAt: Utils.nowDateTime()
      }));
      Storage.set('customers', customers);
    }

    /* شجرة الحسابات الافتراضية - بنية إعدادية فقط وليست بيانات تجريبية */
    if (Storage.list('accounts').length === 0) {
      Storage.set('accounts', this.DEFAULT_ACCOUNTS());
    }

    /* خزينة رئيسية واحدة - هيكلية فقط برصيد صفر */
    if (Storage.list('treasuries').length === 0) {
      Storage.set('treasuries', [{
        id: 'tr_main',
        code: 'TH1',
        name: 'الخزينة الرئيسية',
        openingBalance: 0,
        responsible: '',
        active: true,
        createdAt: Utils.nowDateTime()
      }]);
    }

    /* العدادات التسلسلية */
    if (!Storage.get('counters')) Storage.set('counters', {});

    /* إعدادات التكاليف والضريبة الافتراضية */
    const settings = Storage.obj('settings');
    const defaults = {
      vatRate: settings.vatRate === undefined ? 14 : settings.vatRate,
      laborRatePerTon: settings.laborRatePerTon === undefined ? 0 : settings.laborRatePerTon,
      electricityRatePerTon: settings.electricityRatePerTon === undefined ? 0 : settings.electricityRatePerTon,
      overheadRatePerTon: settings.overheadRatePerTon === undefined ? 0 : settings.overheadRatePerTon,
      cuttingCostPerTon: settings.cuttingCostPerTon === undefined ? 0 : settings.cuttingCostPerTon,
      requireFinalQuality: settings.requireFinalQuality === undefined ? true : settings.requireFinalQuality,
      fiscalLockDate: settings.fiscalLockDate || ''
    };
    Storage.set('settings', Object.assign({}, settings, defaults));

    /* ترحيل الأدوار القديمة إلى الأدوار الـ12 */
    const roleMap = {
      admin: 'admin',
      quality: 'quality_manager',
      production: 'production_officer',
      inventory: 'storekeeper',
      sales: 'sales_officer'
    };
    Storage.list('users').forEach(u => {
      if (roleMap[u.role] && roleMap[u.role] !== u.role) {
        Storage.update('users', u.id, { role: roleMap[u.role] });
      }
    });

    Storage.set('schemaVersion', this.SCHEMA_VERSION);
  },

  /* شجرة الحسابات الافتراضية */
  DEFAULT_ACCOUNTS() {
    const A = (code, name, type, parent = null) =>
      ({ id: 'ac_' + code, code, name, type, parent, isGroup: !parent ? false : false, system: true, createdAt: Utils.nowDateTime() });
    /* حسابات مجمعة أولاً */
    const groups = [
      { id: 'ac_1', code: '1', name: 'الأصول', type: 'asset', isGroup: true },
      { id: 'ac_2', code: '2', name: 'الالتزامات', type: 'liability', isGroup: true },
      { id: 'ac_3', code: '3', name: 'حقوق الملكية', type: 'equity', isGroup: true },
      { id: 'ac_4', code: '4', name: 'الإيرادات', type: 'revenue', isGroup: true },
      { id: 'ac_5', code: '5', name: 'المصروفات', type: 'expense', isGroup: true }
    ];
    const leaf = (code, name, type, parentCode) => ({
      id: 'ac_' + code, code, name, type, parent: 'ac_' + parentCode, isGroup: false, system: true, createdAt: Utils.nowDateTime()
    });
    return [
      ...groups,
      leaf('1100', 'الخزائن والنقدية', 'asset', '1'),
      leaf('1200', 'العملاء (ذمم مدينة)', 'asset', '1'),
      leaf('1310', 'مخزون الدشت', 'asset', '1'),
      leaf('1320', 'مخزون الكرتون', 'asset', '1'),
      leaf('1330', 'مخزون الخامات والإضافات', 'asset', '1'),
      leaf('1340', 'مخزون البكر الجاهزة', 'asset', '1'),
      leaf('1350', 'مخزون تحت التشغيل', 'asset', '1'),
      leaf('2100', 'الموردون (ذمم دائنة)', 'liability', '2'),
      leaf('2200', 'ضريبة القيمة المضافة المستحقة', 'liability', '2'),
      leaf('2300', 'ضريبة القيمة المضافة المدخلة', 'asset', '1'),
      leaf('3100', 'رأس المال', 'equity', '3'),
      leaf('3200', 'الأرباح المحتفظة', 'equity', '3'),
      leaf('4100', 'إيرادات المبيعات', 'revenue', '4'),
      leaf('4200', 'مردودات المبيعات', 'revenue', '4'),
      leaf('5100', 'تكلفة البضاعة المباعة', 'expense', '5'),
      leaf('5201', 'أجور العمالة', 'expense', '5'),
      leaf('5202', 'كهرباء ومياه', 'expense', '5'),
      leaf('5203', 'صيانة وقطع غيار', 'expense', '5'),
      leaf('5204', 'وقود', 'expense', '5'),
      leaf('5205', 'نقل وشحن', 'expense', '5'),
      leaf('5206', 'مصروفات صناعية أخرى', 'expense', '5'),
      leaf('5301', 'مصروفات إدارية وعمومية', 'expense', '5')
    ];
  },

  /* ================= أرقام تسلسلية ================= */

  nextNo(entity) {
    const counters = Storage.obj('counters');
    const seq = (counters[entity] || 0) + 1;
    counters[entity] = seq;
    Storage.set('counters', counters);
    const yy = String(new Date().getFullYear()).slice(-2);
    const pad = String(seq).padStart(4, '0');
    const prefixes = {
      batch: 'B-' + yy + '-',
      matMove: 'MM-' + yy + '-',
      purchase: 'PO-' + yy + '-',
      invoice: 'INV-' + yy + '-',
      returnDoc: 'RET-' + yy + '-',
      receipt: 'RV-' + yy + '-',
      payment: 'PV-' + yy + '-',
      transfer: 'TR-' + yy + '-',
      expense: 'EXP-' + yy + '-',
      journal: 'JE-' + yy + '-',
      quotation: 'QT-' + yy + '-',
      order: 'SO-' + yy + '-'
    };
    return (prefixes[entity] || entity.toUpperCase() + '-') + pad;
  },

  peekNo(entity) {
    const counters = Storage.obj('counters');
    return counters[entity] || 0;
  },

  /* ================= المواد (دشت / كرتون / خامات) ================= */

  MAT_CATEGORIES: {
    dash: { label: 'دشت', account: '1310' },
    carton: { label: 'كرتون', account: '1320' },
    additive: { label: 'خامة/إضافات', account: '1330' }
  },

  /* رصيد مادة معين - مشتق دائماً من الحركات (مصدر حقيقة واحد) */
  materialBalance(materialId) {
    const mat = Storage.find('materials', materialId);
    if (!mat) return { in: 0, out: 0, adj: 0, ret: 0, balance: 0, avgCost: 0, value: 0 };
    const moves = Storage.list('materialMoves').filter(m => m.materialId === materialId);
    let inQ = mat.openingQty || 0, outQ = 0, adjQ = 0, retQ = 0, costVal = (mat.openingQty || 0) * (mat.openingUnitCost || 0);
    let avg = mat.openingUnitCost || 0;
    moves.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
    moves.forEach(m => {
      const q = Utils.toNum(m.qty);
      if (m.type === 'in') {
        const p = Utils.toNum(m.unitPrice, avg);
        const newQty = inQ + q;
        /* المتوسط المرجح المتحرك */
        if (newQty > 0) avg = ((inQ * avg) + (q * p)) / newQty;
        inQ = newQty;
        costVal += q * p;
      } else if (m.type === 'return') {
        retQ += q;
        const newQty = inQ + q;
        if (newQty > 0) avg = ((inQ * avg) + 0) / newQty; /* مرتجع بتكلفة المتوسط الحالية */
        inQ = newQty;
      } else if (m.type === 'out') {
        outQ += q;
        inQ -= q;
        costVal -= q * avg;
      } else if (m.type === 'adjust') {
        /* تسوية: الفرق موجب = زيادة، سالب = عجز */
        const d = Utils.toNum(m.qty);
        adjQ += d;
        if (d >= 0) {
          const newQty = inQ + d;
          if (newQty > 0) avg = ((inQ * avg) + 0) / newQty;
          inQ = newQty;
        } else {
          inQ += d;
          costVal += d * avg;
        }
      }
    });
    const balance = inQ;
    return {
      opening: mat.openingQty || 0,
      in: moves.filter(m => m.type === 'in').reduce((s, m) => s + Utils.toNum(m.qty), 0),
      out: outQ,
      adj: adjQ,
      ret: retQ,
      balance,
      avgCost: balance > 0 ? Math.max(avg, 0) : avg,
      value: balance * Math.max(avg, 0)
    };
  },

  /* هل التاريخ مُقفل مالياً؟ */
  isDateLocked(dateStr) {
    const lock = Storage.obj('settings').fiscalLockDate;
    if (!lock || !dateStr) return false;
    return String(dateStr).slice(0, 10) <= lock;
  },

  /* ================= محرك القيود المزدوجة ================= */

  Journal: {
    /* منع تكرار ترحيل نفس العملية: refType:refId فريد */
    hasRef(refType, refId) {
      return Storage.list('journal').some(j =>
        j.refType === refType && j.refId === refId && !j.reversed
      );
    },

    /* إضافة قيد متوازن - يفشل إذا لم يكن متوازناً أو مكرراً أو مقيلاً */
    add({ date, refType, refId, desc, lines, auto = true }) {
      if (DB.isDateLocked(date)) {
        throw new Error('الفترة المالية مُقفلة عند التاريخ ' + date);
      }
      if (refType && refId && this.hasRef(refType, refId)) {
        return null; /* مرحّل مسبقاً - لا قيد مزدوج */
      }
      const clean = lines
        .map(l => ({
          account: l.account,
          debit: Math.round(Utils.toNum(l.debit) * 100) / 100,
          credit: Math.round(Utils.toNum(l.credit) * 100) / 100,
          note: l.note || ''
        }))
        .filter(l => l.debit !== 0 || l.credit !== 0);
      if (!clean.length) throw new Error('لا توجد سطور في القيد');
      const dr = clean.reduce((s, l) => s + l.debit, 0);
      const cr = clean.reduce((s, l) => s + l.credit, 0);
      if (Math.abs(dr - cr) > 0.01) {
        throw new Error('القيد غير متوازن: مدين ' + dr.toFixed(2) + ' ≠ دائن ' + cr.toFixed(2));
      }
      const user = Auth.currentUser();
      const entry = {
        id: Utils.uid('je'),
        no: DB.nextNo('journal'),
        date,
        refType: refType || null,
        refId: refId || null,
        desc: desc || '',
        lines: clean,
        auto,
        reversed: false,
        reversalOf: null,
        createdBy: user ? user.id : null,
        createdByName: user ? user.name : 'النظام',
        createdAt: Utils.nowDateTime()
      };
      Storage.insert('journal', entry);
      Audit.log('post', 'journal', entry.id, {
        newValue: entry.no,
        notes: 'ترحيل قيد ' + entry.no + ' - ' + (desc || '')
      });
      return entry;
    },

    /* عكس قيد معتمد بدل حذفه */
    reverse(entryId, reason) {
      const entry = Storage.find('journal', entryId);
      if (!entry) throw new Error('القيد غير موجود');
      if (entry.reversed) throw new Error('القيد معكوس بالفعل');
      const rev = this.add({
        date: Utils.today(),
        refType: 'journal_reversal',
        refId: entryId,
        desc: 'قيد عكسي للقيد ' + entry.no + (reason ? ' - ' + reason : ''),
        lines: entry.lines.map(l => ({ account: l.account, debit: l.credit, credit: l.debit, note: 'عكس: ' + l.note })),
        auto: true
      });
      Storage.update('journal', entryId, { reversed: true, reversalOf: rev ? rev.id : null, reversalReason: reason || '' });
      return rev;
    },

    accountByCode(code) {
      return Storage.list('accounts').find(a => a.code === code);
    },

    /* رصيد حساب من كل القيود غير المعكوسة */
    accountBalance(code) {
      let dr = 0, cr = 0;
      Storage.list('journal').forEach(j => {
        if (j.reversed) return;
        j.lines.forEach(l => {
          if (l.account === code) { dr += l.debit; cr += l.credit; }
        });
      });
      return { debit: dr, credit: cr, balance: dr - cr };
    }
  },

  /* ================= الخزينة ================= */

  Treasury: {
    balance(treasuryId) {
      const tr = Storage.find('treasuries', treasuryId);
      if (!tr) return 0;
      const moves = Storage.list('vouchers').filter(v =>
        v.status !== 'cancelled' &&
        ((v.type !== 'transfer' && v.treasuryId === treasuryId) ||
          (v.type === 'transfer' && (v.treasuryId === treasuryId || v.toTreasuryId === treasuryId)))
      );
      let bal = Utils.toNum(tr.openingBalance);
      moves.forEach(v => {
        if (v.type === 'receipt') bal += Utils.toNum(v.amount);
        else if (v.type === 'payment') bal -= Utils.toNum(v.amount);
        else if (v.type === 'transfer') {
          if (v.treasuryId === treasuryId) bal -= Utils.toNum(v.amount);
          if (v.toTreasuryId === treasuryId) bal += Utils.toNum(v.amount);
        }
      });
      return bal;
    },

    /* سند قبض من عميل / سند صرف لمورد / تحويل */
    addVoucher({ type, treasuryId, toTreasuryId, date, amount, partyType, partyId, invoiceId, purchaseId, method, notes }) {
      if (DB.isDateLocked(date)) throw new Error('الفترة المالية مُقفلة عند التاريخ ' + date);
      const amt = Utils.toNum(amount);
      if (amt <= 0) throw new Error('المبلغ يجب أن يكون أكبر من صفر');
      const tr = Storage.find('treasuries', treasuryId);
      if (!tr) throw new Error('الخزينة غير موجودة');
      if (type === 'payment' && DB.Treasury.balance(treasuryId) < amt) {
        Toast.warning('تنبيه', 'رصيد الخزينة سيدخل سالب بعد هذه العملية');
      }
      const user = Auth.currentUser();
      const noMap = { receipt: 'receipt', payment: 'payment', transfer: 'transfer' };
      const voucher = {
        id: Utils.uid('vc'),
        no: DB.nextNo(noMap[type] || 'payment'),
        type, treasuryId, toTreasuryId: toTreasuryId || null,
        treasuryName: tr.name,
        date, amount: amt,
        partyType: partyType || null,
        partyId: partyId || null,
        invoiceId: invoiceId || null,
        purchaseId: purchaseId || null,
        method: method || 'cash',
        notes: notes || '',
        status: 'approved',
        createdBy: user ? user.id : null,
        createdByName: user ? user.name : '',
        createdAt: Utils.nowDateTime()
      };
      Storage.insert('vouchers', voucher);

      /* الأثر المحاسبي - مرتبط بالمصدر ويمنع التكرار */
      try {
        if (type === 'receipt' && partyType === 'customer') {
          DB.Journal.add({
            date, refType: 'voucher', refId: voucher.id,
            desc: 'سند قبض ' + voucher.no + ' من ' + DB.customerName(partyId),
            lines: [
              { account: '1100', debit: amt, note: 'خزينة ' + tr.name },
              { account: '1200', credit: amt, note: 'تحصيل من العميل' }
            ]
          });
        } else if (type === 'payment' && partyType === 'supplier') {
          DB.Journal.add({
            date, refType: 'voucher', refId: voucher.id,
            desc: 'سند صرف ' + voucher.no + ' إلى ' + DB.supplierName(partyId),
            lines: [
              { account: '2100', debit: amt, note: 'سداد للمورد' },
              { account: '1100', credit: amt, note: 'خزينة ' + tr.name }
            ]
          });
        } else if (type === 'payment' && purchaseId) {
          /* مدفوع داخل فاتورة الشراء يرحّل مع الفاتورة نفسها */
        } else if (type === 'receipt' && invoiceId) {
          DB.Journal.add({
            date, refType: 'voucher', refId: voucher.id,
            desc: 'سند قبض ' + voucher.no + ' على الفاتورة ' + (DB.find('invoices', invoiceId)?.no || ''),
            lines: [
              { account: '1100', debit: amt, note: 'خزينة ' + tr.name },
              { account: '1200', credit: amt, note: 'تحصيل من العميل' }
            ]
          });
        } else if (type === 'transfer') {
          const to = Storage.find('treasuries', toTreasuryId);
          DB.Journal.add({
            date, refType: 'voucher', refId: voucher.id,
            desc: 'تحويل ' + voucher.no + ' من ' + tr.name + ' إلى ' + (to ? to.name : ''),
            lines: [
              { account: '1100', debit: amt, note: 'زيادة ' + (to ? to.name : '') },
              { account: '1100', credit: amt, note: 'نقص ' + tr.name }
            ]
          });
        }
        /* السندات "أخرى" ترحّل يدوياً من قسم القيود */
      } catch (e) {
        Toast.error('محاسبة', e.message);
      }

      Audit.log(type === 'receipt' ? 'create' : 'dispatch', 'voucher', voucher.id, {
        newValue: voucher.no,
        notes: (type === 'receipt' ? 'سند قبض ' : type === 'payment' ? 'سند صرف ' : 'تحويل ') + voucher.no + ' بمبلغ ' + amt
      });
      return voucher;
    }
  },

  /* ================= مساعدات علاقات ================= */

  /* ترحيل قيد فاتورة شراء معتمدة (يُستدعى مرة واحدة بفضل hasRef)
     المعادلة المتوازنة: مدين = مخزون (صافي بدون ضريبة) + ضريبة مدخلة
                        دائن = متبقي للمورد + المدفوع نقداً */
  postPurchaseJournal(purchase) {
    if (!purchase || purchase.status !== 'approved') return null;
    const total = Utils.toNum(purchase.total);
    const paid = Utils.toNum(purchase.paid);
    const vat = Utils.toNum(purchase.vat);        /* مبلغ الضريبة */
    const discount = Utils.toNum(purchase.discount);
    const net = Math.max(total - discount, 0);    /* الصافي شامل الضريبة */
    const netExVat = Math.round((net - vat) * 100) / 100;
    const remaining = Math.round((net - paid) * 100) / 100;

    /* توزيع صافي المبلغ (بدون ضريبة) على أسطر المواد حسب نسبة كل سطر */
    const linesSum = (purchase.lines || []).reduce((s, l) => s + Utils.toNum(l.amount), 0) || 1;
    const lines = [];
    let allocated = 0;
    (purchase.lines || []).forEach((l, idx) => {
      const mat = Storage.find('materials', l.materialId);
      const acc = mat ? DB.MAT_CATEGORIES[mat.category].account : '1330';
      const isLast = idx === (purchase.lines || []).length - 1;
      const share = Math.round((netExVat * Utils.toNum(l.amount) / linesSum) * 100) / 100;
      const amount = isLast ? Math.round((netExVat - allocated) * 100) / 100 : share;
      allocated += amount;
      if (amount !== 0) lines.push({ account: acc, debit: amount, note: mat ? mat.name : 'مادة' });
    });
    if (vat > 0) lines.push({ account: '2300', debit: vat, note: 'ضريبة القيمة المضافة المدخلة' });
    if (remaining > 0) lines.push({ account: '2100', credit: remaining, note: 'متبقي على المورد' });
    if (paid > 0) lines.push({ account: '1100', credit: paid, note: 'مدفوع من الخزينة' });

    try {
      return DB.Journal.add({
        date: purchase.date, refType: 'purchase', refId: purchase.id,
        desc: 'فاتورة شراء ' + purchase.no + ' من ' + (purchase.supplierName || ''),
        lines
      });
    } catch (e) {
      Toast.error('محاسبة الشراء', e.message);
      return null;
    }
  },

  customerName(id) {
    const c = Storage.find('customers', id);
    return c ? c.name : '';
  },
  supplierName(id) {
    const s = Storage.find('suppliers', id);
    return s ? s.name : '';
  },
  machineName(id) {
    const m = Storage.find('machines', id);
    return m ? m.name : '';
  },
  batchNo(id) {
    const b = Storage.find('batches', id);
    return b ? b.no : '';
  },
  find(collection, id) {
    return Storage.list(collection).find(x => x.id === id);
  },

  /* رصيد عميل: افتتاحي + فواتير معتمدة - تحصيلات - مردودات */
  customerBalance(custId) {
    const cust = Storage.find('customers', custId);
    let bal = cust ? Utils.toNum(cust.openingBalance) : 0;
    Storage.list('invoices').forEach(inv => {
      if (inv.customerId === custId && inv.status === 'approved') bal += Utils.toNum(inv.total);
      if (inv.customerId === custId && inv.status === 'approved') bal -= Utils.toNum(inv.paid || 0);
    });
    Storage.list('returns').forEach(r => {
      if (r.customerId === custId && r.status === 'approved') bal -= Utils.toNum(r.creditAmount);
    });
    return bal;
  },

  /* رصيد مورد: افتتاحي + مشتريات معتمدة - مدفوعات - مردودات مشتريات */
  supplierBalance(supId) {
    const sup = Storage.find('suppliers', supId);
    let bal = sup ? Utils.toNum(sup.openingBalance) : 0;
    Storage.list('purchases').forEach(p => {
      if (p.supplierId === supId && p.status === 'approved') bal += (Utils.toNum(p.total) - Utils.toNum(p.paid));
    });
    Storage.list('purchaseReturns').forEach(r => {
      if (r.supplierId === supId && r.status === 'approved') bal -= Utils.toNum(r.creditAmount);
    });
    return bal;
  },

  /* ================= حساب تكلفة التشغيلة ================= */

  /* التكلفة الفعلية للتشغيلة: مواد فعلية + معدلات (عمالة/كهرباء/غير مباشرة) + إضافات يدوية */
  batchCost(batchId) {
    const batch = Storage.find('batches', batchId);
    if (!batch) return null;
    const settings = Storage.obj('settings');

    let matPlanned = 0, matActual = 0;
    const lines = [];
    (batch.components || []).forEach(c => {
      const mat = Storage.find('materials', c.materialId);
      const unit = mat ? mat.unit : 'كجم';
      const plannedQty = Utils.toNum(c.plannedQty);
      const actualQty = Utils.toNum(c.actualQty);
      const avg = mat ? DB.materialBalance(mat.id).avgCost : 0;
      const plannedCost = plannedQty * avg;
      const actualCost = actualQty * avg;
      matPlanned += plannedCost;
      matActual += actualCost;
      lines.push({
        materialId: c.materialId,
        name: mat ? mat.name : '—',
        category: mat ? DB.MAT_CATEGORIES[mat.category]?.label || mat.category : '',
        unit,
        plannedQty, actualQty,
        qtyDiff: actualQty - plannedQty,
        plannedCost, actualCost,
        costDiff: actualCost - plannedCost,
        deviationPct: plannedQty > 0 ? ((actualQty - plannedQty) / plannedQty) * 100 : (actualQty > 0 ? 100 : 0),
        avgCost: avg
      });
    });

    const producedWeightT = Utils.toNum(batch.producedWeight) / 1000;
    const laborCost = Utils.toNum(settings.laborRatePerTon) * producedWeightT;
    const elecCost = Utils.toNum(settings.electricityRatePerTon) * producedWeightT;
    const overheadCost = Utils.toNum(settings.overheadRatePerTon) * producedWeightT;
    const extras = (batch.extraCosts || []).reduce((s, e) => s + Utils.toNum(e.amount), 0);

    const total = matActual + laborCost + elecCost + overheadCost + extras;
    const totalPlanned = matPlanned + laborCost + elecCost + overheadCost + extras;
    return {
      lines,
      matPlanned, matActual,
      laborCost, elecCost, overheadCost, extras,
      total, totalPlanned,
      deviation: total - totalPlanned,
      producedWeight: Utils.toNum(batch.producedWeight),
      costPerTon: producedWeightT > 0 ? total / producedWeightT : 0,
      costPerKg: Utils.toNum(batch.producedWeight) > 0 ? total / Utils.toNum(batch.producedWeight) : 0
    };
  },

  /* تكلفة الرول: تكلفة التشغيلة موزعة على الوزن + تكلفة المقص */
  rollCostPerKg(rollId) {
    const roll = Storage.find('rolls', rollId);
    if (!roll) return 0;
    let costPerKg = 0;
    if (roll.batchId) {
      const bc = DB.batchCost(roll.batchId);
      if (bc && bc.producedWeight > 0) costPerKg = bc.total / bc.producedWeight;
    }
    if (costPerKg === 0 && Utils.toNum(roll.weight) > 0) {
      /* لا توجد تشغيلة مرتبطة: استخدم تكلفة المواد الافتراضية إن وجدت وإلا صفر */
      return Utils.toNum(roll.manualCostPerKg);
    }
    return costPerKg;
  },

  /* تسعير البكرة عند دخول المخزن */
  priceCoil(coilId) {
    const coil = Storage.find('coils', coilId);
    if (!coil) return 0;
    const settings = Storage.obj('settings');
    const roll = Storage.find('rolls', coil.parentRollId);
    const cutCostPerTon = Utils.toNum(settings.cuttingCostPerTon);
    let unitCost = 0;
    if (roll) {
      unitCost = DB.rollCostPerKg(roll.id);
    }
    unitCost += cutCostPerTon / 1000;
    const cost = Math.round(unitCost * Utils.toNum(coil.weight) * 100) / 100;
    if (Storage.find('coils', coilId)) {
      Storage.update('coils', coilId, { unitCost: cost });
    }
    return cost;
  }
};

/* تسجيل العمليات الجديدة في سجل التدقيق */
if (typeof Audit !== 'undefined') {
  const origActionLabel = Audit.actionLabel.bind(Audit);
  Audit.actionLabel = function (action) {
    const map = {
      post: 'ترحيل قيد',
      reverse: 'عكس قيد',
      approve: 'اعتماد',
      cancel: 'إلغاء',
      import: 'استيراد'
    };
    return map[action] || origActionLabel(action);
  };
  const origEntityLabel = Audit.entityLabel.bind(Audit);
  Audit.entityLabel = function (entity) {
    const map = {
      journal: 'قيد يومية',
      voucher: 'سند',
      invoice: 'فاتورة بيع',
      purchase: 'فاتورة شراء',
      returnDoc: 'مرتجع',
      material: 'مادة',
      materialMove: 'حركة مواد',
      batch: 'تشغيلة',
      customer: 'عميل',
      supplier: 'مورد',
      expense: 'مصروف',
      treasury: 'خزينة',
      quotation: 'عرض سعر',
      salesOrder: 'طلب بيع'
    };
    return map[entity] || origEntityLabel(entity);
  };
}
