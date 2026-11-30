/* ALTAKA-ALWATANIYAH — جسر منظومة ERP (تحقنه البوابة في صفحة ERP المخدومة من /erp/).
   ERP هو البرنامج الوحيد: يدخل الموظف باسم المستخدم وكلمة المرور، ويجد داخله:
   - قسم «العمل الميداني» (الحضور بالباركود والسيلفي، الكشف، التنفيذ، المعوقات، التقارير، الإشعارات)
     حسب صفته وصلاحياته المحددة على الحاسبة الأم — بلا دخول ثانٍ.
   - واجهة مناسبة للهاتف (قائمة جانبية منزلقة) — مع erp-mobile.css.
   - أندرويد: حفظ وفتح الملفات المنزّلة عبر جسر التطبيق، وزر الرجوع.
   - الدخول الواحد من التطبيق القديم (رمز sso لمرة واحدة) ما زال مدعوماً. */
(function () {
  'use strict';
  var NE = window.__NE = window.__NE || {};
  if (!document.querySelector('link[href^="/app/erp-mobile.css"]')) {
    var me_ = document.currentScript && document.currentScript.src || '', v_ = (/[?&]v=([\w]+)/.exec(me_) || [])[1] || String(Date.now());
    var lk = document.createElement('link'); lk.rel = 'stylesheet'; lk.href = '/app/erp-mobile.css?v=' + v_; (document.head || document.documentElement).appendChild(lk);
  }
  var parentWin = null;
  try { if (window.parent !== window && window.parent.location.origin === location.origin) parentWin = window.parent; } catch (e) {}

  /* ---------- 1) الدخول الواحد برمز sso (للتوافق) ---------- */
  var code = null;
  try { if (parentWin && parentWin.__takeErpSso) code = parentWin.__takeErpSso(); } catch (e) {}
  if (!code) {
    var m = /[#&]sso=([a-f0-9]{20,})/.exec(location.hash || '');
    if (m) { code = m[1]; try { history.replaceState(null, '', location.pathname + location.search + '#/'); } catch (e) {} }
  }
  function setVal(el, v) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function veil(on) {
    var v = document.getElementById('ne-sso-veil');
    if (on && !v) { v = document.createElement('div'); v.id = 'ne-sso-veil'; v.textContent = 'جارٍ فتح منظومة ERP…'; (document.body || document.documentElement).appendChild(v); }
    else if (!on && v) v.remove();
  }
  function trySso(n) {
    var u = document.querySelector('input[autocomplete="username"]'), p = document.querySelector('input[type="password"]');
    if (!u || !p) { if (n < 200) return setTimeout(function () { trySso(n + 1); }, 100); return veil(false); }
    setVal(u, '__sso__'); setVal(p, code); code = null;
    var f = u.closest('form');
    setTimeout(function () {
      if (f && f.requestSubmit) f.requestSubmit(); else { var b = f && f.querySelector('button[type=submit]'); if (b) b.click(); }
      setTimeout(function () { setVal(u, ''); setVal(p, ''); veil(false); }, 1500);
    }, 50);
  }
  if (code) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { veil(true); trySso(0); }); else { veil(true); trySso(0); } }

  /* ---------- 2) جلسة ERP ← جلسة العمل الميداني ---------- */
  var origPrefs = window.neLoadPrefs;
  window.neLoadPrefs = function (me, getToken) {
    NE.me = me; NE.getToken = getToken;
    try { fieldLogin(); } catch (e) {}
    return typeof origPrefs === 'function' ? origPrefs.apply(this, arguments) : undefined;
  };
  function deviceId() {
    try { var d = localStorage.getItem('ne.field.device'); if (!d) { d = 'dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('ne.field.device', d); } return d; } catch (e) { return null; }
  }
  var loginBusy = null;
  function fieldLogin(force) {
    if (NE.field && !force) return Promise.resolve(NE.field);
    if (loginBusy) return loginBusy;
    var tok = NE.getToken && NE.getToken();
    if (!tok) return Promise.reject(new Error('سجّل الدخول إلى منظومة ERP أولاً'));
    loginBusy = fetch('/api/mobile/login-erp-token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ erpToken: tok, deviceId: deviceId(), device: navigator.userAgent.slice(0, 120) }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.message || 'تعذّر فتح العمل الميداني'); return j; }); })
      .then(function (j) { NE.field = j; loginBusy = null; render(); return j; }, function (e) { loginBusy = null; NE.fieldError = e.message; render(); throw e; });
    return loginBusy;
  }
  // للإطار الداخلي (تطبيق العمل الميداني /app/?embed=1)
  window.__neFieldSession = function (force) { return fieldLogin(force); };
  window.__neFieldClose = function () { closeField(); };

  /* ---------- 3) الشاشة الرئيسية بالإدارات + «العمل الميداني» و«المكتب» في القائمة الجانبية ----------
     ملف التعديلات (2026-11-29):
     1. الشاشة الرئيسية تعرض الإدارات السبع، وبالضغط على إدارة تظهر أيقونات أقسامها وخدماتها.
        مدير الأقسام (الإدارة العليا/مدير النظام) يرى كل الإدارات، وكل موظف أو مدير يرى إدارته فقط.
     3. «المشاريع الميدانية» للإدارة الهندسية فقط.
     6. أُلغيت نافذة «الحضور والمهام الميدانية» وصارت محتوياتها عناصر مستقلة في القائمة الجانبية.
     المشاريع، أرشيف المشاريع، التقارير الدورية، البروتوكول وخطة العمل: صفحة «المكتب» /app/tools/office.html */
  var SV = function (d) { return '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
  var ICO = {
    scan: SV('<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M11 8v8M15 8v8M18 8v8"/>'),
    tasks: SV('<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>'),
    survey: SV('<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>'),
    execution: SV('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>'),
    obstacles: SV('<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>'),
    attadm: SV('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><path d="M9 15v2M12 15v2M15 15v2"/>'),
    upload: SV('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/>'),
    bell: SV('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>'),
    log: SV('<path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l4 2"/>'),
    proj: SV('<path d="M3 21h18M5 21V7l7-4 7 4v14M9 9h1M14 9h1M9 13h1M14 13h1M9 17h1M14 17h1"/>'),
    add: SV('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'),
    arch: SV('<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>'),
    rep: SV('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'),
    doc: SV('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5z"/><path d="M8 7h8M8 11h6"/>'),
    ser: SV('<path d="M3 5v14M7 5v14M11 5v14M15 5v14M18 5v14M21 5v14"/>'),
    mkt: SV('<path d="M3 11l15-6v14L3 13z"/><path d="M7 13v5a2 2 0 0 0 4 0v-4"/><path d="M21 9v4"/>'),
    swot: SV('<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>'),
    grid: SV('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>'),
    users: SV('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>'),
    clock: SV('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    mail: SV('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
    form: SV('<path d="M9 11l2 2 4-4"/><rect x="4" y="3" width="16" height="18" rx="2"/>'),
    lib: SV('<path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6.5A2.5 2.5 0 0 0 4 21.5z"/>'),
    org: SV('<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v5M5 17v-3h14v3"/>'),
    money: SV('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/>'),
    calc: SV('<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h8"/>'),
    grad: SV('<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>'),
    box: SV('<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>'),
    cart: SV('<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>'),
    chart: SV('<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>'),
    dash: SV('<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>'),
    field: SV('<path d="M12 22s8-6 8-12a8 8 0 0 0-16 0c0 6 8 12 8 12z"/><circle cx="12" cy="10" r="3"/>'),
    qa: SV('<path d="M12 2l7 4v6c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z"/><path d="m9 12 2 2 4-4"/>'),
    shield: SV('<path d="M12 2l7 4v6c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z"/>'),
    finger: SV('<path d="M12 11v4M8 7a6 6 0 0 1 10 4v2M6 11a6 6 0 0 1 .5-2.4M6 15v-1M9 19c1-1 1.5-2.5 1.5-4v-2a1.5 1.5 0 0 1 3 0v1M17 17v1"/>'),
    hire: SV('<circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4-4h4M19 8v6M16 11h6"/>')
  };
  // عناصر «العمل الميداني» (كانت داخل نافذة «الحضور والمهام الميدانية»)
  var TOOLS = [
    { k: 'attendance', h: 'scan', t: 'مسح رمز الحضور', i: ICO.scan },
    { k: 'attendance', h: 'mytasks', t: 'مهامي الميدانية', i: ICO.tasks },
    { k: 'survey', h: 'survey', t: 'تطبيق الكشف', i: ICO.survey },
    { k: 'execution', h: 'execution', t: 'تطبيق التنفيذ', i: ICO.execution },
    { k: 'obstacles', h: 'obstacles', t: 'الإبلاغ عن معوّق', i: ICO.obstacles },
    { k: 'attadmin', h: 'attadm', t: 'إدارة رموز الحضور', i: ICO.attadm },
    { k: 'reports', h: 'reports', t: 'رفع تقرير / استمارة', i: ICO.upload },
    { k: '*', h: 'notices', t: 'إشعارات الميدان', i: ICO.bell },
    { k: '*', h: 'log', t: 'سجل العمليات الميدانية', i: ICO.log }
  ];
  var OFFICE = [
    { h: 'projects', t: 'المشاريع', i: ICO.proj },
    { h: 'archive', t: 'أرشيف المشاريع', i: ICO.arch },
    { h: 'reports', t: 'التقارير الدورية', i: ICO.rep },
    { h: 'docs', t: 'البروتوكول وخطة العمل', i: ICO.doc },
    { h: 'minutes', t: 'محاضر الاجتماعات', i: ICO.users },
    { h: 'marketing', t: 'التسويق الشهري', i: ICO.mkt, need: 'swot' },
    { h: 'swot', t: 'تحليل SWOT', i: ICO.swot, need: 'swot' },
    { h: 'serials', t: 'سجل الأرقام التسلسلية', i: ICO.ser, need: 'serials' },
    { h: 'sheets', t: 'الجداول', i: ICO.grid, need: 'sheets' }
  ];
  function org() { return (NE.field && NE.field.org) || null; }
  function fieldPerms() { return (NE.field && NE.field.perms) || []; }
  function myTools() { var p = fieldPerms(); var real = TOOLS.filter(function (x) { return x.k !== '*' && p.indexOf(x.k) >= 0; }); return real.length ? TOOLS.filter(function (x) { return x.k === '*' || p.indexOf(x.k) >= 0; }) : []; }
  function hasField() { return myTools().length > 0; }
  function canSerials() { var o = org(); return !!o && (o.isMgr || ['ops', 'eng', 'pur', 'sales', 'fin'].indexOf(o.dept) >= 0); }
  function myOffice() { var o = org(); return NE.field && o ? OFFICE.filter(function (x) { return x.need === 'serials' ? canSerials() : x.need === 'sheets' ? !!o.sheets : x.need === 'swot' ? !!o.swot : true; }) : []; }
  function engOk() { var o = org(); return !!o && (o.isTop || o.dept === 'eng'); }
  function signedIn() { return !!document.querySelector('#root') && !document.querySelector('input[autocomplete="current-password"]') && !!document.querySelector('#root button, #root aside'); }

  // صلاحيات ERP للمستخدم (لإظهار ما يستطيع فتحه فقط)
  function erpCan(any) {
    if (!any || !any.length) return true;
    var me = NE.me || {}, P = (me.permissions || []).map(function (x) { return x && (x.code || x); });
    if (!me.permissions) return true;
    return any.some(function (x) { return x.charAt(0) === '@' ? (window.__neMeDepts || []).indexOf(x.slice(1)) >= 0 : P.indexOf(x) >= 0; });
  }
  // الإدارات وأيقونات أقسامها. go: r=صفحة ERP، o=المكتب، f=العمل الميداني، u=رابط
  var COMMON = [
    { t: 'التقارير الدورية', i: 'rep', go: 'o:reports' },
    { t: 'البروتوكول وخطة العمل', i: 'doc', go: 'o:docs/{k}' },
    { t: 'محاضر الاجتماعات', i: 'users', go: 'o:minutes' },
    { t: 'استماراتي وطلباتي', i: 'form', go: 'r:/hr/forms?tab=myreq', any: ['forms.use', 'forms.all', 'hr.view'] },
    { t: 'المراسلات والكتب', i: 'mail', go: 'r:/correspondence', any: ['correspondence.view'] },
    { t: 'تقارير الأقسام', i: 'chart', go: 'r:/reports', any: ['reports.view', 'reports.all'] },
    { t: 'أرشيف المشاريع', i: 'arch', go: 'o:archive' }
  ];
  var DEPTS = [
    { k: 'adm', t: 'الشؤون الإدارية والدعم الإداري', i: 'users', items: [
      { t: 'استمارات وطلبات الشؤون الإدارية', i: 'form', go: 'r:/hr/forms?tab=dept:ADM', forms: true },
      { t: 'استمارات وطلبات الموارد البشرية', i: 'form', go: 'r:/hr/forms?tab=dept:HR', forms: true },
      { t: 'الجداول (الاستقبال)', i: 'grid', go: 'o:sheets', sheets: true },
      { t: 'شؤون الموظفين', i: 'users', go: 'r:/hr/staff', any: ['hr.view'] },
      { t: 'التوظيف والتعيين', i: 'hire', go: 'r:/hr/talent', any: ['hr.edit', 'hr.approve', 'hr.admin'] },
      { t: 'الحضور والانصراف', i: 'clock', go: 'r:/attendance', any: ['attendance.view'] },
      { t: 'أجهزة البصمة', i: 'finger', go: 'r:/attendance-devices', any: ['attendance.setup.manage', 'attendance.edit'] },
      { t: 'الهيكل التنظيمي', i: 'org', go: 'r:/organization', any: ['org.view'] },
      { t: 'مكتبة الشركة', i: 'lib', go: 'r:/library' },
      { t: 'الأرشيف الإلكتروني', i: 'arch', go: 'r:/archive', any: ['archive.view'] }] },
    { k: 'trn', t: 'التدريب والتطوير', i: 'grad', items: [
      { t: 'استمارات وطلبات التدريب', i: 'form', go: 'r:/hr/forms?tab=dept:TRN', forms: true },
      { t: 'الدورات والاحتياجات', i: 'grad', go: 'r:/hr/training', any: ['training.view'] },
      { t: 'برامج التهيئة', i: 'users', go: 'r:/hr/onboarding', any: ['training.view'] }] },
    { k: 'fin', t: 'الإدارة المالية والحسابات', i: 'money', items: [
      { t: 'استمارات وطلبات المالية', i: 'form', go: 'r:/hr/forms?tab=dept:FIN', forms: true },
      { t: 'تسعير المشاريع', i: 'proj', go: 'o:projects' },
      { t: 'الرواتب والمستحقات', i: 'money', go: 'r:/hr/payroll', any: ['hr.payroll'] },
      { t: 'برنامج الحسابات', i: 'calc', go: 'u:https://acc.altaka-field.com' }] },
    { k: 'ops', t: 'إدارة العمليات', i: 'proj', items: [
      { t: 'استمارات وطلبات العمليات', i: 'form', go: 'r:/hr/forms?tab=dept:PRJ', forms: true },
      { t: 'المشاريع', i: 'proj', go: 'o:projects' },
      { t: 'مهامي الميدانية', i: 'tasks', go: 'f:mytasks', fp: 'attendance' },
      { t: 'مسح رمز الحضور', i: 'scan', go: 'f:scan', fp: 'attendance' },
      { t: 'تطبيق التنفيذ', i: 'execution', go: 'f:execution', fp: 'execution' },
      { t: 'الإبلاغ عن معوّق', i: 'obstacles', go: 'f:obstacles', fp: 'obstacles' },
      { t: 'إدارة رموز الحضور', i: 'attadm', go: 'f:attadm', fp: 'attadmin' },
      { t: 'المخازن والمشتريات', i: 'box', go: 'r:/hr/stores', any: ['@PUR'] },
      { t: 'سجل الأرقام التسلسلية', i: 'ser', go: 'o:serials' }] },
    { k: 'eng', t: 'الإدارة الهندسية', i: 'shield', items: [
      { t: 'استمارات وطلبات الهندسية', i: 'form', go: 'r:/hr/forms?tab=dept:ENG', forms: true },
      { t: 'المشاريع الميدانية', i: 'field', go: 'r:/field', eng: true },
      { t: 'المشاريع (التصميم والجودة)', i: 'proj', go: 'o:projects' },
      { t: 'تطبيق الكشف', i: 'survey', go: 'f:survey', fp: 'survey' },
      { t: 'تطبيق التنفيذ', i: 'execution', go: 'f:execution', fp: 'execution' },
      { t: 'سجل الأرقام التسلسلية', i: 'ser', go: 'o:serials' }] },
    { k: 'sales', t: 'إدارة المبيعات والتسويق', i: 'chart', items: [
      { t: 'استمارات وطلبات المبيعات', i: 'form', go: 'r:/hr/forms?tab=dept:SAL', forms: true },
      { t: 'التسويق الشهري', i: 'mkt', go: 'o:marketing', swot: true },
      { t: 'تحليل SWOT', i: 'swot', go: 'o:swot', swot: true },
      { t: 'مشروع جديد', i: 'add', go: 'o:new' },
      { t: 'المشاريع وموافقة الزبائن', i: 'proj', go: 'o:projects' },
      { t: 'العملاء وعروض الأسعار', i: 'users', go: 'r:/hr/crm', any: ['@SAL'] }] },
    { k: 'pur', t: 'إدارة المشتريات والتجارة العامة', i: 'cart', items: [
      { t: 'استمارات وطلبات المشتريات', i: 'form', go: 'r:/hr/forms?tab=dept:PUR', forms: true },
      { t: 'المخازن والمشتريات', i: 'box', go: 'r:/hr/stores', any: ['@PUR'] },
      { t: 'سجل الأرقام التسلسلية', i: 'ser', go: 'o:serials' },
      { t: 'برنامج الحسابات', i: 'calc', go: 'u:https://acc.altaka-field.com' }] }
  ];
  function deptItems(d) {
    var fp = fieldPerms();
    return d.items.concat(COMMON).filter(function (x) {
      if (x.eng && !engOk()) return false;
      if (x.fp && fp.indexOf(x.fp) < 0) return false;
      if (x.go === 'o:serials' && !canSerials()) return false;
      if (x.sheets && !(org() || {}).sheets) return false;
      if (x.swot && !(org() || {}).swot) return false;
      if (x.forms && !erpCan(['forms.use', 'forms.all', 'hr.view'])) return false;
      return erpCan(x.any);
    });
  }
  function myDepts() { var o = org(); if (!o) return []; return o.isTop ? DEPTS : DEPTS.filter(function (d) { return d.k === o.dept; }); }
  function go(x, d) {
    var g = x.go.replace('{k}', d ? d.k : ''), t = g.slice(0, 1), v = g.slice(2);
    if (t === 'r') { closeField(); location.hash = '#' + v; }
    else if (t === 'o') openPanel('office', v, x.t);
    else if (t === 'f') openPanel('field', v, x.t);
    else if (t === 'u') window.open(v, '_blank');
  }

  // القائمة الجانبية: مجموعة «المكتب» ومجموعة «العمل الميداني»
  function navGroup(id, title, items, app) {
    var nav = document.querySelector('#root aside nav'); var mine = document.getElementById(id);
    if (!nav || !items.length) { if (mine) mine.remove(); return; }
    var sig = items.map(function (x) { return x.h; }).join(',');
    if (mine && nav.contains(mine) && mine.getAttribute('data-sig') === sig) { [].forEach.call(mine.querySelectorAll('a'), function (a) { a.classList.toggle('ne-on', isOpen() && curKey === app + ':' + a.getAttribute('data-h')); }); return; }
    if (mine) mine.remove();
    var groups = nav.querySelectorAll(':scope > div:not(.ne-navg)'); if (!groups.length) return;
    var tpl = [].slice.call(nav.querySelectorAll('a[href^="#/"]')).filter(function (a) { return !/shadow-lift/.test(a.className) && !a.hasAttribute('data-h'); })[0] || nav.querySelector('a[href^="#/"]');
    var titleTpl = groups[0].firstElementChild;
    if (!tpl || !titleTpl) return;
    var g = document.createElement('div'); g.id = id; g.className = 'ne-navg'; g.setAttribute('data-sig', sig);
    var tt = titleTpl.cloneNode(false); tt.textContent = title; tt.classList.add('ne-navt'); tt.title = 'إظهار / إخفاء'; g.appendChild(tt);
    // مجموعة قابلة للطي، ويُحفظ اختيار كل مستخدم على جهازه
    var col = {}; try { col = JSON.parse(localStorage.getItem('ne.navcol') || '{}'); } catch (e) {}
    if (col[id]) g.classList.add('ne-col');
    tt.addEventListener('click', function () { g.classList.toggle('ne-col'); try { col[id] = g.classList.contains('ne-col'); localStorage.setItem('ne.navcol', JSON.stringify(col)); } catch (e) {} });
    var list = document.createElement('div'); list.className = (groups[0].children[1] && groups[0].children[1].className) || 'space-y-1'; g.appendChild(list);
    items.forEach(function (x) {
      var a = tpl.cloneNode(true); a.style.display = ''; a.removeAttribute('aria-current'); a.setAttribute('href', '#/'); a.setAttribute('data-h', x.h); a.title = x.t;
      var bar = a.querySelector('.absolute'); if (bar) bar.remove();
      var spans = a.querySelectorAll(':scope > span');
      if (spans[0]) spans[0].innerHTML = x.i; if (spans[1]) spans[1].textContent = x.t; else a.appendChild(document.createTextNode(x.t));
      a.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); openPanel(app, x.h, x.t); }, true);
      list.appendChild(a);
    });
    var after = document.getElementById(id === 'ne-office-nav' ? '' : 'ne-office-nav');
    var ref = after && nav.contains(after) ? after : groups[0];
    ref.parentNode.insertBefore(g, ref.nextSibling);
  }
  // «المشاريع الميدانية» للإدارة الهندسية فقط (والإدارة العليا)
  var navOrig = window.neNav;
  window.neNav = function (f) {
    var o = org(); if (o && !engOk()) f = (f || []).filter(function (x) { return x.path !== '/field'; });
    if (NE.host === false) f = (f || []).filter(function (x) { return x.path !== '/dashboard'; });
    return typeof navOrig === 'function' ? navOrig(f) : f;
  };
  function hideField() {
    var o = org(); if (!o) return;
    [].forEach.call(document.querySelectorAll('#root aside a[href="#/field"]'), function (a) { a.style.display = engOk() ? '' : 'none'; });
    if (!engOk() && /^#\/field(\/|$|\?)/.test(location.hash)) location.hash = '#/dashboard';
  }

  // لوحة القيادة: على الحاسبة الأم فقط (يُعرف الجهاز بأن بوابة الخادم تعمل عليه نفسه: 127.0.0.1:8780)
  NE.host = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? true : null;
  if (NE.host === null) {
    (function () {
      var done = false, t = setTimeout(function () { if (!done) { done = true; NE.host = false; schedule(); } }, 2500);
      try {
        // XMLHttpRequest لا fetch: ملف ne-shim.js في ERP يحوّل fetch للعناوين الخارجية إلى /__proxy المحجوب
        var x = new XMLHttpRequest(); x.open('GET', 'http://127.0.0.1:8780/api/mobile/host'); x.timeout = 2400;
        x.onload = function () { if (done) return; done = true; clearTimeout(t); var j = null; try { j = JSON.parse(x.responseText); } catch (e) {} NE.host = !!(j && j.app === 'altaka-field-gateway' && j.host); schedule(); };
        x.onerror = x.ontimeout = function () { if (done) return; done = true; clearTimeout(t); NE.host = false; schedule(); };
        x.send();
      } catch (e) { done = true; NE.host = false; }
    })();
  }
  function hideDash() {
    if (NE.host !== false) return;
    [].forEach.call(document.querySelectorAll('#root aside a[href="#/dashboard"]'), function (a) { a.style.display = 'none'; });
    [].forEach.call(document.querySelectorAll('#root .grid > button:not(.ne-dtile)'), function (x) { if (/لوحة القيادة/.test(x.textContent)) x.style.display = 'none'; });
  }
  // الشاشة الرئيسية: الإدارات ← أيقونات الإدارة
  var curDept = null;
  function homeGrid() {
    return [].slice.call(document.querySelectorAll('#root .grid')).filter(function (x) { return x.children.length >= 2 && [].every.call(x.children, function (c) { return c.tagName === 'BUTTON'; }); })[0];
  }
  function tile(tpl, x, n, onClick, cls) {
    var b = tpl.cloneNode(true); b.style.display = ''; b.classList.add('ne-dtile'); if (cls) b.classList.add(cls); b.style.animationDelay = (60 + n * 30) + 'ms'; b.removeAttribute('disabled');
    var sp = b.querySelectorAll(':scope > span');
    if (sp[0]) sp[0].innerHTML = (ICO[x.i] || ICO.proj).replace(/width="19" height="19"/, 'width="42" height="42"').replace('stroke-width="2"', 'stroke-width="1.6"');
    if (sp[1]) sp[1].textContent = x.t;
    [].slice.call(sp, 2).forEach(function (s) { s.remove(); });
    b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); onClick(); }, true);
    return b;
  }
  function deptHome() {
    var grid = homeGrid(), depts = myDepts();
    var bar = document.getElementById('ne-dbar');
    if (!grid || !NE.field || !depts.length) { if (grid) grid.classList.remove('ne-dgrid'); if (bar) bar.remove(); return; }
    var key = (curDept ? curDept.k : '-') + '|' + NE.host;
    if (grid.getAttribute('data-ne-d') === key && grid.querySelector('.ne-dtile')) return;
    var tpl = [].slice.call(grid.children).filter(function (c) { return !c.classList.contains('ne-dtile'); })[0]; if (!tpl) return;
    [].forEach.call(grid.querySelectorAll('.ne-dtile'), function (t) { t.remove(); });
    grid.classList.add('ne-dgrid'); grid.setAttribute('data-ne-d', key);
    if (!bar || bar.nextElementSibling !== grid) { if (bar) bar.remove(); bar = document.createElement('div'); bar.id = 'ne-dbar'; grid.parentNode.insertBefore(bar, grid); }
    if (!curDept) {
      bar.innerHTML = '<b>' + (depts.length > 1 ? 'الإدارات' : 'إدارتي') + '</b>';
      var dash = NE.host === true && erpCan(['dashboard.view']);
      if (dash) grid.appendChild(tile(tpl, { t: 'لوحة القيادة', i: 'dash' }, 0, function () { closeField(); location.hash = '#/dashboard'; }, 'ne-dash'));
      depts.forEach(function (d, n) { grid.appendChild(tile(tpl, d, n + (dash ? 1 : 0), function () { curDept = d; deptHome(); })); });
    } else {
      bar.innerHTML = '<button type="button" id="ne-dback">→ الإدارات</button><b>' + curDept.t + '</b>';
      bar.querySelector('#ne-dback').onclick = function () { curDept = null; deptHome(); };
      deptItems(curDept).forEach(function (x, n) { grid.appendChild(tile(tpl, x, n, function () { go(x, curDept); })); });
    }
  }
  function navLink() {
    navGroup('ne-office-nav', 'المكتب', myOffice(), 'office');
    navGroup('ne-field-nav', 'العمل الميداني', myTools(), 'field');
    hideField(); hideDash(); deptHome();
  }

  // اللوحة المنزلقة (العمل الميداني / المكتب) داخل ERP
  var curKey = null, curApp = null;
  var wrap = null;
  function isOpen() { return !!(wrap && !wrap.classList.contains('ne-hide')); }
  var SRC = { field: '/app/?embed=1#', office: '/app/tools/office.html#' };
  function openPanel(app, hash, title) {
    curKey = app + ':' + hash;
    if (!wrap) {
      wrap = document.createElement('div'); wrap.id = 'ne-field';
      wrap.innerHTML = '<div class="ne-fbar"><button type="button" id="ne-fback">→ رجوع</button><b id="ne-ftitle"></b></div><iframe id="ne-fframe" allow="camera; microphone; geolocation; clipboard-write; fullscreen; web-share"></iframe>';
      document.body.appendChild(wrap);
      wrap.querySelector('#ne-fback').onclick = function () { var w = frameWin(); try { if (w && w.appBack && w.appBack()) return; } catch (e) {} closeField(); };
    }
    var fr = wrap.querySelector('#ne-fframe');
    if (curApp !== app || !fr.getAttribute('src')) { curApp = app; fr.src = SRC[app] + hash; }
    else {
      try { var cw = fr.contentWindow; if (cw.location.hash === '#' + hash) cw.dispatchEvent(new HashChangeEvent('hashchange')); else cw.location.hash = hash; }
      catch (e) { fr.src = SRC[app] + hash; }
    }
    wrap.querySelector('#ne-ftitle').textContent = title || (app === 'office' ? 'المكتب' : 'العمل الميداني');
    wrap.classList.remove('ne-hide'); document.documentElement.classList.add('ne-panel-open'); place(); closeNav(); navLink();
  }
  function frameWin() { try { return wrap.querySelector('#ne-fframe').contentWindow; } catch (e) { return null; } }
  function openField(hash) { var t = TOOLS.filter(function (x) { return x.h === hash; })[0]; openPanel('field', hash || 'mytasks', t && t.t); }
  window.neOpenOffice = function (hash) { openPanel('office', hash || 'projects', 'المكتب'); };
  function closeField() { try { var fw = frameWin(); if (fw && fw.__neFlush) fw.__neFlush(); } catch (e) {} if (wrap) wrap.classList.add('ne-hide'); document.documentElement.classList.remove('ne-panel-open'); curKey = null; navLink(); }
  function place() {
    if (!wrap) return;
    var aside = document.querySelector('#root aside');
    var w = aside && window.innerWidth > 900 ? aside.getBoundingClientRect().width : 0;
    wrap.style.insetInlineStart = w + 'px';
  }
  window.addEventListener('resize', place);

  /* ---------- 4) الهاتف: قائمة جانبية منزلقة ---------- */
  function closeNav() { document.documentElement.classList.remove('ne-nav-open'); }
  function menuBtn() {
    var ex = document.getElementById('ne-menu'); if (ex && document.contains(ex) && ex.parentNode && ex.parentNode.tagName === 'HEADER') return; if (ex) ex.remove();
    var hdr = document.querySelector('#root header'); if (!hdr) return;
    var b = document.createElement('button'); b.id = 'ne-menu'; b.type = 'button'; b.setAttribute('aria-label', 'القائمة'); b.innerHTML = '☰';
    b.onclick = function () { document.documentElement.classList.toggle('ne-nav-open'); };
    if (!document.getElementById('ne-shade')) { var sh = document.createElement('div'); sh.id = 'ne-shade'; sh.onclick = closeNav; document.body.appendChild(sh); }
    hdr.insertBefore(b, hdr.firstChild);
  }
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest && ev.target.closest('#root aside nav a, #root .grid > button');
    if (a && !a.hasAttribute('data-h') && !a.classList.contains('ne-dtile')) { closeNav(); closeField(); }
  }, true);

  /* ---------- مراقبة الواجهة ---------- */
  var tick = null;
  function render() {
    var on = signedIn();
    document.documentElement.classList.toggle('ne-in', on);
    if (on) { menuBtn(); navLink(); place(); if (!NE.field && NE.getToken && !loginBusy && !NE.fieldError) fieldLogin().catch(function () {}); }
    else {
      // خرج من ERP ← إنهاء جلسة العمل الميداني
      if (NE.field || wrap) { NE.field = null; NE.fieldError = null; curDept = null; curApp = null; document.documentElement.classList.remove('ne-panel-open'); if (wrap) { wrap.remove(); wrap = null; } }
      closeNav();
    }
  }
  function schedule() { if (tick) return; tick = setTimeout(function () { tick = null; render(); }, 120); }
  function boot() { new MutationObserver(schedule).observe(document.getElementById('root') || document.body, { childList: true, subtree: true }); render(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  /* ---------- زر الرجوع (أندرويد) ---------- */
  window.appBack = function () {
    if (isOpen()) {
      try { var w = wrap.querySelector('#ne-fframe').contentWindow; if (w.appBack && w.appBack()) return true; } catch (e) {}
      closeField(); return true;
    }
    if (document.documentElement.classList.contains('ne-nav-open')) { closeNav(); return true; }
    var o = document.querySelector('.fixed.inset-0'); // نافذة منبثقة في ERP
    if (o) { var c = o.querySelector('button'); if (c) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } }
    if ((location.hash || '#/') !== '#/' && location.hash !== '#/dashboard') { history.back(); return true; }
    return false;
  };

  /* ---------- 5) أندرويد: حفظ وفتح الملفات ---------- */
  var AB = window.AndroidBridge;
  function nameOf(opts, fb) { try { return decodeURIComponent(opts.headers['x-name']); } catch (e) { return fb; } }
  function mimeOf(n) { return /\.pdf$/i.test(n) ? 'application/pdf' : /\.csv$/i.test(n) ? 'text/csv' : /\.xlsx?$/i.test(n) ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : /\.docx?$/i.test(n) ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : /\.pptx?$/i.test(n) ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : /\.(png|jpe?g)$/i.test(n) ? 'image/' + n.split('.').pop().toLowerCase().replace('jpg', 'jpeg') : 'application/octet-stream'; }
  function b64(bytes, cb) { var r = new FileReader(); r.onload = function () { cb(String(r.result).split(',')[1] || ''); }; r.readAsDataURL(bytes instanceof Blob ? bytes : new Blob([bytes])); }
  function nativeSave(bytes, name, open) {
    return new Promise(function (res, rej) {
      b64(bytes, function (d) {
        var out = open && AB.shareFile ? AB.shareFile(d, name, mimeOf(name)) : AB.saveFile ? AB.saveFile(d, name, mimeOf(name)) : AB.savePdf(d, name);
        if (out && String(out).indexOf('ok') === 0) res(name); else rej(new Error(out || 'تعذّر الحفظ'));
      });
    });
  }
  if (AB && (AB.saveFile || AB.savePdf)) {
    var wrapT = function () {
      var T = window.__TAURI_INTERNALS__; if (!T || T.__neWrapped) return;
      var orig = T.invoke;
      T.invoke = function (cmd, args, opts) {
        if (cmd === 'save_download') return nativeSave(args, nameOf(opts, 'file'), false);
        if (cmd === 'open_file') return nativeSave(args, nameOf(opts, 'file'), true).then(function () { return null; });
        return orig.apply(this, arguments);
      };
      T.__neWrapped = true;
    };
    wrapT(); document.addEventListener('DOMContentLoaded', wrapT);
    document.addEventListener('click', function (ev) {
      var a = ev.target && ev.target.closest && ev.target.closest('a[download]');
      if (!a || !/^blob:/.test(a.href)) return;
      ev.preventDefault();
      fetch(a.href).then(function (r) { return r.blob(); }).then(function (b) { nativeSave(b, a.getAttribute('download') || 'file', false); });
    }, true);
  }

  /* ---------- 6) الطباعة: زر «طباعة» في كل صفحة + معاينة طباعة داخل البرنامج ----------
     - برنامج ويندوز/ماك كان يرفض النافذة الفارغة التي تفتحها منظومة ERP للطباعة (window.open('')) ← لا تظهر نافذة الطباعة.
       الآن تُعرض الكتب والمستندات في «معاينة الطباعة» داخل البرنامج نفسه، ومنها الطباعة أو الحفظ PDF.
     - زر «طباعة» عائم في كل صفحات ERP (وCtrl+P): يطبع الصفحة الحالية (أو النافذة المنبثقة المفتوحة) على ورق الشركة الرسمي.
     - أندرويد: نظام التطبيق لا يدعم الطباعة ← يُفتح المستند في المتصفح/التطبيق المناسب للطباعة أو الحفظ PDF. */
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var ANDROID = !!(AB && (AB.shareFile || AB.saveFile));
  var pv = null;
  function pvOpen() { return !!(pv && !pv.classList.contains('ne-hide')); }
  function prev() {
    if (pv) return pv;
    pv = document.createElement('div'); pv.id = 'ne-pv'; pv.className = 'ne-hide';
    pv.innerHTML = '<div class="ne-pvbar"><button type="button" data-a="close">→ رجوع</button><b id="ne-pvt">معاينة الطباعة</b><span class="ne-pvsp"></span>' +
      '<button type="button" data-a="land" title="تبديل اتجاه الورقة">⇄ <span>أفقي / عمودي</span></button>' +
      '<button type="button" class="pri" data-a="print" title="لحفظ المستند PDF اختر «حفظ بصيغة PDF» في نافذة الطباعة">🖨 <span>' + (ANDROID ? 'فتح للطباعة / PDF' : 'طباعة / PDF') + '</span></button></div>' +
      '<iframe id="ne-pvf" title="معاينة الطباعة"></iframe>';
    document.body.appendChild(pv);
    pv.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('button[data-a]'); if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'close') closePv(); else if (a === 'print') doPrint(); else if (a === 'land') toggleLand();
    });
    return pv;
  }
  function frame() { return prev().querySelector('#ne-pvf'); }
  function openPv(title) {
    prev(); pv.querySelector('#ne-pvt').textContent = title || 'معاينة الطباعة';
    pv.classList.remove('ne-hide'); document.documentElement.classList.add('ne-pv-open');
  }
  function closePv() { if (pv) { pv.classList.add('ne-hide'); document.documentElement.classList.remove('ne-pv-open'); } }
  function freshFrame() {
    prev(); var old = frame(), f = document.createElement('iframe'); f.id = 'ne-pvf'; f.title = 'معاينة الطباعة';
    old.parentNode.replaceChild(f, old);
    var w = f.contentWindow; f.__nativePrint = w.print.bind(w); arm(w);
    return w;
  }
  // window.close() داخل المستند يغلق المعاينة، وwindow.print() على أندرويد يفتحه للطباعة
  function arm(w) { try { w.close = closePv; if (ANDROID) w.print = doPrint; } catch (e) {} }
  function polish(w) {
    try {
      arm(w); var d = w.document;
      if (d && d.documentElement && !d.getElementById('ne-pvcss')) {
        var s = d.createElement('style'); s.id = 'ne-pvcss'; s.textContent = '@media screen{.toolbar{display:none!important}}';
        (d.head || d.documentElement).appendChild(s);
      }
      if (d && d.title && pv) pv.querySelector('#ne-pvt').textContent = d.title;
    } catch (e) {}
  }
  var AUTO_PRINT = /<script>window\.onload=function\(\)\{setTimeout\(function\(\)\{window\.print\(\)\},\d+\)\}<\/script>/;
  function showHtml(html, title, auto) {
    var w = freshFrame(); openPv(title);
    html = String(html || '');
    if (AUTO_PRINT.test(html)) { html = html.replace(AUTO_PRINT, ''); auto = true; }
    w.document.open(); w.document.write(html); w.document.close(); polish(w);
    if (auto) setTimeout(doPrint, 700);
    return w;
  }
  function fileName(t) { return String(t || 'مستند').replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'مستند'; }
  function shareHtml(html, title) {
    b64(new Blob([html], { type: 'text/html' }), function (x) {
      var n = fileName(title) + '.html';
      var out = AB.shareFile ? AB.shareFile(x, n, 'text/html') : AB.saveFile(x, n, 'text/html');
      if (String(out).indexOf('ok') !== 0) alert(out || 'تعذّر فتح المستند للطباعة');
    });
  }
  function doPrint() {
    var f = frame(), w = f.contentWindow, d = w.document;
    if (ANDROID || IOS) {
      var html = '<!doctype html>' + d.documentElement.outerHTML;
      if (ANDROID) return shareHtml(html.replace('</body>', '<script>setTimeout(function(){print()},700)<\/script></body>'), d.title);
      var u = URL.createObjectURL(new Blob([html.replace('</body>', '<script>setTimeout(function(){print()},600)<\/script></body>')], { type: 'text/html' }));
      if (window.open(u, '_blank')) return;
    }
    try { w.focus(); (f.__nativePrint || w.print).call(w); } catch (e) { alert('تعذّرت الطباعة: ' + e.message); }
  }
  function toggleLand() {
    try {
      var d = frame().contentWindow.document, sh = d.querySelector('.sheet'), old = d.getElementById('ne-land');
      var land = old ? old.getAttribute('data-l') === '1' : !!(sh && sh.classList.contains('land'));
      if (old) old.remove();
      var s = d.createElement('style'); s.id = 'ne-land'; s.setAttribute('data-l', land ? '0' : '1');
      s.textContent = '@page{size:A4 ' + (land ? 'portrait' : 'landscape') + '}'; d.head.appendChild(s);
      if (sh) sh.classList.toggle('land', !land);
    } catch (e) {}
  }

  // نوافذ الطباعة الفارغة (window.open('')) ← معاينة الطباعة داخل البرنامج
  function shimWin(win) {
    try {
      if (!win || win.__nePrintShim) return;
      var orig = win.open;
      win.open = function (u) {
        if (!u || u === 'about:blank') {
          var w = freshFrame(); openPv('معاينة الطباعة');
          [250, 900, 2000].forEach(function (t) { setTimeout(function () { polish(w); }, t); });
          return w;
        }
        return orig.apply(win, arguments);
      };
      if (ANDROID) win.print = function () { snapshotPrint(win); };
      win.__nePrintShim = true;
    } catch (e) {}
  }
  // أندرويد: الطباعة المدمجة في الصفحة (تقارير الحضور، السجلات…) ← نسخة من الصفحة تُفتح للطباعة
  function snapshotPrint(win) {
    try {
      var d = win.document, c = d.documentElement.cloneNode(true);
      [].forEach.call(c.querySelectorAll('script,#ne-pv,#ne-field,#ne-print,#ne-shade,#ne-menu'), function (x) { x.remove(); });
      var head = c.querySelector('head'); if (head) { var bs = d.createElement('base'); bs.href = win.location.origin + '/'; head.insertBefore(bs, head.firstChild); }
      shareHtml('<!doctype html>' + c.outerHTML.replace('</body>', '<script>setTimeout(function(){print()},700)<\/script></body>'), d.title);
    } catch (e) {}
    setTimeout(function () { try { win.dispatchEvent(new Event('afterprint')); } catch (e) {} }, 300);
  }
  shimWin(window);
  function shimFrames() {
    [].forEach.call(document.querySelectorAll('iframe'), function (f) {
      if (f.id === 'ne-pvf' || f.id === 'ne-fframe') return;
      if (!f.__neL) { f.__neL = 1; f.addEventListener('load', function () { try { shimWin(f.contentWindow); } catch (e) {} }); }
      try { if (f.contentWindow && f.contentWindow.location.origin === location.origin) shimWin(f.contentWindow); } catch (e) {}
    });
  }

  // الكتب الرسمية ومستندات ورق الشركة (brand.js)
  function hookBrand() {
    if (!window.NEPrint || window.NEPrint.__ne) return;
    window.NEPrint.open = function (html) { return showHtml(html); };
    window.nePrintLetter = function (L, opt) { return showHtml(window.NEPrint.letterHtml(L, opt), null, !!(opt && opt.official)); };
    window.NEPrint.__ne = true;
  }
  hookBrand();

  // طباعة الصفحة الحالية على ورق الشركة
  function visible(el) { var r = el.getBoundingClientRect(); return r.width > 40 && r.height > 40 && getComputedStyle(el).visibility !== 'hidden'; }
  function printScope() {
    var docs = [document], hf = document.querySelector('iframe.ne-hr-frame, .ne-hr-frame iframe');
    try { if (hf && hf.contentDocument && hf.contentDocument.body) docs.unshift(hf.contentDocument); } catch (e) {}
    // نافذة منبثقة مفتوحة ← تُطبع هي
    var dlg = [].slice.call(document.querySelectorAll('#root [role="dialog"], #root .fixed.inset-0')).filter(visible).pop();
    if (dlg && dlg.textContent.trim().length > 20) return { el: dlg, doc: document };
    if (docs[0] !== document) {
      var hd = docs[0], d2 = [].slice.call(hd.querySelectorAll('[role="dialog"], .modal.show, .modal.open, .fixed.inset-0')).filter(function (x) { return x.offsetHeight > 40; }).pop();
      return { el: d2 || hd.querySelector('main') || hd.body, doc: hd };
    }
    return { el: document.querySelector('#root main') || document.getElementById('root') || document.body, doc: document };
  }
  function cleanClone(src) {
    var c = src.cloneNode(true);
    var si = src.querySelectorAll('input,select,textarea'), ci = c.querySelectorAll('input,select,textarea');
    for (var i = 0; i < ci.length; i++) {
      var s = si[i], el = ci[i], t = (el.type || '').toLowerCase(), v;
      if (t === 'hidden' || t === 'file' || t === 'password' || t === 'search') { el.remove(); continue; }
      if (el.tagName === 'SELECT') v = s.selectedIndex >= 0 && s.options[s.selectedIndex] ? s.options[s.selectedIndex].text : '';
      else if (t === 'checkbox' || t === 'radio') v = s.checked ? '☑' : '☐';
      else v = s.value;
      var sp = document.createElement('span'); sp.className = 'ne-fv'; sp.textContent = v || '—'; el.parentNode.replaceChild(sp, el);
    }
    var sc = src.querySelectorAll('canvas'), cc = c.querySelectorAll('canvas');
    for (var k = 0; k < cc.length; k++) { try { var im = document.createElement('img'); im.src = sc[k].toDataURL('image/png'); cc[k].parentNode.replaceChild(im, cc[k]); } catch (e) { cc[k].remove(); } }
    [].forEach.call(c.querySelectorAll('.no-print,nav,aside,iframe,video,audio,script,style,link,#ne-print,[aria-hidden="true"]:not(svg)'), function (x) { x.remove(); });
    // أزرار الإجراءات تُحذف، والأزرار التي تحمل محتوى (صفوف، بطاقات) تتحول إلى نص
    [].forEach.call(c.querySelectorAll('button,[role="button"]'), function (b) {
      if (b.textContent.trim().length > 40 || b.querySelector('div,table,p')) { var d = document.createElement('div'); while (b.firstChild) d.appendChild(b.firstChild); b.parentNode.replaceChild(d, b); }
      else b.remove();
    });
    [].forEach.call(c.querySelectorAll('*'), function (x) { x.removeAttribute('class'); x.removeAttribute('style'); x.removeAttribute('id'); });
    return c;
  }
  var GEN_CSS = '.content{font-size:12.5px;line-height:1.8}.content h1{font-size:18px;margin:4px 0 10px}.content h2{font-size:15.5px;margin:12px 0 6px}.content h3{font-size:14px;margin:10px 0 4px}' +
    '.content table{width:100%;border-collapse:collapse;margin:8px 0;font-size:11.5px}.content th,.content td{border:1px solid #cfdad4;padding:5px 7px;text-align:right;vertical-align:top}' +
    '.content th{background:#eef4f0;font-weight:700}.content tr{page-break-inside:avoid}.content svg{width:15px;height:15px;vertical-align:middle}.content img{max-width:100%}' +
    '.content .ne-fv{font-weight:600}.content label{font-weight:600;color:#355a4f}.content p{margin:4px 0}';
  function printPage() {
    var sc = printScope(), el = sc.el; if (!el) return;
    var h = el.querySelector('h1, h2, h3'), title = (h && h.textContent.trim()) || document.title || 'صفحة';
    var body = cleanClone(el), wide = [].some.call(body.querySelectorAll('tr'), function (r) { return r.children.length > 7; });
    var html = window.NEPrint && window.NEPrint.report
      ? window.NEPrint.report({ title: title, eyebrow: 'منظومة ERP', by: NE.me && (NE.me.fullName || NE.me.name || NE.me.username) || '', body: body.innerHTML, css: GEN_CSS, landscape: wide })
      : '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + title + '</title><style>body{font-family:system-ui,sans-serif;padding:24px}' + GEN_CSS + '</style></head><body><div class="content">' + body.innerHTML + '</div></body></html>';
    showHtml(html, title);
  }
  window.nePrintPage = printPage;
  window.nePrintPreview = function (html, title) { return showHtml(html, title); };

  function printBtn() {
    var b = document.getElementById('ne-print');
    if (!b) {
      b = document.createElement('button'); b.id = 'ne-print'; b.type = 'button'; b.title = 'طباعة هذه الصفحة (Ctrl+P)';
      b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg><span>طباعة</span>';
      b.onclick = printPage; document.body.appendChild(b);
    }
    b.classList.toggle('ne-hide', isOpen());
  }
  document.addEventListener('keydown', function (ev) {
    if (pvOpen() && ev.key === 'Escape') { ev.preventDefault(); closePv(); return; }
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && (ev.key === 'p' || ev.key === 'P' || ev.key === 'ح')) {
      if (pvOpen()) { ev.preventDefault(); doPrint(); }
      else if (signedIn() && !isOpen()) { ev.preventDefault(); printPage(); }
    }
  }, true);
  var backPrev = window.appBack;
  window.appBack = function () { if (pvOpen()) { closePv(); return true; } return backPrev(); };

  var renderPrev = render;
  render = function () {
    renderPrev(); hookBrand(); shimFrames();
    var on = signedIn(), b = document.getElementById('ne-print');
    if (on) printBtn(); else { if (b) b.remove(); closePv(); }
  };
  render();
})();
