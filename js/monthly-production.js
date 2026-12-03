/* =========================================================================
   monthly-production.js — Monthly production vs dispatched report
   Reads daily production reports + approved issue vouchers; never writes
   inventory, transaction, reservation, or report records.
   ========================================================================= */
(function (global) {
  'use strict';
  const App = global.App, UI = global.UI;
  const esc = UI.esc, fmt = UI.fmtNum;
  const REPORTS_KEY = 'agrima_daily_production_reports';
  const monthNow = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  };
  const readProductionReports = () => {
    try {
      const rows = JSON.parse(localStorage.getItem(REPORTS_KEY) || '[]');
      return Array.isArray(rows) ? rows : [];
    } catch (_) { return []; }
  };
  const monthBounds = (month) => ({
    from: month + '-01',
    to: month + '-' + String(new Date(Number(month.slice(0,4)), Number(month.slice(5,7)), 0).getDate()).padStart(2, '0')
  });
  const key = (...parts) => parts.map(x => String(x == null ? '' : x).trim().toLowerCase()).join('|');
  const round = n => global.CALC.round6(Number(n) || 0);
  const ton = kg => round((Number(kg) || 0) / 1000);

  function render(host) {
    host.innerHTML = `
      <div class="page-head"><h2>تقرير الإنتاج الشهري</h2>
        <div class="head-actions">
          <button class="btn btn-ghost" id="mp-excel">تصدير Excel</button>
          <button class="btn btn-primary" id="mp-print">طباعة التقرير A4</button>
        </div>
      </div>
      <div class="card mp-filter">
        <label class="field"><span>اختر الشهر</span><input type="month" id="mp-month" value="${monthNow()}"></label>
        <button class="btn btn-primary" id="mp-refresh">عرض التقرير</button>
      </div>
      <div id="mp-content"></div>`;
    let lastModel = null;
    const content = host.querySelector('#mp-content');
    const build = () => {
      const month = host.querySelector('#mp-month').value || monthNow();
      const { from, to } = monthBounds(month);
      const monthReports = readProductionReports();
      const included = [], crossMonth = [];
      monthReports.forEach(r => {
        const a = String(r.fromDate || r.date || '');
        const b = String(r.toDate || r.date || a);
        if (a >= from && b <= to) included.push(r);
        else if (a <= to && b >= from) crossMonth.push(r);
      });

      const productionMap = new Map();
      let productionTons = 0, productionBales = 0;
      included.forEach(r => {
        const q = App.productFamily(r.quality || '');
        const gsm = Number(r.gsm) || 0;
        const tons = Number(r.totalProduction) || 0;
        const bales = Number(r.totalBales) || 0;
        productionTons += tons;
        productionBales += bales;
        const k = key(q, gsm);
        if (!productionMap.has(k)) productionMap.set(k, { quality:q, gsm, tons:0, bales:0, reports:0 });
        const x = productionMap.get(k);
        x.tons += tons; x.bales += bales; x.reports++;
      });

      const vouchers = typeof App.collectIssueDocs === 'function'
        ? App.collectIssueDocs(App.state.transactions || [])
        : [];
      const shippedMap = new Map();
      let shippedKg = 0, shippedBales = 0, estimatedLines = 0;
      vouchers.filter(v => v.status === 'approved' && String(v.date || '') >= from && String(v.date || '') <= to)
        .forEach(v => {
          const lines = (v.lines || []).filter(l => (Number(l.qty) || 0) > 0);
          const raw = lines.map(l => {
            const exact = l.weightKg != null && Number.isFinite(Number(l.weightKg));
            const kg = exact ? Number(l.weightKg) : global.CALC.productWeight(l.size, l.qty, App.state.settings.weightFactor);
            return { line:l, kg:Math.max(0, kg), exact };
          });
          const rawTotal = raw.reduce((s,x)=>s+x.kg,0);
          const snapshotTotal = v.totalWeightKg != null && Number.isFinite(Number(v.totalWeightKg))
            ? Number(v.totalWeightKg) : null;
          const factor = snapshotTotal != null && rawTotal > 0 ? snapshotTotal / rawTotal : 1;
          raw.forEach(x => {
            const l = x.line, kg = x.kg * factor, qty = Number(l.qty) || 0;
            if (!x.exact && snapshotTotal == null) estimatedLines++;
            const q = App.productFamily(l.quality || '');
            const gsm = Number(l.gsm) || 0;
            const customer = App.canonicalCustomer(v.customer || '') || 'غير محدد';
            const k = key(customer, q, gsm);
            if (!shippedMap.has(k)) shippedMap.set(k,{customer,quality:q,gsm,bales:0,kg:0,estimated:false});
            const row = shippedMap.get(k);
            row.bales += qty; row.kg += kg; row.estimated = row.estimated || (!x.exact && snapshotTotal == null);
            shippedKg += kg; shippedBales += qty;
          });
        });

      const byProduct = [...productionMap.values()].sort((a,b)=>a.quality.localeCompare(b.quality,'ar')||a.gsm-b.gsm);
      const byCustomer = [...shippedMap.values()].sort((a,b)=>a.customer.localeCompare(b.customer,'ar')||a.quality.localeCompare(b.quality,'ar')||a.gsm-b.gsm);
      const prodRows = byProduct.map(x=>[x.quality,fmt(x.gsm),fmt(x.bales),fmt(x.tons,3),fmt(x.reports)]);
      const shipRows = byCustomer.map(x=>[x.customer,x.quality,fmt(x.gsm),fmt(x.bales),fmt(x.kg,2),fmt(ton(x.kg),3),x.estimated?'تقديري':'فعلي']);
      const closingTons = round(productionTons - ton(shippedKg));
      const monthLabel = new Date(Number(month.slice(0,4)),Number(month.slice(5,7))-1,1).toLocaleDateString('ar-EG',{month:'long',year:'numeric'});
      content.innerHTML = `
        <div class="mp-summary-grid">
          <div class="mp-stat"><span>إجمالي الإنتاج</span><strong>${fmt(productionTons,3)} <small>طن</small></strong><em>${fmt(productionBales)} بكرة</em></div>
          <div class="mp-stat"><span>إجمالي الصرف المعتمد</span><strong>${fmt(ton(shippedKg),3)} <small>طن</small></strong><em>${fmt(shippedBales)} بكرة · ${fmt(shippedKg,2)} كجم</em></div>
          <div class="mp-stat"><span>الفرق بين الإنتاج والصرف</span><strong>${fmt(closingTons,3)} <small>طن</small></strong><em>إنتاج الشهر − صرف الشهر</em></div>
          <div class="mp-stat"><span>نسبة الصرف إلى الإنتاج</span><strong>${productionTons>0?fmt((ton(shippedKg)/productionTons)*100,1):'0'}%</strong><em>على أساس الأوزان المسجلة</em></div>
        </div>
        <div class="card mp-section">
          <div class="mp-section-head"><h3>الإنتاج حسب الصنف والجرام</h3><span>${esc(monthLabel)}</span></div>
          <div class="table-wrap"><table><thead><tr><th>الصنف</th><th>الجرام</th><th>عدد البكر</th><th>الإنتاج (طن)</th><th>عدد التقارير</th></tr></thead>
          <tbody>${prodRows.length?prodRows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="5" class="muted">لا توجد تقارير إنتاج لهذا الشهر</td></tr>'}</tbody>
          <tfoot><tr><th colspan="2">الإجمالي</th><th>${fmt(productionBales)}</th><th>${fmt(productionTons,3)}</th><th>${fmt(included.length)}</th></tr></tfoot></table></div>
        </div>
        <div class="card mp-section">
          <div class="mp-section-head"><h3>الصرف حسب الشركة / العميل</h3><span>الأذون المعتمدة فقط</span></div>
          <div class="table-wrap"><table><thead><tr><th>الشركة / العميل</th><th>الصنف</th><th>الجرام</th><th>عدد البكر</th><th>الوزن (كجم)</th><th>الوزن (طن)</th><th>مصدر الوزن</th></tr></thead>
          <tbody>${shipRows.length?shipRows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="7" class="muted">لا توجد أذون صرف معتمدة لهذا الشهر</td></tr>'}</tbody>
          <tfoot><tr><th colspan="3">الإجمالي</th><th>${fmt(shippedBales)}</th><th>${fmt(shippedKg,2)}</th><th>${fmt(ton(shippedKg),3)}</th><th></th></tr></tfoot></table></div>
        </div>
        ${crossMonth.length?'<p class="mp-note">تنبيه: تم استبعاد '+fmt(crossMonth.length)+' تقرير إنتاج يمتد بين شهرين؛ حدّد تقريرًا داخل شهر واحد أو قسّم الفترة حتى لا تُحسب الكمية مرتين أو تُوزّع تقديريًا.</p>':''}
        ${estimatedLines?'<p class="mp-note">تنبيه: وزن '+fmt(estimatedLines)+' سطر صرف غير مسجل كوزن فعلي، لذلك تم تقديره من المقاس والعدد وفق معامل الوزن الحالي.</p>':''}
        <p class="mp-footnote">الإنتاج من تقارير الإنتاج اليومية المحفوظة. الصرف من أذون الصرف المعتمدة فقط، ولا تدخل المسودات أو الحجوزات في إجمالي الصرف.</p>`;
      lastModel = {
        title:'تقرير الإنتاج الشهري',
        subtitle:['الشهر: '+monthLabel, 'الشركة: '+App.companyName()],
        summary:['إجمالي الإنتاج: '+fmt(productionTons,3)+' طن ('+fmt(productionBales)+' بكرة)','إجمالي الصرف المعتمد: '+fmt(ton(shippedKg),3)+' طن ('+fmt(shippedBales)+' بكرة)','الفرق: '+fmt(closingTons,3)+' طن'],
        headers:['النوع','الصنف / العميل','الجرام','عدد البكر','الوزن (طن)','ملاحظات'],
        rows:[
          ...byProduct.map(x=>['إنتاج',x.quality,fmt(x.gsm),fmt(x.bales),fmt(x.tons,3),fmt(x.reports)+' تقارير']),
          ...byCustomer.map(x=>['صرف',x.customer+' — '+x.quality,fmt(x.gsm),fmt(x.bales),fmt(ton(x.kg),3),x.estimated?'وزن تقديري':'وزن فعلي'])
        ],
        totalsRow:['الإجمالي','', '',fmt(productionBales)+' إنتاج / '+fmt(shippedBales)+' صرف',fmt(productionTons,3)+' / '+fmt(ton(shippedKg),3),'طن إنتاج / طن صرف']
      };
    };
    const exportExcel = () => {
      if (!lastModel) build();
      if (lastModel) global.EXCEL.exportReportAOA(lastModel.title,lastModel.headers,lastModel.rows,lastModel.totalsRow,'تقرير_الإنتاج_الشهري');
    };
    host.querySelector('#mp-refresh').addEventListener('click',build);
    host.querySelector('#mp-month').addEventListener('change',build);
    host.querySelector('#mp-excel').addEventListener('click',exportExcel);
    host.querySelector('#mp-print').addEventListener('click',()=>{
      if (!lastModel) build();
      if (lastModel) App.printModel(lastModel);
    });
    build();
  }
  App.registerView('monthly-production', render);
})(window);
