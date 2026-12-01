/* ============================================
   utils.js - أدوات مساعدة عامة
   ============================================ */

const Utils = {
  /* توليد معرّف فريد */
  uid(prefix = '') {
    const ts = Date.now().toString(36);
    const rand = Math.random().toString(36).slice(2, 8);
    return prefix ? `${prefix}_${ts}${rand}` : `${ts}${rand}`;
  },

  /* تنسيق التاريخ YYYY-MM-DD */
  today() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  },

  /* تنسيق الوقت HH:MM */
  now() {
    const d = new Date();
    const h = String(d.getHours()).padStart(2, '0');
    const m = String(d.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  },

  /* التاريخ والوقت معاً */
  nowDateTime() {
    return `${this.today()} ${this.now()}`;
  },

  /* تنسيق التاريخ للعرض العربي */
  formatDate(dateStr) {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    } catch { return dateStr; }
  },

  /* تنسيق التاريخ بالعربية */
  formatDateAr(dateStr) {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
        'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
      return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
    } catch { return dateStr; }
  },

  /* فرق بالساعات بين تاريخين */
  hoursBetween(d1, d2) {
    const diff = Math.abs(new Date(d2) - new Date(d1));
    return diff / (1000 * 60 * 60);
  },

  /* تحويل نص تاريخ لـ ISO */
  toISO(dateStr, timeStr = '00:00') {
    if (!dateStr) return '';
    return new Date(`${dateStr}T${timeStr}:00`).toISOString();
  },

  /* تنسيق رقم */
  formatNum(n, decimals = 0) {
    if (n === null || n === undefined || isNaN(n)) return '0';
    return Number(n).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  },

  /* التحقق من قيمة رقمية */
  isNum(v) {
    return !isNaN(parseFloat(v)) && isFinite(v);
  },

  /* تحويل نص لرقم */
  toNum(v, def = 0) {
    const n = parseFloat(v);
    return isNaN(n) ? def : n;
  },

  /* هل القيمة ضمن النطاق؟ */
  inRange(val, min, max) {
    const v = parseFloat(val);
    if (isNaN(v)) return false;
    if (min !== null && min !== '' && !isNaN(parseFloat(min)) && v < parseFloat(min)) return false;
    if (max !== null && max !== '' && !isNaN(parseFloat(max)) && v > parseFloat(max)) return false;
    return true;
  },

  /* ترميز HTML للأمان */
  esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  /* قص النص */
  truncate(str, len = 50) {
    if (!str) return '';
    return str.length > len ? str.slice(0, len) + '…' : str;
  },

  /* هل اليوم ضمن آخر 24 ساعة؟ */
  isLast24h(dateStr) {
    if (!dateStr) return false;
    const past = new Date(dateStr);
    const now = new Date();
    return (now - past) <= 24 * 60 * 60 * 1000;
  },

  /* هل ضمن اليوم الحالي؟ */
  isToday(dateStr) {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    const t = new Date();
    return d.getDate() === t.getDate() &&
           d.getMonth() === t.getMonth() &&
           d.getFullYear() === t.getFullYear();
  },

  /* بداية يوم العمل (القابلة للتعديل) */
  workDayStart() {
    const settings = Storage.get('settings') || {};
    return settings.workDayStart || '08:00';
  },

  /* حساب فترة 12 ساعة (صباحية/مسائية) للتاريخ المعطى */
  getShift12(date = new Date()) {
    const [startH, startM] = this.workDayStart().split(':').map(Number);
    const start = new Date(date);
    start.setHours(startH, startM, 0, 0);
    if (date < start) {
      // قبل بداية اليوم = فترة أمس المسائية
      const dayStart = new Date(start);
      dayStart.setDate(dayStart.getDate() - 1);
      return {
        label: 'مسائية (ليلية)',
        start: dayStart,
        end: start,
        period: 'night'
      };
    }
    const midEnd = new Date(start);
    midEnd.setHours(midEnd.getHours() + 12);
    if (date < midEnd) {
      return {
        label: 'صباحية',
        start: start,
        end: midEnd,
        period: 'day'
      };
    }
    const nextStart = new Date(start);
    nextStart.setDate(nextStart.getDate() + 1);
    return {
      label: 'مسائية (ليلية)',
      start: midEnd,
      end: nextStart,
      period: 'night'
    };
  },

  /* فلترة ضمن فترة */
  inPeriod(dateStr, startISO, endISO) {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    if (startISO && d < new Date(startISO)) return false;
    if (endISO && d > new Date(endISO)) return false;
    return true;
  },

  /* حساب آخر X ساعة */
  lastXHours(h) {
    const end = new Date();
    const start = new Date(end.getTime() - h * 60 * 60 * 1000);
    return { start, end };
  },

  /* آخر X يوم */
  lastXDays(d) {
    const end = new Date();
    const start = new Date(end.getTime() - d * 24 * 60 * 60 * 1000);
    return { start, end };
  },

  /* اسم الوردية بناءً على الوقت */
  getShiftName(time) {
    const t = time || this.now();
    const h = parseInt(t.split(':')[0]);
    if (h >= 8 && h < 20) return 'صباحية';
    return 'مسائية';
  },

  /* CSV Escape */
  csvEscape(val) {
    if (val === null || val === undefined) return '';
    const s = String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  },

  /* تنزيل ملف */
  download(filename, content, type = 'text/plain') {
    const blob = new Blob([content], { type: type + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  /* تنزيل ملف ثنائي (Blob مباشرة) — XLSX, ZIP, إلخ */
  downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 100);
  },

  /* تحويل Array إلى CSV */
  arrayToCSV(rows, headers) {
    const lines = [];
    if (headers) lines.push(headers.map(this.csvEscape).join(','));
    rows.forEach(row => {
      const arr = Array.isArray(row) ? row : headers.map(h => row[h] || '');
      lines.push(arr.map(v => this.csvEscape(v)).join(','));
    });
    return '\ufeff' + lines.join('\n'); // BOM for Excel
  },

  /* توليد ملف XLSX من جدول واحد (headers + rows)
     يعتمد على مكتبة SheetJS (XLSX) المحمّلة في lib/xlsx.full.min.js
     ترجع Blob جاهزة للتنزيل */
  aoaToXlsxBlob(headers, rows, sheetName = 'Sheet1') {
    if (typeof XLSX === 'undefined') {
      throw new Error('مكتبة XLSX غير محمّلة');
    }
    const aoa = [headers, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = headers.map(() => ({ wch: 18 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName.substring(0, 31)); /* اسم الورقة ≤ 31 حرف */
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  },

  /* توليد ملف XLSX بأوراق متعددة (workbook)
     sheets: [{ name, headers, rows }]
     ترجع Blob جاهزة */
  multiSheetXlsxBlob(sheets) {
    if (typeof XLSX === 'undefined') {
      throw new Error('مكتبة XLSX غير محمّلة');
    }
    const wb = XLSX.utils.book_new();
    sheets.forEach(s => {
      const aoa = [s.headers, ...s.rows];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = s.headers.map(() => ({ wch: 18 }));
      const name = (s.name || 'Sheet').substring(0, 31);
      XLSX.utils.book_append_sheet(wb, ws, name);
    });
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  },

  /* debounce */
  debounce(fn, wait = 300) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  },

  /* خريطة الورديات */
  SHIFTS: ['صباحية', 'مسائية'],

  /* أنواع البكر */
  COIL_TYPES: ['فلوت', 'تست معالج'],

  /* درجات الخطورة */
  SEVERITIES: [
    { value: 'low', label: 'منخفضة', color: 'badge-green' },
    { value: 'medium', label: 'متوسطة', color: 'badge-gold' },
    { value: 'high', label: 'عالية', color: 'badge-red' }
  ],

  /* حالات البكرة */
  COIL_STATUS: {
    available: { label: 'متاحة', badge: 'badge-green' },
    reserved: { label: 'محجوزة', badge: 'badge-blue' },
    preparing: { label: 'جاري تجهيزها', badge: 'badge-orange' },
    dispatched: { label: 'مصروفة', badge: 'badge-gold' },
    rejected: { label: 'مرفوضة', badge: 'badge-red' },
    quality_hold: { label: 'محجوزة للجودة', badge: 'badge-orange' },
    needs_review: { label: 'تحتاج مراجعة', badge: 'badge-gold' },
    loaded: { label: 'تم تحميلها', badge: 'badge-gray' },
    archived: { label: 'مؤرشفة', badge: 'badge-gray' }
  },

  /* حالات الرول */
  ROLL_STATUS: {
    new: { label: 'جديد', badge: 'badge-blue' },
    in_quality: { label: 'بالجودة', badge: 'badge-gold' },
    approved: { label: 'معتمد من الجودة', badge: 'badge-green' },
    rejected: { label: 'مرفوض', badge: 'badge-red' },
    in_cutting: { label: 'بالمقص', badge: 'badge-orange' },
    cut: { label: 'تم قصه', badge: 'badge-green' },
    archived: { label: 'مؤرشف', badge: 'badge-gray' }
  },

  /* تنسيق مالي */
  money(n, decimals = 2) {
    if (n === null || n === undefined || isNaN(n)) return '0';
    return Number(n).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  },

  /* حماية من النقر المزدوج - ينفذ الدالة مرة واحدة حتى تنتهي */
  once(fn) {
    let running = false;
    return function (...args) {
      if (running) {
        Toast.warning('انتظر', 'جاري تنفيذ العملية بالفعل...');
        return;
      }
      running = true;
      try {
        const r = fn.apply(this, args);
        if (r && typeof r.finally === 'function') {
          r.finally(() => { running = false; });
        } else {
          running = false;
        }
      } catch (e) {
        running = false;
        throw e;
      }
    };
  },

  /* الأدوار (12 دور) */
  ROLES: {
    admin: { label: 'مدير النظام', icon: '★' },
    dash_officer: { label: 'مسؤول الدشت', icon: '▤' },
    materials_officer: { label: 'مسؤول الكرتون والخامات', icon: '▦' },
    preparation_officer: { label: 'مسؤول التحضيرات', icon: '⚗' },
    production_officer: { label: 'مسؤول الإنتاج', icon: '⚙' },
    quality_manager: { label: 'مسؤول الجودة', icon: '✓' },
    cutting_officer: { label: 'مسؤول المقص', icon: '✂' },
    storekeeper: { label: 'أمين المخزن', icon: '▦' },
    accountant: { label: 'المحاسب', icon: 'Σ' },
    sales_officer: { label: 'مسؤول المبيعات', icon: '$' },
    loading_officer: { label: 'مسؤول التحميل', icon: '⇨' },
    viewer: { label: 'مراقب (قراءة فقط)', icon: '◉' }
  },

  /* صلاحيات كل دور (مسارات) */
  PERMISSIONS: {
    admin: ['dashboard','dash','materials','preparation','production','quality','cutting','inventory','trace','customers','sales','loading','companies','purchases','finance','reports','search','notifications','users','settings'],
    dash_officer: ['dashboard','dash','preparation','reports','search','notifications'],
    materials_officer: ['dashboard','materials','preparation','purchases','reports','search','notifications'],
    preparation_officer: ['dashboard','preparation','dash','materials','production','reports','search','notifications'],
    production_officer: ['dashboard','production','preparation','cutting','trace','reports','search','notifications'],
    quality_manager: ['dashboard','production','quality','cutting','inventory','trace','reports','search','notifications'],
    cutting_officer: ['dashboard','cutting','production','quality','inventory','trace','reports','search','notifications'],
    storekeeper: ['dashboard','inventory','trace','reports','search','notifications'],
    accountant: ['dashboard','inventory','finance','purchases','customers','reports','search','notifications','trace'],
    sales_officer: ['dashboard','customers','sales','loading','companies','trace','reports','search','notifications'],
    loading_officer: ['dashboard','loading','sales','trace','reports','search','notifications'],
    viewer: ['dashboard','reports','search','notifications','trace']
  },

  /* قائمة المشاكل الافتراضية */
  DEFAULT_PROBLEMS: [
    { id: 'p_none', name: 'لا توجد مشكلة', severity: 'low' },
    { id: 'p_extra_joints', name: 'زيادة وصلات', severity: 'medium' },
    { id: 'p_less_joints', name: 'نقص وصلات', severity: 'low' },
    { id: 'p_cut', name: 'قطع', severity: 'high' },
    { id: 'p_wrinkle', name: 'تجعيدة', severity: 'medium' },
    { id: 'p_gram_diff', name: 'اختلاف جرام', severity: 'medium' },
    { id: 'p_size_diff', name: 'اختلاف مقاس', severity: 'medium' },
    { id: 'p_moisture', name: 'رطوبة', severity: 'medium' },
    { id: 'p_surface', name: 'عيب سطح', severity: 'high' },
    { id: 'p_telescope', name: 'تلسكوب', severity: 'high' },
    { id: 'p_wrap', name: 'مشكلة لف', severity: 'medium' },
    { id: 'p_other', name: 'مشكلة أخرى', severity: 'medium' }
  ]
};
