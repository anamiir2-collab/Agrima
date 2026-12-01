/* =========================================================================
   table-filters.js — فلترة وترتيب بأسلوب Excel لجميع الجداول
   -------------------------------------------------------------------------
   المكوّن الموحّد القابل لإعادة الاستخدام (يُفعّل على أي جدول .data-table):
   • ترتيب تصاعدي / تنازلي لكل عمود — رقمي للمقاسات والجرامات والأعداد
     (50 ← 60 ← 70 ← 80 ← 100 ← 120) وليس أبجديًا.
   • بحث داخل العمود.
   • فلترة حسب القيمة (قائمة مربعات اختيار بعدد كل قيمة).
   • مسح فلتر العمود ومسح كل الفلاتر (زر «مسح الفلاتر» العام موجود في كل
     شاشة ويستدعي clearAll).
   • مؤشر حالة الفلتر النشط على رأس العمود (قمع ملوّن + اتجاه الترتيب).
   • الجمع بين أكثر من فلتر وترتيب في آنٍ واحد.
   • لا تعدّل البيانات الأصلية إطلاقًا — تعمل على نسخة العرض فقط.

   وضعان:
   1) DOM: يعمل على صفوف الجدول المعروض نفسها (إخفاء/إظهار وإعادة ترتيب)
      — للجداول المعروضة كاملة (الرصيد الحالي، الحجوزات اليومية، العملاء)
      مع إعادة حساب الإجماليات عبر onTotals.
   2) remote (بيانات): للجداول المقسّمة صفحات (السجلات/الأذون/الرولات) —
      المكوّن يبني القوائم ويحفظ الحالة فقط ويستدعي onApply(state, sort)،
      والوحدة تُطبّق الفلترة على كامل البيانات ثم تعيد رسم جدولها وتستدعي
      rebind(table) لإعادة تزيين الرؤوس بنفس الحالة.
   ========================================================================= */
(function (global) {
  'use strict';

  const APP_LINK = 'https://anamiir2-collab.github.io/Agrima/';

  /* أيقونة القمع الشبيهة بأيقونة Excel (SVG خطي صغير) */
  function funnelSvg(active) {
    return '<svg viewBox="0 0 24 24" width="13" height="13" fill="' + (active ? 'currentColor' : 'none')
      + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
      + '<path d="M3 5h18l-7 8v5.5L10 21v-8L3 5z"/></svg>';
  }

  /* تحويل نص خلية إلى رقم (يتقبل فواصل الآلاف والفراغات) */
  function cellNumber(text) {
    const t = String(text == null ? '' : text).replace(/[\s,\u060C]/g, '').replace(/[^\d.\-]/g, '');
    if (t === '' || t === '-' || t === '.') return NaN;
    return Number(t);
  }
  /* هل قيم العمود كلها رقمية؟ (المقاسات والجرامات تُرتب رقميًا لا أبجديًا) */
  function columnIsNumeric(values) {
    let sawNumber = false;
    for (const c of values || []) {
      const v = String(c || '').trim();
      if (v === '' || v === '—' || v === '-') continue;
      if (Number.isFinite(cellNumber(v))) { sawNumber = true; continue; }
      return false;
    }
    return sawNumber;
  }
  /* مقارنة قيمتين بترتيب رقمي عند الإمكان */
  function compareValues(a, b, numeric, dir) {
    if (numeric) {
      const na = cellNumber(a), nb = cellNumber(b);
      const va = Number.isFinite(na) ? na : Infinity, vb = Number.isFinite(nb) ? nb : Infinity;
      if (va !== vb) return (va - vb) * dir;
      if (a === '' && b !== '') return 1;
      if (b === '' && a !== '') return -1;
      return a.localeCompare(b, 'ar') * dir;
    }
    return String(a).localeCompare(String(b), 'ar') * dir;
  }

  const L = {
    ar: {
      asc: 'ترتيب تصاعدي', desc: 'ترتيب تنازلي', search: 'بحث داخل العمود…',
      clearCol: 'مسح فلتر هذا العمود', all: '(الكل)',
    },
    en: {
      asc: 'Sort ascending', desc: 'Sort descending', search: 'Search in column…',
      clearCol: 'Clear this filter', all: '(All)',
    },
  };
  const langAr = () => (!global.UI || typeof global.UI.getLang !== 'function') || global.UI.getLang() === 'ar';

  /**
   * تفعيل الفلترة على جدول.
   * @param {Object} opts
   *   table     عنصر الجدول أو محدد CSS داخل host
   *   host      الجذر الذي يُبحث فيه عن الجدول (اختياري)
   *   skipCols  فهارس أعمدة تُستثنى (مثل عمود الإجراءات)
   *   numericCols فهارس أعمدة تُفرض فيها المقارنة الرقمية (اختياري)
   *   onTotals(visibleTrs)  DOM فقط: إعادة حساب صف الإجماليات
   *   remote + getValues(colIdx) + onApply(state, sort, api):
   *     وضع البيانات — الوحدة تطبق الفلترة على كل البيانات ثم rebind(table).
   * @returns واجهة { apply, clearAll, destroy, refresh, rebind, state, sort, visibleRows, cellNumber }
   */
  function attach(opts) {
    const hostEl = opts.host || document;
    let table = typeof opts.table === 'string' ? hostEl.querySelector(opts.table) : opts.table;
    if (!table || !table.tHead) return null;
    const lang = langAr() ? L.ar : L.en;
    const skip = new Set(opts.skipCols || []);
    const numericForced = new Set(opts.numericCols || []);
    let headers = [...table.tHead.rows[0].cells];
    const state = new Map(); /* colIdx → { search, values:Set|null } */
    const sortState = { col: -1, dir: 1 };
    const menus = [];
    const remote = !!opts.remote;

    const visibleRows = () => [...table.tBodies[0].rows]
      .filter((tr) => !tr.classList.contains('filtered-out') && !tr.hasAttribute('hidden'));

    function cellText(tr, i) {
      const td = tr.cells[i];
      return td ? td.textContent.trim() : '';
    }

    function distinctValues(colIdx) {
      const seen = new Map();
      for (const tr of visibleRows()) {
        const v = cellText(tr, colIdx);
        if (!seen.has(v)) seen.set(v, 1); else seen.set(v, seen.get(v) + 1);
      }
      return [...seen.entries()];
    }

    function valuesOf(colIdx) {
      if (opts.getValues) return opts.getValues(colIdx) || [];
      return distinctValues(colIdx);
    }

    function isNumericCol(colIdx) {
      if (numericForced.has(colIdx)) return true;
      return columnIsNumeric(valuesOf(colIdx).map((x) => x[0]));
    }

    function buildMenu(colIdx) {
      const numeric = isNumericCol(colIdx);
      const values = valuesOf(colIdx).slice().sort((a, b) => compareValues(a[0], b[0], numeric, 1));
      const st = state.get(colIdx);
      const included = st && st.values ? st.values : null;
      const searchVal = st ? st.search : '';
      const node = document.createElement('div');
      node.className = 'tblf-menu';
      node.innerHTML =
        '<div class="tblf-sort-row">'
        + '<button type="button" data-sort="asc">↑ ' + lang.asc + '</button>'
        + '<button type="button" data-sort="desc">↓ ' + lang.desc + '</button>'
        + '</div>'
        + '<input type="text" class="tblf-search" placeholder="' + lang.search + '" value="' + String(searchVal).replace(/"/g, '&quot;') + '">'
        + '<div class="tblf-values">'
        + (values.length ? values.map(([v, n]) => {
          const checked = included ? included.has(v) : true;
          const label = v === '' ? lang.all : v;
          return '<label class="tblf-value"><input type="checkbox" value="' + String(v).replace(/"/g, '&quot;') + '" ' + (checked ? 'checked' : '') + '>'
            + '<span dir="auto">' + String(label).replace(/</g, '&lt;') + '</span><small>(' + n + ')</small></label>';
        }).join('') : '<div class="tblf-empty">—</div>')
        + '</div>'
        + '<div class="tblf-foot">'
        + '<button type="button" data-clear-col class="tblf-link">' + lang.clearCol + '</button>'
        + '<button type="button" data-apply-col class="tblf-ok">✓</button>'
        + '</div>';

      node.querySelectorAll('[data-sort]').forEach((b) => b.addEventListener('click', () => {
        sortState.col = colIdx;
        sortState.dir = b.dataset.sort === 'asc' ? 1 : -1;
        apply();
        closeMenus();
      }));
      const searchIn = node.querySelector('.tblf-search');
      searchIn.addEventListener('input', () => {
        const s = state.get(colIdx) || {};
        s.search = searchIn.value.trim().toLowerCase();
        state.set(colIdx, s);
        apply();
      });
      node.querySelectorAll('.tblf-value input').forEach((cb) => cb.addEventListener('change', () => {
        const s = state.get(colIdx) || {};
        const checked = [...node.querySelectorAll('.tblf-value input:checked')].map((x) => x.value);
        const allChecked = checked.length === node.querySelectorAll('.tblf-value input').length;
        s.values = allChecked ? null : new Set(checked);
        state.set(colIdx, s);
        apply();
      }));
      node.querySelector('[data-clear-col]').addEventListener('click', () => {
        state.delete(colIdx);
        if (sortState.col === colIdx) { sortState.col = -1; }
        apply();
        closeMenus();
      });
      node.querySelector('[data-apply-col]').addEventListener('click', closeMenus);
      return node;
    }

    function closeMenus() { menus.forEach((m) => m.remove()); menus.length = 0; }
    const onDocClick = (e) => {
      if (menus.length && !e.target.closest('.tblf-menu') && !e.target.closest('.tblf-trigger')) closeMenus();
    };
    document.addEventListener('click', onDocClick);

    function decorateHeader() {
      headers.forEach((th, i) => {
        if (skip.has(i) || th.querySelector('.tblf-trigger')) return;
        th.classList.add('tblf-col');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tblf-trigger';
        btn.title = lang.asc + ' / ' + lang.desc;
        btn.setAttribute('aria-label', 'filter column ' + (i + 1));
        btn.innerHTML = funnelSvg(false);
        th.appendChild(btn);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const open = menus[0] && menus[0]._col === i;
          closeMenus();
          if (open) return;
          const menu = buildMenu(i);
          menu._col = i;
          th.appendChild(menu);
          menus.push(menu);
        });
      });
    }

    function refreshIndicators() {
      headers.forEach((th, i) => {
        const btn = th.querySelector('.tblf-trigger');
        if (!btn) return;
        const st = state.get(i);
        const filterActive = !!(st && (st.search || st.values));
        btn.classList.toggle('tblf-active', filterActive);
        btn.innerHTML = funnelSvg(filterActive);
        if (sortState.col === i) {
          btn.innerHTML += '<span class="tblf-sort-dir">' + (sortState.dir === 1 ? '↑' : '↓') + '</span>';
        }
      });
    }

    function stateCopy() {
      const out = {};
      for (const [k, v] of state) out[k] = { search: v.search || '', values: v.values ? new Set(v.values) : null };
      return out;
    }

    function apply() {
      if (remote) {
        /* وضع البيانات: الوحدة تطبق الحالة على كامل بياناتها وتعيد الرسم */
        if (typeof opts.onApply === 'function') {
          try { opts.onApply(stateCopy(), { col: sortState.col, dir: sortState.dir }, api); } catch (e) { console.error('[table-filters] onApply', e); }
        }
        refreshIndicators();
        return;
      }
      /* DOM: فلترة الصفوف المعروضة */
      [...table.tBodies[0].rows].forEach((tr) => {
        let show = true;
        for (const [colIdx, st] of state) {
          const v = cellText(tr, colIdx);
          if (st.search && !v.toLowerCase().includes(st.search)) { show = false; break; }
          if (st.values && !st.values.has(v)) { show = false; break; }
        }
        tr.classList.toggle('filtered-out', !show);
        tr.style.display = show ? '' : 'none';
      });
      /* الترتيب (رقمي للمقاسات والجرامات — لا أبجدي) */
      if (sortState.col >= 0) {
        const tbody = table.tBodies[0];
        const rows = visibleRows();
        const numeric = isNumericCol(sortState.col);
        rows.sort((a, b) => compareValues(cellText(a, sortState.col), cellText(b, sortState.col), numeric, sortState.dir));
        rows.forEach((tr) => tbody.appendChild(tr));
      }
      refreshIndicators();
      if (typeof opts.onTotals === 'function') {
        try { opts.onTotals(visibleRows(), api); } catch (e) { console.error('[table-filters] onTotals', e); }
      }
    }

    decorateHeader();

    const api = {
      apply,
      clearAll() { state.clear(); sortState.col = -1; sortState.dir = 1; closeMenus(); apply(); },
      destroy() { closeMenus(); document.removeEventListener('click', onDocClick); },
      visibleRows,
      cellNumber,
      compareValues,
      /* إعادة الحساب عند أي إعادة رسم خارجية للجدول */
      refresh() { closeMenus(); apply(); },
      /* وضع البيانات: بعد إعادة رسم الجدول تعيد تزيين الرؤوس بنفس الحالة */
      rebind(newTable) {
        table = typeof newTable === 'string' ? hostEl.querySelector(newTable) : newTable;
        if (!table || !table.tHead) return;
        headers = [...table.tHead.rows[0].cells];
        closeMenus();
        decorateHeader();
        refreshIndicators();
      },
      state: stateCopy,
      sort: () => ({ col: sortState.col, dir: sortState.dir }),
    };
    return api;
  }

  global.TBLF = { attach, cellNumber, columnIsNumeric, compareValues, APP_LINK };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.TBLF;
})(typeof window !== 'undefined' ? window : globalThis);
