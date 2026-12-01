/* ============================================
   dashboard.js - لوحة التحكم الرئيسية الشاملة
   مؤشرات: الإنتاج • المخزون • المبيعات • المالية + التنبيهات
   جميع المؤشرات مرتبطة بالبيانات الحقيقية
   ============================================ */

const Dashboard = {
  render(container) {
    container.innerHTML = `
      <div class="dash-section-title">⚙ مؤشرات الإنتاج</div>
      <div class="stats-grid" id="prodStats"></div>

      <div class="dash-section-title">▦ مؤشرات المخزون</div>
      <div class="stats-grid" id="invStats"></div>

      <div class="dash-section-title">$ مؤشرات المبيعات</div>
      <div class="stats-grid" id="salesStats"></div>

      <div class="dash-section-title">Σ المؤشرات المالية</div>
      <div class="stats-grid" id="finStats"></div>

      <div class="grid-2 mb-4">
        <div class="chart-container">
          <div class="chart-title">📊 الإنتاج آخر 7 أيام (كجم)</div>
          <div class="bar-chart" id="prodChart"></div>
        </div>
        <div class="chart-container">
          <div class="chart-title">✓ البكر المقبولة vs المرفوضة</div>
          <div class="bar-chart" id="qualityChart"></div>
        </div>
      </div>

      <div class="grid-2 mb-4">
        <div class="chart-container">
          <div class="chart-title">⚠ أكثر مشاكل الجودة تكراراً</div>
          <div class="hbar-chart" id="problemsChart"></div>
        </div>
        <div class="card">
          <div class="card-header"><h3>آخر العمليات</h3></div>
          <div class="card-body" id="recentActivity" style="padding:0"></div>
        </div>
      </div>

      <div class="card mb-4">
        <div class="card-header">
          <h3>⚠ التنبيهات المهمة</h3>
          <button class="btn btn-outline btn-sm" onclick="App.navigate('notifications')">عرض الكل</button>
        </div>
        <div class="card-body" id="dashboardAlerts"></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>⏱ إنتاج الوردية الحالية</h3>
          <span id="shiftInfo" class="badge badge-blue"></span>
        </div>
        <div class="card-body" id="shiftStats"></div>
      </div>
    `;

    this._renderProdStats();
    this._renderInvStats();
    this._renderSalesStats();
    this._renderFinStats();
    this._renderCharts();
    this._renderRecentActivity();
    this._renderAlerts();
    this._renderShiftStats();
  },

  _card(label, value, foot, icon, color) {
    return `<div class="stat-card ${color || ''}"><div class="stat-icon">${icon}</div><div class="stat-label">${label}</div><div class="stat-value">${value}</div>${foot ? `<div class="stat-foot">${foot}</div>` : ''}</div>`;
  },

  /* ============ الإنتاج ============ */
  _renderProdStats() {
    const today = Utils.today();
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const rolls = Storage.list('rolls').filter(r => !r.archived);
    const coils = Storage.list('coils').filter(c => !c.archived);

    const todayRolls = rolls.filter(r => r.date === today);
    const weekRolls = rolls.filter(r => r.date >= weekAgo);
    const monthRolls = rolls.filter(r => r.date >= monthStart);

    document.getElementById('prodStats').innerHTML = [
      this._card('إنتاج اليوم', Utils.formatNum(todayRolls.reduce((s, r) => s + (r.weight || 0), 0) / 1000, 2) + ' طن', `${todayRolls.length} رول`, '⚙', 'is-blue'),
      this._card('إنتاج الأسبوع', Utils.formatNum(weekRolls.reduce((s, r) => s + (r.weight || 0), 0) / 1000, 2) + ' طن', `${weekRolls.length} رول`, '📊', 'is-blue'),
      this._card('إنتاج الشهر', Utils.formatNum(monthRolls.reduce((s, r) => s + (r.weight || 0), 0) / 1000, 2) + ' طن', `${monthRolls.length} رول`, '📅', 'is-blue'),
      this._card('إجمالي وزن الرولات', Utils.formatNum(rolls.reduce((s, r) => s + (r.weight || 0), 0) / 1000, 2) + ' طن', `${rolls.length} رول`, '⚖', 'is-blue'),
      this._card('الرولات المنتجة', rolls.length, 'إجمالي', '▦', 'is-blue'),
      this._card('رولات تحت الفحص', rolls.filter(r => r.status === 'in_quality').length, 'بانتظار الجودة', '⏳', 'is-gold'),
      this._card('رولات بالمقص', rolls.filter(r => r.status === 'in_cutting').length, 'قيد القص', '✂', 'is-orange'),
      this._card('بكر تنتظر الجودة النهائية', Storage.list('coils').filter(c => ['pending', 'recheck'].includes(c.finalQuality) && !c.archived).length, 'بعد المقص', '⏳', 'is-gold'),
      this._card('التشغيلات المعتمدة', Storage.list('batches').filter(b => ['approved', 'in_production', 'completed'].includes(b.status)).length, 'تشغيلة', '⚗', 'is-green')
    ].join('');
  },

  /* ============ المخزون ============ */
  _renderInvStats() {
    const cur = Storage.obj('settings').currency || 'ج.م';
    const coils = Storage.list('coils').filter(c => !c.archived);
    const inStore = coils.filter(c => ['available', 'reserved', 'needs_review', 'quality_hold', 'preparing'].includes(c.status));
    const available = coils.filter(c => c.status === 'available' && (c.weight || 0) > 0);
    const storeValue = inStore.reduce((s, c) => s + (c.unitCost || 0), 0);

    /* أرصدة المواد حسب الفئة */
    const mats = Storage.list('materials').filter(m => !m.archived);
    const balByCat = { dash: 0, carton: 0, additive: 0 };
    let matValue = 0;
    mats.forEach(m => {
      const bal = DB.materialBalance(m.id);
      if (balByCat[m.category] !== undefined) balByCat[m.category] += bal.balance;
      matValue += bal.value;
    });

    document.getElementById('invStats').innerHTML = [
      this._card('البكر المتاحة', available.length, `${Utils.formatNum(available.reduce((s, c) => s + (c.weight || 0), 0) / 1000, 2)} طن`, '✓', 'is-green'),
      this._card('إجمالي وزن البكر بالمخزن', Utils.formatNum(inStore.reduce((s, c) => s + (c.weight || 0), 0) / 1000, 2) + ' طن', `${inStore.length} بكرة`, '▦', 'is-blue'),
      this._card('رصيد الدشت', Utils.formatNum(balByCat.dash), 'كجم / وحدة', '▤', 'is-blue'),
      this._card('رصيد الكرتون', Utils.formatNum(balByCat.carton), 'وحدة', '▦', 'is-blue'),
      this._card('رصيد الخامات', Utils.formatNum(balByCat.additive), 'وحدة', '⚗', 'is-blue'),
      this._card('قيمة مخزون المواد', Utils.money(matValue, 0), cur, 'Σ', 'is-gold'),
      this._card('قيمة مخزون البكر', Utils.money(storeValue, 0), cur, 'Σ', 'is-gold'),
      this._card('إجمالي قيمة المخزون', Utils.money(matValue + storeValue, 0), cur, 'Σ', 'is-green')
    ].join('');
  },

  /* ============ المبيعات ============ */
  _renderSalesStats() {
    const cur = Storage.obj('settings').currency || 'ج.م';
    const invoices = Storage.list('invoices').filter(i => i.status === 'approved');
    const totalSales = invoices.reduce((s, i) => s + (i.total || 0), 0);
    const collected = invoices.reduce((s, i) => s + (i.paid || 0), 0);
    const receivables = totalSales - collected;
    const openOrders = Storage.list('salesOrders').filter(o => o.status === 'open').length;
    const reservedCoils = Storage.list('coils').filter(c => !c.archived && c.status === 'reserved').length;
    const loadedCoils = Storage.list('coils').filter(c => !c.archived && c.status === 'loaded').length;

    document.getElementById('salesStats').innerHTML = [
      this._card('إجمالي المبيعات', Utils.money(totalSales, 0), `${invoices.length} فاتورة`, '$', 'is-green'),
      this._card('عدد الفواتير', invoices.length, 'معتمدة', '📄', 'is-blue'),
      this._card('الطلبات المفتوحة', openOrders, 'طلب بيع', '📋', 'is-blue'),
      this._card('البكر المحجوزة', reservedCoils, 'على فواتير/عملاء', '$', 'is-gold'),
      this._card('البكر المحملة', loadedCoils, 'في الطريق', '🚚', 'is-orange'),
      this._card('المبالغ المحصلة', Utils.money(collected, 0), cur, '↓', 'is-green'),
      this._card('المديونيات (ذمم العملاء)', Utils.money(receivables, 0), 'مستحق التحصيل', '!', 'is-red')
    ].join('');
  },

  /* ============ المالية ============ */
  _renderFinStats() {
    const cur = Storage.obj('settings').currency || 'ج.م';
    /* المصروفات المسجلة */
    const expenses = Storage.list('expenses').filter(e => e.status !== 'cancelled').reduce((s, e) => s + (e.amount || 0), 0);
    /* تكلفة الإنتاج (تشغيلات مكتملة وفي الإنتاج) */
    const batches = Storage.list('batches').filter(b => !['draft', 'cancelled'].includes(b.status));
    const prodCost = batches.reduce((s, b) => s + (DB.batchCost(b.id)?.total || 0), 0);
    const prodWeight = batches.reduce((s, b) => s + (DB.batchCost(b.id)?.producedWeight || 0), 0);
    const costPerTon = prodWeight > 0 ? prodCost / (prodWeight / 1000) : 0;
    /* مجمل الربح من الفواتير المعتمدة */
    const invoices = Storage.list('invoices').filter(i => i.status === 'approved');
    const netSales = invoices.reduce((s, i) => s + ((i.total || 0) - (i.vat || 0)), 0);
    const cogs = invoices.reduce((s, i) => s + (i.cogs || 0), 0);
    const grossProfit = netSales - cogs;
    /* صافي الربح من القيود */
    let revenue = 0, expTotal = 0;
    Storage.list('accounts').filter(a => !a.isGroup && a.type === 'revenue').forEach(a => {
      const bal = DB.Journal.accountBalance(a.code);
      revenue += a.code === '4200' ? -bal.balance : bal.credit - bal.debit;
    });
    Storage.list('accounts').filter(a => !a.isGroup && a.type === 'expense').forEach(a => {
      expTotal += DB.Journal.accountBalance(a.code).balance;
    });
    const netProfit = revenue - expTotal;
    const treasury = Storage.list('treasuries').reduce((s, t) => s + DB.Treasury.balance(t.id), 0);

    document.getElementById('finStats').innerHTML = [
      this._card('إجمالي المصروفات المسجلة', Utils.money(expenses, 0), cur, '↓', 'is-red'),
      this._card('تكلفة الإنتاج (تشغيلات)', Utils.money(prodCost, 0), `${Utils.formatNum(prodWeight / 1000, 2)} طن`, '⚗', 'is-blue'),
      this._card('تكلفة الطن', Utils.money(costPerTon, 0), cur, '%', 'is-gold'),
      this._card('مجمل الربح (المبيعات - COGS)', Utils.money(grossProfit, 0), cur, '↑', grossProfit >= 0 ? 'is-green' : 'is-red'),
      this._card('صافي الربح (دفتر الأستاذ)', Utils.money(netProfit, 0), cur, 'Σ', netProfit >= 0 ? 'is-green' : 'is-red'),
      this._card('رصيد الخزائن', Utils.money(treasury, 0), `${Storage.list('treasuries').length} خزينة`, '💰', 'is-green')
    ].join('');
  },

  _renderCharts() {
    /* رسم الإنتاج آخر 7 أيام بالوزن */
    const prodChart = document.getElementById('prodChart');
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${day}`;
      const weight = Storage.list('rolls').filter(r => r.date === dateStr && !r.archived).reduce((s, r) => s + (r.weight || 0), 0);
      days.push({ label: d.toLocaleDateString('ar-EG', { weekday: 'short' }), value: Math.round(weight) });
    }
    const maxProd = Math.max(...days.map(d => d.value), 1);
    prodChart.innerHTML = days.map(d => {
      const height = (d.value / maxProd) * 100;
      return `<div class="bar-col">
        <div class="bar" style="height:${height}%">
          <span class="bar-value">${d.value}</span>
        </div>
        <div class="bar-label">${d.label}</div>
      </div>`;
    }).join('');

    /* رسم مقبولة vs مرفوضة */
    const qc = document.getElementById('qualityChart');
    const tests = Storage.list('qualityTests');
    const passed = tests.filter(t => t.overallPass).length;
    const failed = tests.filter(t => t.overallPass === false).length;
    const maxQ = Math.max(passed, failed, 1);
    qc.innerHTML = `
      <div class="bar-col">
        <div class="bar is-green" style="height:${(passed/maxQ)*100}%">
          <span class="bar-value">${passed}</span>
        </div>
        <div class="bar-label">مقبولة</div>
      </div>
      <div class="bar-col">
        <div class="bar is-red" style="height:${(failed/maxQ)*100}%">
          <span class="bar-value">${failed}</span>
        </div>
        <div class="bar-label">مرفوضة</div>
      </div>
    `;

    /* رسم أكثر المشاكل تكراراً */
    const problemsChart = document.getElementById('problemsChart');
    const coils = Storage.list('coils').filter(c => c.problemId && c.problemId !== 'p_none');
    const counts = {};
    coils.forEach(c => {
      const name = c.problemName || 'غير محدد';
      counts[name] = (counts[name] || 0) + 1;
    });
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const maxCount = sorted.length ? sorted[0][1] : 1;
    if (!sorted.length) {
      problemsChart.innerHTML = '<div class="empty-state" style="padding:20px"><p>لا توجد مشاكل مسجلة</p></div>';
    } else {
      problemsChart.innerHTML = sorted.map(([name, count]) => `
        <div class="hbar-row">
          <div class="hbar-label">${Utils.esc(name)}</div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${(count/maxCount)*100}%"></div></div>
          <div class="hbar-value">${count}</div>
        </div>
      `).join('');
    }
  },

  _renderRecentActivity() {
    const logs = Audit.list().slice(0, 8);
    const container = document.getElementById('recentActivity');
    if (!logs.length) {
      container.innerHTML = '<div class="empty-state"><p>لا توجد عمليات حديثة</p></div>';
      return;
    }
    container.innerHTML = '<ul style="padding:8px 0">' + logs.map(l => `
      <li style="padding:8px 20px;border-bottom:1px solid var(--c-gray-100);font-size:12px">
        <div class="fw-600">${Utils.esc(Audit.formatEntry(l))}</div>
        <div class="text-muted" style="font-size:11px">${Utils.esc(l.user)} • ${Utils.formatDate(l.date)} ${l.time}</div>
      </li>
    `).join('') + '</ul>';
  },

  _renderAlerts() {
    /* تجميع تنبيهات حقيقية من البيانات */
    const alerts = [];
    const cur = Storage.obj('settings').currency || 'ج.م';

    /* نقص مخزون المواد */
    Storage.list('materials').filter(m => !m.archived && Utils.toNum(m.minQty) > 0).forEach(m => {
      const bal = DB.materialBalance(m.id);
      if (bal.balance <= Utils.toNum(m.minQty)) {
        alerts.push({ cls: 'alert-danger', icon: '!', title: `نقص مخزون: ${m.name}`, msg: `الرصيد ${Utils.formatNum(bal.balance)} ${m.unit} ≤ الحد الأدنى ${Utils.formatNum(m.minQty)}` });
      }
    });
    /* مخزون مقاسات منخفض */
    const threshold = Storage.obj('settings').lowStockThreshold || 10;
    const bySize = {};
    Storage.list('coils').filter(c => !c.archived && c.status === 'available').forEach(c => {
      bySize[c.size] = (bySize[c.size] || 0) + 1;
    });
    Object.entries(bySize).forEach(([size, n]) => {
      if (n < threshold) alerts.push({ cls: 'alert-warning', icon: '!', title: `مخزون منخفض مقاس ${size}`, msg: `${n} بكرة فقط متاحة` });
    });
    /* رولات تنتظر الجودة */
    const waitQ = Storage.list('rolls').filter(r => r.status === 'in_quality' && !r.archived).length;
    if (waitQ) alerts.push({ cls: 'alert-warning', icon: '⏳', title: 'رولات تنتظر الجودة', msg: `${waitQ} رول لم يُحسم قرار جودته` });
    /* بكر تنتظر الجودة النهائية */
    const waitFinal = Storage.list('coils').filter(c => !c.archived && ['pending', 'recheck'].includes(c.finalQuality)).length;
    if (waitFinal) alerts.push({ cls: 'alert-warning', icon: '⏳', title: 'بكر تنتظر الجودة النهائية', msg: `${waitFinal} بكرة من المقص بحاجة لفحص` });
    /* بكر تحتاج مراجعة */
    const needReview = Storage.list('coils').filter(c => c.status === 'needs_review').length;
    if (needReview) alerts.push({ cls: 'alert-warning', icon: '↻', title: 'بكر تحتاج مراجعة', msg: `${needReview} طلب مراجعة جودة معلق` });
    /* بكر تنتظر الاستلام (من القص) بدون فحص نهائي + أوامر تجهيز */
    const preparing = Storage.list('coils').filter(c => c.status === 'preparing').length;
    if (preparing) alerts.push({ cls: 'alert-info', icon: '⚙', title: 'بكر جاري تجهيزها', msg: `${preparing} بكرة في أوامر تحميل قيد التجهيز` });
    /* فواتير غير مسددة */
    const unpaid = Storage.list('invoices').filter(i => i.status === 'approved' && Utils.toNum(i.total) - Utils.toNum(i.paid || 0) > 0);
    if (unpaid.length) alerts.push({ cls: 'alert-danger', icon: '$', title: 'فواتير غير مسددة', msg: `${unpaid.length} فاتورة بمتبقٍ ${Utils.money(unpaid.reduce((s, i) => s + Utils.toNum(i.total) - Utils.toNum(i.paid || 0), 0))} ${cur}` });
    /* مستحقات موردين */
    const supDue = Storage.list('suppliers').reduce((s, sup) => s + DB.supplierBalance(sup.id), 0);
    if (supDue > 0) alerts.push({ cls: 'alert-warning', icon: '▣', title: 'مستحقات الموردين', msg: `إجمالي ${Utils.money(supDue)} ${cur}` });
    /* مواعيد التحصيل: فواتير أقدم من 30 يوم وغير مسددة */
    const old30 = Storage.list('invoices').filter(i => {
      if (i.status !== 'approved') return false;
      const rem = Utils.toNum(i.total) - Utils.toNum(i.paid || 0);
      if (rem <= 0) return false;
      const days = Utils.hoursBetween(i.date + 'T12:00', Utils.nowDateTime()) / 24;
      return days >= 30;
    });
    if (old30.length) alerts.push({ cls: 'alert-danger', icon: '📅', title: 'مواعيد تحصيل متأخرة', msg: `${old30.length} فاتورة تجاوزت 30 يوماً بدون تحصيل كامل` });

    const container = document.getElementById('dashboardAlerts');
    if (!alerts.length) {
      container.innerHTML = '<div class="empty-state"><div class="empty-icon">✓</div><p>لا توجد تنبيهات - كل شيء تحت السيطرة</p></div>';
      return;
    }
    container.innerHTML = alerts.slice(0, 8).map(a => `
      <div class="alert ${a.cls}">
        <div>${a.icon}</div>
        <div>
          <div class="fw-600">${Utils.esc(a.title)}</div>
          <div style="font-size:12px">${Utils.esc(a.msg)}</div>
        </div>
      </div>
    `).join('');
  },

  _renderShiftStats() {
    const shift = Utils.getShift12();
    document.getElementById('shiftInfo').textContent = `وردية ${shift.label} (${Utils.formatDate(shift.start.toISOString())})`;

    const startISO = shift.start.toISOString();
    const endISO = shift.end.toISOString();
    const shiftRolls = Storage.list('rolls').filter(r => {
      const d = new Date(`${r.date}T${r.time}:00`).toISOString();
      return d >= startISO && d <= endISO && !r.archived;
    });
    const shiftCoils = Storage.list('coils').filter(c => {
      const d = new Date(c.createdAt).toISOString();
      return d >= startISO && d <= endISO && !c.archived;
    });
    const shiftSales = Storage.list('sales').filter(s => {
      const d = new Date(`${s.date}T${s.time}:00`).toISOString();
      return d >= startISO && d <= endISO;
    });

    document.getElementById('shiftStats').innerHTML = `
      <div class="grid-3">
        <div class="stat-card">
          <div class="stat-label">رولات الوردية</div>
          <div class="stat-value">${shiftRolls.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">بكر منتجة</div>
          <div class="stat-value">${shiftCoils.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">تم صرفها</div>
          <div class="stat-value">${shiftSales.length}</div>
        </div>
      </div>
      <div class="text-muted mt-2" style="font-size:11px">
        بداية الوردية: ${Utils.formatDateAr(startISO.slice(0,10))} ${shift.start.toTimeString().slice(0,5)} -
        نهايتها: ${Utils.formatDateAr(endISO.slice(0,10))} ${shift.end.toTimeString().slice(0,5)}
      </div>
    `;
  }
};
