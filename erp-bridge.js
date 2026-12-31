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
    { h: 'archive', t: 'أرشيف المشاريع', i: ICO.arch, need: 'projArc' },
    { h: 'reports', t: 'التقارير الدورية', i: ICO.rep },
    { h: 'docs', t: 'البروتوكول وخطة العمل', i: ICO.doc },
    { h: 'minutes', t: 'محاضر الاجتماعات', i: ICO.users },
    { h: 'inbox', t: 'الكتب الواردة للقسم', i: ICO.mail || ICO.doc },
    { h: 'visits', t: 'الزيارات الميدانية', i: ICO.field, need: 'visits' },
    { h: 'pricing', t: 'تسعير المشاريع', i: ICO.grid, need: 'pricing' },
    { h: 'marketing', t: 'التسويق الشهري', i: ICO.mkt, need: 'swot' },
    { h: 'swot', t: 'تحليل SWOT', i: ICO.swot, need: 'swot' },
    { h: 'serials', t: 'سجل الأرقام التسلسلية', i: ICO.ser, need: 'serials' },
    { h: 'sheets', t: 'الجداول', i: ICO.grid, need: 'sheets' },
    { h: 'notices', t: 'إرسال إشعار / تبليغ', i: ICO.bell, need: 'notice' },
    { h: 'pubarc', t: 'أرشيف الإدارة', i: ICO.arch, need: 'mgr', fn: function () { if (window.neArchiveByDept) window.neArchiveByDept(); } }
  ];
  function org() { return (NE.field && NE.field.org) || null; }
  function fieldPerms() { return (NE.field && NE.field.perms) || []; }
  function myTools() { var p = fieldPerms(); var real = TOOLS.filter(function (x) { return x.k !== '*' && p.indexOf(x.k) >= 0; }); return real.length ? TOOLS.filter(function (x) { return x.k === '*' || p.indexOf(x.k) >= 0; }) : []; }
  function hasField() { return myTools().length > 0; }
  function canSerials() { var o = org(); return !!o && (o.isMgr || ['ops', 'eng', 'pur', 'sales', 'fin'].indexOf(o.dept) >= 0); }
  function myOffice() { var o = org(); return NE.field && o ? OFFICE.filter(function (x) { return x.need === 'serials' ? canSerials() : x.need === 'sheets' ? !!o.sheets : x.need === 'swot' ? !!o.swot : x.need === 'visits' ? !!o.visits : x.need === 'pricing' ? !!o.pricing : x.need === 'notice' ? !!o.notice : x.need === 'mgr' ? !!(o.isTop || o.isMgr) : x.need === 'projArc' ? o.projArc !== false : true; }) : []; }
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
    { t: 'الكتب الواردة للقسم', i: 'mail', go: 'o:inbox' },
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
      { t: 'تسعير المشاريع', i: 'calc', go: 'o:pricing', pricing: true },
      { t: 'المشاريع في مرحلة التسعير', i: 'proj', go: 'o:projects' },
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
      { t: 'الزيارات الميدانية', i: 'field', go: 'o:visits', visits: true },
      { t: 'التسويق الشهري', i: 'mkt', go: 'o:marketing', swot: true },
      { t: 'تحليل SWOT', i: 'swot', go: 'o:swot', swot: true },
      { t: 'مشروع جديد', i: 'add', go: 'o:new' },
      { t: 'المشاريع وموافقة الزبائن', i: 'proj', go: 'o:projects' },
      { t: 'العملاء وعروض الأسعار', i: 'users', go: 'r:/hr/crm', any: ['@SAL'] }] },
    { k: 'pur', t: 'إدارة المشتريات والتجارة العامة', i: 'cart', items: [
      { t: 'استمارات وطلبات المشتريات', i: 'form', go: 'r:/hr/forms?tab=dept:PUR', forms: true },
      { t: 'المخازن والمشتريات', i: 'box', go: 'r:/hr/stores', any: ['@PUR'] },
      { t: 'سجل الأرقام التسلسلية', i: 'ser', go: 'o:serials' },
      { t: 'برنامج الحسابات', i: 'calc', go: 'u:https://acc.altaka-field.com' }] },
    { k: 'leg', t: 'إدارة الشؤون القانونية', i: 'shield', items: [
      { t: 'مهام الشؤون القانونية — الأعمال الشهرية', i: 'tasks', go: 'o:legal/monthly' },
      { t: 'مهام الشؤون القانونية — الأعمال السنوية', i: 'tasks', go: 'o:legal/annual' },
      { t: 'استمارات وطلبات الشؤون القانونية', i: 'form', go: 'r:/hr/forms?tab=uforms', unit: 'LEG', forms: true }] }
  ];
  function deptItems(d) {
    var fp = fieldPerms();
    return d.items.concat(COMMON).filter(function (x) {
      if (x.eng && !engOk()) return false;
      if (x.fp && fp.indexOf(x.fp) < 0) return false;
      if (x.go === 'o:serials' && !canSerials()) return false;
      if (x.sheets && !(org() || {}).sheets) return false;
      if (x.swot && !(org() || {}).swot) return false;
      if (x.visits && !(org() || {}).visits) return false;
      if (x.pricing && !(org() || {}).pricing) return false;
      if (x.forms && !erpCan(['forms.use', 'forms.all', 'hr.view'])) return false;
      return erpCan(x.any);
    });
  }
  function myDepts() { var o = org(); if (!o) return []; var my = o.depts && o.depts.length ? o.depts : [o.dept]; return o.isTop ? DEPTS : DEPTS.filter(function (d) { return my.indexOf(d.k) >= 0; }); }
  // فتح استمارات وحدة تنظيمية محددة (للإدارات التي ليس لها تبويب ثابت في الاستمارات، مثل الشؤون القانونية)
  function openUnitForms(code) {
    var n = 0, tm = setInterval(function () {
      if (++n > 40) return clearInterval(tm);
      var f = [].slice.call(document.querySelectorAll('iframe')).filter(function (z) { return /\/hr\//.test(z.src || ''); })[0];
      try {
        var w = f && f.contentWindow, O = w && w.neFx && w.neFx.ORG, u = O && (O.units || []).filter(function (z) { return z.code === code; })[0];
        var el = u && w.document.querySelector('[data-act="neUfUnit"][data-u="' + u.id + '"]');
        if (el) { clearInterval(tm); el.click(); }
      } catch (e) { }
    }, 300);
  }
  function go(x, d) {
    var g = x.go.replace('{k}', d ? d.k : ''), t = g.slice(0, 1), v = g.slice(2);
    try { localStorage.setItem('ne.ctxDept', d ? d.k : ''); } catch (e) { }
    if (t === 'r') { closeField(); location.hash = '#' + v; if (x.unit) openUnitForms(x.unit); }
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
      a.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); if (x.fn) return x.fn(); openPanel(app, x.h, x.t); }, true);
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
    // الشاشة الرئيسية فقط: كانت بطاقات الإدارات تحلّ محل عدّادات «لوحة المراسلات» لأنها شبكة أزرار أيضاً
    if (!/^(#\/?(\?.*)?)?$/.test(location.hash || '')) return undefined;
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
    wrap.classList.remove('ne-hide'); document.documentElement.classList.add('ne-panel-open'); place(); closeNav(); navLink(); if (NE.onPanel) NE.onPanel();
  }
  function frameWin() { try { return wrap.querySelector('#ne-fframe').contentWindow; } catch (e) { return null; } }
  function openField(hash) { var t = TOOLS.filter(function (x) { return x.h === hash; })[0]; openPanel('field', hash || 'mytasks', t && t.t); }
  window.neOpenOffice = function (hash) { openPanel('office', hash || 'projects', 'المكتب'); };
  function closeField() { try { var fw = frameWin(); if (fw && fw.__neFlush) fw.__neFlush(); } catch (e) {} if (wrap) wrap.classList.add('ne-hide'); document.documentElement.classList.remove('ne-panel-open'); curKey = null; navLink(); if (NE.onPanel) NE.onPanel(); }
  function place() {
    if (!wrap) return;
    if (document.documentElement.classList.contains('nx-on')) { wrap.style.insetInlineStart = ''; return; } // الواجهة الجديدة تحدد المكان في erp-ui.css
    var aside = document.querySelector('#root aside');
    var w = aside && window.innerWidth > 900 ? aside.getBoundingClientRect().width : 0;
    wrap.style.insetInlineStart = w + 'px';
  }
  window.addEventListener('resize', place);

  /* واجهة برمجية للواجهة الجديدة (erp-ui.js): التعريفات والصلاحيات تبقى هنا مصدراً واحداً لا يتكرر */
  NE.api = {
    DEPTS: DEPTS, myDepts: myDepts, deptItems: deptItems, office: myOffice, tools: myTools, erpCan: erpCan, org: org,
    go: go, openPanel: openPanel, closePanel: closeField, panelOpen: isOpen, panelKey: function () { return isOpen() ? curKey : null; },
    panelTitle: function () { var t = wrap && wrap.querySelector('#ne-ftitle'); return t ? t.textContent : ''; },
    signedIn: signedIn, login: fieldLogin
  };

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
      '<button type="button" data-a="edit" title="تعديل نص المستند مباشرة، وتحديد فقرة لحذفها">✏️ <span>تعديل / حذف فقرات</span></button>' +
      '<button type="button" data-a="del" title="حذف الفقرة المحددة" style="display:none">🗑 <span>حذف المحدد</span></button>' +
      '<button type="button" data-a="undo" title="تراجع عن آخر حذف أو تعديل" style="display:none">↶ <span>تراجع</span></button>' +
      '<span class="ne-edfmt" style="display:none;align-items:center;gap:3px;flex-wrap:wrap">' +
      '<button type="button" data-f="down" title="تصغير الخط (للنص المظلَّل أو للفقرة المحددة)">A−</button><button type="button" data-f="up" title="تكبير الخط (للنص المظلَّل أو للفقرة المحددة)">A+</button>' +
      '<select data-f="size" title="حجم الخط" style="height:30px;border-radius:8px;border:1px solid #cfd9d4;font:inherit;font-size:13px"><option value="">الحجم</option>' + [12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36].map(function (z) { return '<option value="' + z + '">' + z + '</option>'; }).join('') + '</select>' +
      '<button type="button" data-f="bold" title="عريض"><b>B</b></button><button type="button" data-f="italic" title="مائل"><i>I</i></button><button type="button" data-f="underline" title="تسطير"><u>U</u></button>' +
      '<label title="لون الخط" style="display:inline-flex;align-items:center;gap:3px;padding:0 4px;cursor:pointer">لون<input type="color" data-f="color" value="#174138" style="width:22px;height:22px;border:0;padding:0;background:none"></label>' +
      '<button type="button" data-f="right" title="محاذاة لليمين">⇥</button><button type="button" data-f="center" title="توسيط">≡</button><button type="button" data-f="left" title="محاذاة لليسار">⇤</button>' +
      '</span>' +
      '<button type="button" data-a="land" title="تبديل اتجاه الورقة">⇄ <span>أفقي / عمودي</span></button>' +
      '<button type="button" class="pri" data-a="print" title="لحفظ المستند PDF اختر «حفظ بصيغة PDF» في نافذة الطباعة">🖨 <span>' + (ANDROID ? 'فتح للطباعة / PDF' : 'طباعة / PDF') + '</span></button></div>' +
      '<iframe id="ne-pvf" title="معاينة الطباعة"></iframe>';
    document.body.appendChild(pv);
    pv.addEventListener('mousedown', function (ev) { if (ev.target.closest && ev.target.closest('button[data-f]')) ev.preventDefault(); });
    pv.querySelector('select[data-f="size"]').addEventListener('change', function () { if (this.value) edFormat('px', +this.value); this.value = ''; });
    pv.querySelector('input[data-f="color"]').addEventListener('input', function () { edFormat('color', this.value); });
    pv.addEventListener('click', function (ev) {
      var fb = ev.target.closest && ev.target.closest('button[data-f]'); if (fb) return edFormat(fb.getAttribute('data-f'));
      var b = ev.target.closest && ev.target.closest('button[data-a]'); if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'close') closePv(); else if (a === 'print') { edSel(null); doPrint(); } else if (a === 'land') toggleLand();
      else if (a === 'edit') edToggle(); else if (a === 'del') edDelete(); else if (a === 'undo') edUndo();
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
    ED.on = false; ED.sel = null; ED.stack = []; edButtons();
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
  /* تعديل المستند في المعاينة قبل الطباعة (2026-12-08): تحرير النص مباشرة، وتحديد فقرة بالنقر ثم حذفها، والتراجع */
  var ED = { on: false, sel: null, stack: [] };
  function edDoc() { try { return frame().contentWindow.document; } catch (e) { return null; } }
  function edButtons() {
    if (!pv) return;
    var e = pv.querySelector('[data-a="edit"]'), d = pv.querySelector('[data-a="del"]'), u = pv.querySelector('[data-a="undo"]');
    if (e) { e.classList.toggle('pri', ED.on); e.querySelector('span').textContent = ED.on ? 'إنهاء التعديل' : 'تعديل / حذف فقرات'; }
    if (d) d.style.display = ED.on ? '' : 'none';
    var fm = pv.querySelector('.ne-edfmt'); if (fm) fm.style.display = ED.on ? 'inline-flex' : 'none';
    if (u) u.style.display = ED.on || ED.stack.length ? '' : 'none';
  }
  function edSel(el) {
    var d = edDoc(); if (!d) return;
    [].forEach.call(d.querySelectorAll('.ne-sel'), function (x) { x.classList.remove('ne-sel'); });
    ED.sel = el || null; if (el) el.classList.add('ne-sel');
  }
  var BLOCK = 'p,h1,h2,h3,h4,h5,h6,li,tr,table,ul,ol,blockquote,section,header,footer,figure,img,div';
  function edPick(t, d) {
    var el = t && t.closest ? t.closest(BLOCK) : null;
    // لا تُحدَّد الورقة كلها أو حاوياتها الكبيرة
    while (el && (el === d.body || el === d.documentElement || /(^|\s)(sheet|page|paper|doc)(\s|$)/.test(el.className || '') || (el.tagName === 'DIV' && el.querySelectorAll(BLOCK).length > 12))) el = null;
    return el;
  }
  function edToggle() {
    var d = edDoc(); if (!d || !d.body) return;
    ED.on = !ED.on;
    if (!d.getElementById('ne-edcss')) {
      var st = d.createElement('style'); st.id = 'ne-edcss';
      st.textContent = '.ne-sel{outline:2px dashed #c0392b!important;outline-offset:2px;background:rgba(192,57,43,.07)!important}body.ne-ed *:hover{outline:1px dotted #8fb5a6}@media print{.ne-sel{outline:none!important;background:none!important}body.ne-ed *:hover{outline:none!important}}';
      (d.head || d.documentElement).appendChild(st);
      d.addEventListener('click', function (ev) { if (!ED.on) return; try { if (!String(d.getSelection()).trim()) edRange = null; } catch (e) {} edSel(edPick(ev.target, d)); }, true);
      d.addEventListener('keydown', function (ev) { if (!ED.on) return; if ((ev.key === 'Delete') && ED.sel && !String(d.getSelection ? d.getSelection() : '').trim()) { ev.preventDefault(); edDelete(); } });
      d.addEventListener('input', function () { ED.stack.push({ typed: true }); edButtons(); });
      d.addEventListener('selectionchange', function () { try { var sl = d.getSelection(); if (sl && sl.rangeCount && String(sl).trim()) edRange = sl.getRangeAt(0).cloneRange(); } catch (e) {} });
    }
    d.designMode = ED.on ? 'on' : 'off';
    d.body.classList.toggle('ne-ed', ED.on);
    if (!ED.on) edSel(null);
    edButtons();
    if (ED.on) toastNE('اكتب مباشرة لتعديل النص، أو انقر فقرة لتحديدها ثم «حذف المحدد»');
  }
  function edDelete() {
    var d = edDoc(); if (!d) return;
    var txt = d.getSelection && String(d.getSelection()).trim();
    if (ED.sel && ED.sel.parentNode) {
      var el = ED.sel; ED.stack.push({ node: el, parent: el.parentNode, next: el.nextSibling });
      el.classList.remove('ne-sel'); el.parentNode.removeChild(el); ED.sel = null;
    } else if (txt) { d.execCommand('delete'); ED.stack.push({ typed: true }); }
    else { toastNE('انقر الفقرة التي تريد حذفها أولاً، أو ظلّل النص', true); return; }
    edButtons();
  }
  function edUndo() {
    var d = edDoc(); if (!d) return;
    var x = ED.stack.pop(); if (!x) return;
    if (x.node) { try { x.parent.insertBefore(x.node, x.next && x.next.parentNode === x.parent ? x.next : null); } catch (e) { x.parent.appendChild(x.node); } }
    else { var was = d.designMode; d.designMode = 'on'; d.execCommand('undo'); d.designMode = ED.on ? 'on' : was; }
    edButtons();
  }
  /* تنسيق قبل الطباعة (2026-12-16): حجم الخط ولونه وعريض/مائل/تسطير ومحاذاة — للنص المظلَّل، أو للفقرة المحددة بالنقر
     (العنوان، الموضوع، الجهة، النص، التوقيع… كلها قابلة للتعديل) */
  var edRange = null;
  function edFormat(k, v) {
    var d = edDoc(); if (!d || !ED.on) return toastNE('اضغط «تعديل / حذف فقرات» أولاً، ثم ظلّل النص أو انقر الفقرة', true);
    var w = d.defaultView, sel = d.getSelection(), has = sel && sel.rangeCount && String(sel).trim();
    if (!has && edRange) { try { sel.removeAllRanges(); sel.addRange(edRange); has = String(sel).trim(); } catch (e) {} }
    var target = ED.sel;
    function blockSize(el, px) { el.style.setProperty('font-size', px + 'px', 'important'); [].forEach.call(el.querySelectorAll('*'), function (x) { if (x.style && x.style.fontSize) x.style.fontSize = ''; }); }
    function cur(el) { return parseFloat(w.getComputedStyle(el).fontSize) || 16; }
    function wrapSize(px) {
      d.execCommand('styleWithCSS', false, false); d.execCommand('fontSize', false, '7');
      var made = [].slice.call(d.querySelectorAll('font[size="7"]')).map(function (f) { var sp = d.createElement('span'); sp.style.fontSize = px + 'px'; while (f.firstChild) sp.appendChild(f.firstChild); f.parentNode.replaceChild(sp, f); return sp; });
      if (made.length) { var r = d.createRange(); r.setStartBefore(made[0]); r.setEndAfter(made[made.length - 1]); sel.removeAllRanges(); sel.addRange(r); edRange = r.cloneRange(); }
    }
    if (k === 'up' || k === 'down' || k === 'px') {
      if (has) { var a = sel.anchorNode; a = a && a.nodeType === 3 ? a.parentNode : a; var base = a ? cur(a) : 16; wrapSize(k === 'px' ? v : Math.max(8, Math.round(base + (k === 'up' ? 2 : -2)))); }
      else if (target) blockSize(target, k === 'px' ? v : Math.max(8, Math.round(cur(target) + (k === 'up' ? 2 : -2))));
      else return toastNE('ظلّل النص أو انقر الفقرة التي تريد تغيير حجمها', true);
    } else if (k === 'color') {
      if (has) { d.execCommand('styleWithCSS', false, true); d.execCommand('foreColor', false, v); }
      else if (target) target.style.setProperty('color', v, 'important');
      else return toastNE('ظلّل النص أو انقر الفقرة أولاً', true);
    } else if (k === 'bold' || k === 'italic' || k === 'underline') {
      if (has) { d.execCommand('styleWithCSS', false, true); d.execCommand(k); }
      else if (target) { var P = { bold: ['font-weight', '800', '400'], italic: ['font-style', 'italic', 'normal'], underline: ['text-decoration', 'underline', 'none'] }[k]; var on = w.getComputedStyle(target).getPropertyValue(P[0]).indexOf(P[1] === '800' ? '' : P[1]) >= 0 && (P[1] !== '800' || parseInt(w.getComputedStyle(target).fontWeight, 10) >= 600); target.style.setProperty(P[0], on ? P[2] : P[1], 'important'); }
      else return toastNE('ظلّل النص أو انقر الفقرة أولاً', true);
    } else if (k === 'right' || k === 'center' || k === 'left') {
      var el = target || (has ? (function () { var n = sel.anchorNode; n = n && n.nodeType === 3 ? n.parentNode : n; return n && n.closest ? n.closest(BLOCK) : null; })() : null);
      if (!el) return toastNE('انقر الفقرة أولاً', true);
      el.style.setProperty('text-align', k, 'important'); if (getComputedStyle && /flex/.test(w.getComputedStyle(el).display)) el.style.setProperty('justify-content', k === 'center' ? 'center' : k === 'right' ? 'flex-start' : 'flex-end', 'important');
    }
    ED.stack.push({ typed: true }); edButtons();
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
    if (document.documentElement.classList.contains('nx')) { if (b) b.remove(); return; } // زر الطباعة في شريط أدوات الصفحة (erp-ui.js)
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
  /* ---------- 7) الكتب الرسمية: التوقيع والختم الإلكتروني + أقسام «نسخة منه إلى» وإرسال النسخ (2026-11-30) ----------
     - لوحة في صفحة الكتاب: توقيعي (رسم أو صورة)، توقيع الكتاب، الختم، وحالة النسخ المرسلة إلى الأقسام.
     - كاتب الكتاب يوقّعه تلقائياً (يمكن إيقافه)، والختم يظهر على الكتاب المعتمد الموقّع.
     - في نموذج الكتاب: زر «اختيار الأقسام» بجانب «نسخة منه إلى»، وبعد اعتماد الكتاب تُرسل نسخة إلى كل قسم مذكور.
     البيانات في البوابة: /api/mobile/office/esign/… */
  var ES = { archTried: {}, me: null, tree: null, letter: null, view: null, id: null, lastPoll: 0, busy: false };
  function gwTok() { return NE.field && NE.field.token; }
  function gw(method, path, body) {
    return fieldLogin().then(function () {
      return fetch('/api/mobile/office' + path, { method: method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + gwTok() }, body: body ? JSON.stringify(body) : undefined })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.message || 'تعذّر الطلب'); return j; }); });
    });
  }
  function gwSync(path) {
    if (!gwTok()) return null;
    try { var x = new XMLHttpRequest(); x.open('GET', '/api/mobile/office' + path, false); x.setRequestHeader('Authorization', 'Bearer ' + gwTok()); x.send(); return x.status === 200 ? JSON.parse(x.responseText) : null; } catch (e) { return null; }
  }
  function erpGet(path) {
    var t = NE.getToken && NE.getToken();
    return fetch(path, { headers: t ? { Authorization: 'Bearer ' + t } : {} }).then(function (r) { if (!r.ok) throw new Error('ERP ' + r.status); return r.json(); });
  }
  function hesc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nname(v) { return String(v || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^(م|د|أ|ا|السيد|المهندس|الدكتور)\.?\s+/, '').replace(/\s+/g, ' ').trim(); }
  function fmtT(t) { try { var d = new Date(t); return d.toLocaleDateString('en-GB') + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return t || ''; } }

  /* ===== جرس الإشعارات في شريط البرنامج العلوي (بجانب البحث) — 2026-12-14 =====
     يعرض التبليغات والإشعارات المرسلة للموظف (db.notifications عبر /api/mobile/notifications) مع عدد غير المقروء،
     ويُظهر تنبيهاً منبثقاً (وإشعار النظام على الهاتف/الحاسبة إن سُمح) عند وصول إشعار جديد. يعمل في البرنامج وتطبيق الهاتف. */
  var BELL = { list: [], open: false, seen: null, timer: null };
  function bellSeen() { if (BELL.seen) return BELL.seen; try { BELL.seen = JSON.parse(localStorage.getItem('ne.bellSeen') || '[]'); } catch (e) { BELL.seen = []; } return BELL.seen; }
  function bellSaveSeen() { try { localStorage.setItem('ne.bellSeen', JSON.stringify(BELL.seen.slice(-300))); } catch (e) { } }
  function bellCss() {
    if (document.getElementById('ne-bell-css')) return;
    var s = document.createElement('style'); s.id = 'ne-bell-css';
    s.textContent = '#ne-bell{position:relative;display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:10px;border:1px solid rgba(0,0,0,.08);background:#fff;color:#0f3d2e;cursor:pointer;flex:none;margin-inline:6px}#ne-bell:hover{background:#eef5f1}#ne-bell svg{width:20px;height:20px}' +
      '#ne-bell b{position:absolute;top:-6px;left:-6px;min-width:19px;height:19px;border-radius:10px;background:#c0392b;color:#fff;font:700 11px/19px system-ui;padding:0 5px;text-align:center}#ne-bell b:empty{display:none}#ne-bell.ring svg{animation:neRing 1s ease 2}@keyframes neRing{0%,100%{transform:rotate(0)}20%{transform:rotate(18deg)}40%{transform:rotate(-16deg)}60%{transform:rotate(10deg)}80%{transform:rotate(-6deg)}}' +
      '#ne-bellp{position:fixed;z-index:2147483100;top:58px;width:380px;max-width:calc(100vw - 16px);max-height:70vh;display:flex;flex-direction:column;background:#fff;border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.22);border:1px solid #e3ebe7;direction:rtl;overflow:hidden}' +
      '#ne-bellp .h{display:flex;align-items:center;gap:8px;padding:12px 14px;background:#0f3d2e;color:#fff}#ne-bellp .h b{flex:1;font-size:15px}#ne-bellp .h button{background:rgba(255,255,255,.16);color:#fff;border:0;border-radius:8px;padding:5px 9px;font:inherit;font-size:12.5px;cursor:pointer}' +
      '#ne-bellp .l{overflow:auto;flex:1}#ne-bellp .it{padding:11px 14px;border-bottom:1px solid #eef2f0;cursor:pointer}#ne-bellp .it.un{background:#f2f8f5}#ne-bellp .it.un .t::before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:#1e7a4f;margin-left:6px}' +
      '#ne-bellp .t{font-weight:800;color:#163a2e;font-size:14.5px}#ne-bellp .hi{color:#c0392b;font-size:11.5px;font-weight:800;margin-right:6px}#ne-bellp .bd{color:#3d4f48;font-size:13.5px;margin-top:4px;white-space:pre-wrap;line-height:1.7}#ne-bellp .it:not(.x) .bd{max-height:44px;overflow:hidden}#ne-bellp .m{color:#7a8a83;font-size:12px;margin-top:4px}' +
      '#ne-bellp .e{padding:34px 14px;text-align:center;color:#7a8a83}#ne-bellp .f{padding:9px 14px;border-top:1px solid #eef2f0;text-align:center}#ne-bellp .f a{color:#0f3d2e;font-weight:700;cursor:pointer;font-size:13.5px}' +
      '#ne-bellpop{position:fixed;z-index:2147483200;top:16px;left:50%;transform:translateX(-50%);width:420px;max-width:calc(100vw - 20px);background:#0f3d2e;color:#fff;border-radius:14px;box-shadow:0 16px 44px rgba(0,0,0,.3);padding:12px 16px;direction:rtl;cursor:pointer;animation:nePop .35s ease}#ne-bellpop small{opacity:.8}#ne-bellpop b{display:block;font-size:15px;margin:2px 0}#ne-bellpop p{margin:2px 0 0;font-size:13.5px;opacity:.95;max-height:60px;overflow:hidden}@keyframes nePop{from{transform:translate(-50%,-30px);opacity:0}to{transform:translate(-50%,0);opacity:1}}';
    document.head.appendChild(s);
  }
  function bellApi(method, path, body) {
    return fieldLogin().then(function () {
      return fetch('/api/mobile' + path, { method: method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + gwTok() }, body: body ? JSON.stringify(body) : undefined })
        .then(function (r) { if (r.status === 401) { NE.field = null; throw new Error('401'); } return r.json(); });
    });
  }
  function bellFmt(t) { try { var d = new Date(t); return d.toLocaleDateString('ar-IQ-u-nu-latn', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('ar-IQ-u-nu-latn', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function bellBadge() { if (NE.onBell) NE.onBell(); var b = document.getElementById('ne-bell'); if (!b) return; var n = BELL.list.filter(function (x) { return !x.read; }).length; b.querySelector('b').textContent = n ? (n > 99 ? '99+' : n) : ''; b.title = n ? n + ' إشعار غير مقروء' : 'الإشعارات'; }
  function bellMark(ids) { ids = ids.filter(Boolean); if (!ids.length) return; BELL.list.forEach(function (x) { if (ids.indexOf(x.id) >= 0) x.read = true; }); bellBadge(); bellApi('POST', '/notifications/read', { ids: ids }).catch(function () { }); }
  function bellDraw() {
    var p = document.getElementById('ne-bellp'); if (!p) return;
    var L = BELL.list, o = org();
    p.querySelector('.l').innerHTML = L.length ? L.map(function (x) {
      return '<div class="it' + (x.read ? '' : ' un') + '" data-id="' + hesc(x.id) + '"><div class="t">' + (x.priority === 'high' ? '<span class="hi">مهم</span>' : '') + hesc(x.title) + '</div>' + (x.body ? '<div class="bd">' + hesc(x.body) + '</div>' : '') + '<div class="m">' + hesc(x.from || '') + (x.fromUnit ? ' · ' + hesc(x.fromUnit) : '') + ' · ' + bellFmt(x.createdAt) + '</div></div>';
    }).join('') : '<div class="e">لا توجد إشعارات</div>';
    p.querySelector('.f').innerHTML = o && o.notice ? '<a data-k="send">📢 إرسال إشعار / تبليغ</a>' : '';
    [].forEach.call(p.querySelectorAll('.it'), function (el) { el.onclick = function () { el.classList.toggle('x'); el.classList.remove('un'); bellMark([el.getAttribute('data-id')]); }; });
    var s = p.querySelector('[data-k="send"]'); if (s) s.onclick = function () { bellClose(); openPanel('office', 'notices', 'المكتب'); };
  }
  function bellClose() { var p = document.getElementById('ne-bellp'); if (p) p.remove(); BELL.open = false; }
  function bellToggle() {
    if (NE.openNotify) return NE.openNotify();
    if (BELL.open) return bellClose();
    var b = document.getElementById('ne-bell'); if (!b) return;
    var p = document.createElement('div'); p.id = 'ne-bellp';
    p.innerHTML = '<div class="h"><b>🔔 الإشعارات</b><button type="button" data-k="all">تحديد الكل كمقروء</button><button type="button" data-k="x">✕</button></div><div class="l"><div class="e">جارٍ التحميل…</div></div><div class="f"></div>';
    document.body.appendChild(p); BELL.open = true;
    var r = b.getBoundingClientRect(), w = Math.min(380, window.innerWidth - 16);
    p.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; p.style.top = (r.bottom + 8) + 'px';
    p.querySelector('[data-k="x"]').onclick = bellClose;
    p.querySelector('[data-k="all"]').onclick = function () { bellMark(BELL.list.filter(function (x) { return !x.read; }).map(function (x) { return x.id; })); bellDraw(); };
    bellDraw(); bellPoll();
    try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (e) { }
    setTimeout(function () { document.addEventListener('mousedown', function h(ev) { if (!BELL.open) return document.removeEventListener('mousedown', h); var pp = document.getElementById('ne-bellp'); if (pp && !pp.contains(ev.target) && !document.getElementById('ne-bell').contains(ev.target)) { bellClose(); document.removeEventListener('mousedown', h); } }); }, 0);
  }
  function bellAlert(x) {
    var old = document.getElementById('ne-bellpop'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'ne-bellpop';
    d.innerHTML = '<small>🔔 إشعار جديد' + (x.from ? ' من ' + hesc(x.from) : '') + '</small><b>' + (x.priority === 'high' ? '⚠ ' : '') + hesc(x.title) + '</b>' + (x.body ? '<p>' + hesc(x.body) + '</p>' : '');
    d.onclick = function () { d.remove(); if (!BELL.open) bellToggle(); };
    document.body.appendChild(d); setTimeout(function () { if (d.parentNode) d.remove(); }, x.priority === 'high' ? 15000 : 9000);
    var b = document.getElementById('ne-bell'); if (b) { b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); }
    try { var A = window.AudioContext || window.webkitAudioContext; if (A) { var c = new A(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; g.gain.value = .08; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + .18); } } catch (e) { }
    try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (e) { }
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.notify === 'function') window.AndroidBridge.notify(String(x.id), x.title, (x.from ? x.from + ': ' : '') + (x.body || ''));
      else if (window.Notification && Notification.permission === 'granted' && document.hidden !== false) new Notification('🔔 ' + x.title, { body: (x.body || '').slice(0, 180), tag: x.id, icon: '/app/icon-192.png' });
    } catch (e) { }
  }
  function bellPoll() {
    if (!signedIn() || !(NE.getToken && NE.getToken())) return;
    bellApi('GET', '/notifications').then(function (j) {
      BELL.list = (j && j.notifications) || [];
      // تطبيق أندرويد: تسجيل الجلسة ليفحص الإشعارات في الخلفية ويعرضها في شريط الهاتف حتى والتطبيق مغلق
      try { if (window.AndroidBridge && window.AndroidBridge.setSession && gwTok() && BELL.sess !== gwTok()) { window.AndroidBridge.setSession(location.origin, gwTok()); BELL.sess = gwTok(); } } catch (e) { }
      var seen = bellSeen(), first = !seen.length && !localStorage.getItem('ne.bellInit');
      var fresh = BELL.list.filter(function (x) { return !x.read && seen.indexOf(x.id) < 0; });
      BELL.list.forEach(function (x) { if (seen.indexOf(x.id) < 0) seen.push(x.id); }); bellSaveSeen();
      try { localStorage.setItem('ne.bellInit', '1'); } catch (e) { }
      if (!first && fresh.length) bellAlert(fresh[0]);
      bellBadge(); if (BELL.open) bellDraw();
    }).catch(function () { });
  }
  function bellMount() {
    if (!signedIn()) { var o0 = document.getElementById('ne-bell'); if (o0) o0.remove(); bellClose(); return; }
    if (document.documentElement.classList.contains('nx')) { // الواجهة الجديدة ترسم الجرس ولوحة الإشعارات بنفسها
      var o1 = document.getElementById('ne-bell'); if (o1) o1.remove(); bellCss(); bellStart(); return;
    }
    var ex = document.getElementById('ne-bell');
    if (ex && !(ex.classList.contains('fx'))) return;
    var cands = [].slice.call(document.querySelectorAll('#root header button, #root header div, #root header input, #root button, #root input')).filter(function (el) { return /ابحث أو|Ctrl\s*K|بحث/.test((el.textContent || '') + ' ' + (el.placeholder || '')) && el.getBoundingClientRect().top < 90 && el.getBoundingClientRect().height > 0; });
    var anchor = cands.sort(function (a, b) { return a.textContent.length - b.textContent.length; })[0];
    if (!anchor && ex) return;           // الجرس العائم موجود في صفحة بلا شريط بحث (الرئيسية)
    if (anchor && ex) ex.remove();       // ظهر شريط البحث: نقل الجرس إلى جانبه
    while (anchor && anchor.parentElement && anchor.parentElement.getBoundingClientRect().width < anchor.getBoundingClientRect().width + 30 && anchor.parentElement.tagName !== 'HEADER') anchor = anchor.parentElement;
    bellCss();
    var b = document.createElement('button'); b.type = 'button'; b.id = 'ne-bell'; b.title = 'الإشعارات';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg><b></b>';
    b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); bellToggle(); };
    if (anchor) anchor.parentNode.insertBefore(b, anchor);
    else { b.classList.add('fx'); b.style.cssText = 'position:fixed;top:12px;left:14px;z-index:2147482000;box-shadow:0 4px 14px rgba(0,0,0,.15)'; document.body.appendChild(b); }
    bellBadge(); bellStart();
  }
  function bellStart() {
    if (!BELL.timer) { bellPoll(); BELL.timer = setInterval(bellPoll, 45000); document.addEventListener('visibilitychange', function () { if (!document.hidden) bellPoll(); }); }
  }
  window.neBell = { poll: bellPoll, open: bellToggle, list: function () { return BELL.list; }, mark: bellMark };
  setInterval(function () { try { bellMount(); } catch (e) { } }, 1500);

  function toastNE(msg, bad) {
    var t = document.createElement('div'); t.className = 'ne-toast' + (bad ? ' bad' : ''); t.textContent = msg; document.body.appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, 3200); setTimeout(function () { t.remove(); }, 3700);
  }
  // الختم الافتراضي (يُستبدل بصورة ختم الشركة إن رُفعت)
  function defaultStamp(sub) {
    var top = 'شركة الطاقة الوطنية للمقاولات والتجارة العامة والطاقة المتجددة', c = '#1f4e9c';
    if (sub) {
      var w = String(sub).replace(/[<>&"]/g, '').split(/\s+/), l1 = [], l2 = [];
      w.forEach(function (x) { ((l1.join(' ').length + x.length < 15) && !l2.length ? l1 : l2).push(x); });
      var t1 = l1.join(' '), t2 = l2.join(' ').slice(0, 22);
      var svd = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200"><defs><path id="a" d="M100,100 m-74,0 a74,74 0 1,1 148,0 a74,74 0 1,1 -148,0"/></defs>' +
        '<circle cx="100" cy="100" r="96" fill="none" stroke="' + c + '" stroke-width="4"/><circle cx="100" cy="100" r="88" fill="none" stroke="' + c + '" stroke-width="1.5"/><circle cx="100" cy="100" r="58" fill="none" stroke="' + c + '" stroke-width="1.5"/>' +
        '<text font-family="Tahoma,Arial" font-size="12.5" font-weight="700" fill="' + c + '"><textPath href="#a" startOffset="50%" text-anchor="middle">' + top + '</textPath></text>' +
        '<text x="100" y="' + (t2 ? 88 : 98) + '" text-anchor="middle" font-family="Tahoma,Arial" font-size="13" font-weight="700" fill="' + c + '">' + t1 + '</text>' +
        (t2 ? '<text x="100" y="106" text-anchor="middle" font-family="Tahoma,Arial" font-size="12" font-weight="700" fill="' + c + '">' + t2 + '</text>' : '') +
        '<text x="100" y="126" text-anchor="middle" font-family="Arial" font-size="9.5" font-weight="700" fill="' + c + '">ALTAKA-ALWATANIYAH</text></svg>';
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svd);
    }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200"><defs><path id="a" d="M100,100 m-74,0 a74,74 0 1,1 148,0 a74,74 0 1,1 -148,0"/></defs>' +
      '<circle cx="100" cy="100" r="96" fill="none" stroke="' + c + '" stroke-width="4"/><circle cx="100" cy="100" r="88" fill="none" stroke="' + c + '" stroke-width="1.5"/><circle cx="100" cy="100" r="58" fill="none" stroke="' + c + '" stroke-width="1.5"/>' +
      '<text font-family="Tahoma,Arial" font-size="12.5" font-weight="700" fill="' + c + '"><textPath href="#a" startOffset="50%" text-anchor="middle">' + top + '</textPath></text>' +
      '<text x="100" y="88" text-anchor="middle" font-family="Tahoma,Arial" font-size="15" font-weight="700" fill="' + c + '">الختم الرسمي</text>' +
      '<text x="100" y="108" text-anchor="middle" font-family="Arial" font-size="10.5" font-weight="700" fill="' + c + '">ALTAKA-ALWATANIYAH</text>' +
      '<text x="100" y="126" text-anchor="middle" font-family="Tahoma,Arial" font-size="11" fill="' + c + '">العراق — بابل</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  // الطباعة: التوقيعات والختم على الكتاب
  var SIG_CSS = '<style>.ltr-sign.ne-esig{display:flex;flex-wrap:wrap;gap:26px;justify-content:flex-end;align-items:flex-end}.ltr-sign.ne-esig>div{position:relative;text-align:center;min-width:170px}' +
    '.ne-sig-img{display:block;height:64px;max-width:200px;margin:0 auto -10px;object-fit:contain}.ne-stamp{position:absolute;width:116px;height:116px;top:-58px;right:-78px;opacity:.86;transform:rotate(-11deg);pointer-events:none;object-fit:contain}' +
    '.ltr-sign.ne-esig .has-sig .sig-line{height:2mm}.ne-sig-meta{display:block;font-size:9px;color:#5c6f68;margin-top:3px;direction:rtl}.ne-sig-role{display:block;font-size:9.5px;color:#7a8a84}</style>';
  function injectSigns(html, L, d) {
    var signs = (d && d.signs) || []; if (!signs.length) return html;
    var main = null, others = [];
    signs.forEach(function (x) { if (!main && L.signName && nname(x.name) === nname(L.signName)) main = x; else others.push(x); });
    if (!main && !L.signName && others.length) main = others.shift();
    var issued = L.status === 'issued' && !!L.number;
    var meta = function (x) { return '<span class="ne-sig-meta">موقّع إلكترونياً · ' + hesc(fmtT(x.at)) + ' · رمز ' + hesc(x.code) + '</span>'; };
    var box = function (x, name, title, role, stamp) {
      if (x && x.stampDept) stamp = x.stampImg || defaultStamp(x.stampDept);
      else if (stamp) stamp = d.stamp || defaultStamp();
      if (x && x.stampDept && !role) role = 'وختم ' + x.stampDept;
      return '<div' + (x ? ' class="has-sig"' : '') + '>' + (stamp ? '<img class="ne-stamp" src="' + stamp + '" alt="">' : '') + (x ? '<img class="ne-sig-img" src="' + x.img + '" alt="">' : '') +
        '<div class="sig-line"></div><b>' + hesc(name) + '</b><small>' + hesc(title) + '</small>' + (role ? '<span class="ne-sig-role">' + hesc(role) + '</span>' : '') + (x ? meta(x) : '') + '</div>';
    };
    var blk = '<div class="ltr-sign ne-esig">' + others.map(function (x) { return box(x, x.name, x.title, x.stampDept ? 'توقيع وختم ' + x.stampDept : 'توقيع إلكتروني', false); }).join('') +
      box(main, L.signName || (main && main.name) || '', L.signTitle || (main && main.title) || '', '', issued) + '</div>';
    var out = html.replace(/<div class="ltr-sign">[\s\S]*?<\/small><\/div><\/div>/, blk);
    return out.replace('</head>', SIG_CSS + '</head>');
  }
  /* ===== تصميم الكتاب الرسمي الجديد (النموذج 4 «روح الشعار» بخط Dubai) + رمز QR برابط صفحة التحقق — 2026-12-16 =====
     التنسيق فقط: المحتوى (الجهة، العدد، التاريخ، الموضوع، النص، الموقّع، نسخة منه إلى، التواقيع والأختام) كما في الكتاب.
     - الشعار وحده في الوسط، الاسم العربي يميناً والإنكليزي يساراً، خط فاصل مضيء، و«إلى / الجهة» على سطر واحد.
     - «م / الموضوع» في الوسط، والتحية في أول النص، وعبارة «مع فائق التقدير…» في آخره تُنسّقان كعنوانين.
     - رمز QR يحمل رابط صفحة التحقق العامة /app/tools/verify.html، ومعه رمز التحقق، ثم معلومات الاتصال وخط أسفل مضيء. */
  var LV2_ORIGIN = 'https://app.altaka-field.com';
  function verifyUrl(L) { return LV2_ORIGIN + '/app/tools/verify.html?n=' + encodeURIComponent(L.number || '') + '&c=' + encodeURIComponent(L.verifyCode || ''); }
  var LV2_GRAD = '<defs><linearGradient id="LG_m" x1="0" x2="1"><stop offset="0" stop-color="#0f2e27"/><stop offset=".2" stop-color="#174138"/><stop offset=".43" stop-color="#2f7a4c"/><stop offset=".52" stop-color="#8fe39a"/><stop offset=".6" stop-color="#3f9a5a"/><stop offset=".82" stop-color="#174138"/><stop offset="1" stop-color="#0f2e27"/></linearGradient>' +
    '<linearGradient id="LG_s" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>' +
    '<filter id="LG_gl" x="-20%" y="-300%" width="140%" height="700%"><feGaussianBlur stdDeviation="2.2"/></filter></defs>';
  var LV2_SEP = '<svg viewBox="0 0 700 40" preserveAspectRatio="none">' + LV2_GRAD + '<rect x="10" y="18.5" width="680" height="3" rx="1.5" fill="#63C76D" opacity=".55" filter="url(#LG_gl)"/><rect x="10" y="19" width="680" height="2" rx="1" fill="url(#LG_m)"/></svg>';
  var LV2_BAND = '<svg viewBox="0 0 794 42" preserveAspectRatio="none">' + LV2_GRAD.replace(/LG_/g, 'LB_') + '<rect x="90" y="19" width="614" height="8" rx="4" fill="#63C76D" opacity=".6" filter="url(#LB_gl)"/><rect x="90" y="20" width="614" height="6" rx="3" fill="url(#LB_m)"/><rect x="90" y="20" width="614" height="6" rx="3" fill="url(#LB_s)"/></svg>';
  var LV2_CSS = "*{box-sizing:border-box}@page{size:A4;margin:10mm 0 6mm}@page:first{margin:0}html,body{margin:0;padding:0;background:#fff}" +
    "body{-webkit-print-color-adjust:exact;print-color-adjust:exact;color:#232b28;font-family:'Dubai','Segoe UI',Tahoma,sans-serif}" +
    ".toolbar{position:sticky;top:0;z-index:9;display:flex;gap:10px;align-items:center;padding:8px 14px;background:#174138;color:#fff;font-size:14px}.toolbar .hint{flex:1;opacity:.75;font-size:12px}.toolbar button{font:inherit;border:0;border-radius:8px;padding:6px 14px;cursor:pointer;background:#fff;color:#174138}.toolbar button.pri{background:#63C76D;color:#fff}" +
    "@media screen{body{background:#e6ebe9}.page{margin:14px auto;box-shadow:0 2px 14px rgba(0,0,0,.15);background:#fff}}@media print{.toolbar{display:none!important}.page{margin:0;box-shadow:none}}" +
    ".page{width:210mm;min-height:296.5mm;position:relative;display:flex;flex-direction:column;padding:12mm 15mm 0}" +
    ".hd{display:grid;grid-template-columns:1fr 30mm 1fr;align-items:center;gap:4mm}.hd .ar{text-align:right}.hd .en{text-align:left;direction:ltr}" +
    ".hd .lg{display:flex;justify-content:center}.hd .lg img{width:26mm;height:auto;display:block}" +
    ".hd b,.hd span{display:block;white-space:nowrap}" +
    ".hd .ar b{font-weight:800;font-size:38px;color:#174138;line-height:1.15}.hd .ar span{font-size:14.5px;font-weight:700;color:#174138;margin-top:1mm}" +
    ".hd .en b{font-weight:700;font-size:20px;color:#174138;letter-spacing:.8px}.hd .en span{font-size:9.8px;font-weight:600;color:#174138;margin-top:2mm}" +
    ".sepx{height:9mm;margin:3mm -2mm 6mm}.sepx svg{width:100%;height:100%;display:block}" +
    ".top{display:flex;justify-content:space-between;align-items:flex-start;gap:8mm}" +
    ".to{display:flex;align-items:baseline;gap:1.5mm;font-size:26px;font-weight:800;color:#111;line-height:1.35}.to .l{color:#63C76D;font-weight:400;white-space:nowrap}" +
    ".no{min-width:50mm;font-size:15px;position:relative;padding-right:5mm;flex:none}.no:before{content:'';position:absolute;right:0;top:0;bottom:0;width:2.4mm;background:linear-gradient(#174138 0 50%,#63C76D 50%);transform:skewY(-20deg)}" +
    ".no div{display:flex;justify-content:space-between;gap:6mm;padding:2mm 3.5mm}.no div+div{border-top:1px solid #e5ece8}.no span{color:#5d6e67;font-weight:500;white-space:nowrap}.no b{font-weight:700;color:#174138;white-space:nowrap;direction:ltr;unicode-bidi:isolate}" +
    ".ltype{text-align:center;font-size:17px;font-weight:700;color:#2e9a45;margin-top:6mm}" +
    ".subj{text-align:center;font-size:25px;font-weight:800;color:#174138;margin:10mm 0 8mm}" +
    ".body{font-size:19px;line-height:2}.body p{margin:0 0 3.2mm;text-align:justify;white-space:pre-line}.body .greet{font-size:21px;font-weight:700;color:#174138}.body.rich{white-space:pre-wrap;text-align:justify}.body.rich ul,.body.rich ol{padding-right:7mm;margin:1mm 0}" +
    ".regards{text-align:center;font-size:25px;font-weight:800;color:#174138;margin:8mm 0 2mm}" +
    ".ltr-sign{display:flex;justify-content:flex-end;break-inside:avoid}.ltr-sign>div{text-align:center;min-width:72mm}.ltr-sign .sig-line{height:20mm}" +
    ".ltr-sign b{display:block;font-size:24px;font-weight:800;color:#111}.ltr-sign small{display:block;font-size:17px;font-weight:700;color:#2e9a45}" +
    ".cc{font-size:15px;color:#444;margin-top:4mm;break-inside:avoid}.cc b{color:#174138}.cc ul{margin:1.5mm 0 0;padding-right:6mm}" +
    ".grow{flex:1}.tail{break-inside:avoid}" +
    ".foot{display:flex;align-items:flex-end;justify-content:flex-end;margin:0 0 3mm}" +
    ".verify{display:flex;align-items:center;gap:3mm;direction:ltr}.verify .q svg{width:19mm;height:19mm;display:block}" +
    ".verify .t{direction:rtl;text-align:right;line-height:1.5;font-size:12.5px;color:#4C4C4C}.verify .t b{color:#174138;font-size:14px}.verify code{font-family:inherit;color:#174138;font-weight:700;letter-spacing:1px}" +
    ".contact{display:flex;justify-content:space-between;align-items:center;gap:2.5mm;white-space:nowrap;padding:2.6mm 0 3mm;font-size:14px;color:#0f2e27;font-weight:700}" +
    ".contact span{display:inline-flex;align-items:center;gap:1.8mm}.contact .ltr{direction:ltr;unicode-bidi:isolate;font-size:14px;font-weight:700;letter-spacing:.2px}" +
    ".contact i{width:6.4mm;height:6.4mm;border-radius:1.6mm;background:#174138;display:inline-flex;align-items:center;justify-content:center;flex:none}.contact i svg{width:4.2mm;height:4.2mm;display:block}" +
    ".band{position:relative;height:11mm;margin:0 -15mm}.band svg{position:absolute;inset:0;width:100%;height:100%;display:block}" +
    ".mark{position:fixed;top:42%;left:50%;transform:translate(-50%,-50%) rotate(-28deg);font-size:110px;font-weight:800;color:rgba(23,65,56,.07);pointer-events:none;white-space:nowrap}" +
    ".mark.cx{color:rgba(190,30,30,.16);border:6px solid rgba(190,30,30,.22);padding:0 30px;border-radius:14px}";
  // أيقونات واضحة لمعلومات الاتصال أسفل الكتاب (أبيض على مربع أخضر داكن)
  var LV2_SV = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
  var LV2_IC = {
    phone: LV2_SV('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>'),
    pin: LV2_SV('<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>'),
    mail: LV2_SV('<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="m3 7 9 6.5L21 7"/>'),
    web: LV2_SV('<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c2.6 2.7 3.9 5.9 3.9 9.5s-1.3 6.8-3.9 9.5c-2.6-2.7-3.9-5.9-3.9-9.5s1.3-6.8 3.9-9.5z"/>')
  };
  function neLetterV2(L, opt) {
    var P = window.NEPrint || {}, esc = P.esc || hesc, dmy = P.dmy || function (x) { return x || ''; }, CO = P.company || {};
    var draft = !L.number || opt.draft || (L.status !== 'issued' && L.status !== 'cancelled');
    var incoming = L.direction === 'in';
    var party = String((incoming ? L.fromParty : L.toParty) || '').replace(/^\s*(إلى|الى|من)\s*\/?\s*/, '')
      .split('\n').map(function (x) { return x.replace(/[\s,،.-]*(ال)?محترم(ون|ين|ة|ات)?[\s.،]*$/, '').trim(); }).filter(Boolean);
    var cc = String(L.cc || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    var lines = String(L.body || '').replace(/\r/g, '').split('\n');
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    var greet = '', regards = '';
    if (lines.length && /^\s*(تحية|تحيه|السلام عليكم|بعد التحية)/.test(lines[0]) && lines[0].trim().length <= 60) greet = lines.shift().trim();
    if (lines.length && /^\s*(مع|ولكم|وتفضلوا)\s.*(التقدير|الاحترام|التحيات|الشكر)/.test(lines[lines.length - 1]) && lines[lines.length - 1].trim().length <= 70) regards = lines.pop().trim();
    var rich = null; try { rich = window.__neRichGet ? window.__neRichGet(L.body) : null; } catch (e) { rich = null; }
    var paras = lines.join('\n').split(/\n\s*\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    var addr = /الحلة|شارع/.test(CO.address || '') ? CO.address : 'الحلة – شارع 40 – قرب حلويات السموأل';
    var email = String(CO.email || 'info@altaka-alwatania.iq').toLowerCase(), web = String(CO.web || 'www.altaka-alwatania.iq').toLowerCase();
    // اسم الجهة الطويل: يُصغَّر خطه ليبقى مع «إلى /» على سطر واحد (حتى 18px، وبعدها يلتف)
    var toLen = 6 + party.reduce(function (m, x) { return Math.max(m, x.length); }, 0), toPx = Math.max(18, Math.min(26, Math.floor(460 / (toLen * 0.44))));
    var toFit = toPx < 26 ? ' style="font-size:' + toPx + 'px"' : '';
    var rows = '<div><span>العدد</span><b>' + esc(L.number || 'يُرقَّم عند الاعتماد') + '</b></div><div><span>التاريخ</span><b>' + esc(dmy(L.date)).replace(/\//g, ' / ') + '</b></div>' +
      (L.refNumber ? '<div><span>إشارة</span><b>' + esc(L.refNumber) + (L.refDate ? ' · ' + esc(dmy(L.refDate)) : '') + '</b></div>' : '') +
      (opt.files ? '<div><span>المرفقات</span><b>' + esc(opt.files) + '</b></div>' : '');
    var qr = (!draft && L.verifyCode && P.qrSvg) ? P.qrSvg(verifyUrl(L), 72) : '';
    var title = (draft ? 'مسودة — ' : 'كتاب ') + (L.number || L.subject || '');
    var body =
      '<div class="hd"><div class="ar"><b>الطاقة الوطنية</b><span>للمقاولات والتجارة العامة والطاقة المتجددة</span></div>' +
      '<div class="lg"><img src="' + location.origin + '/ext/img/mark.png" alt=""></div>' +
      '<div class="en"><b>' + esc(CO.en || 'ALTAKA-ALWATANIYAH') + '</b><span>' + esc(CO.enSub || 'General Contracting · Trading · Renewable Energy') + '</span></div></div>' +
      '<div class="sepx">' + LV2_SEP + '</div>' +
      '<div class="top"><div class="to"' + toFit + '><span class="l">' + (incoming ? 'من / ' : 'إلى / ') + '</span><span class="n">' + party.map(esc).join('<br>') + '</span></div><div class="no">' + rows + '</div></div>' +
      (L.type && L.type !== 'كتاب رسمي' ? '<div class="ltype">' + esc(L.type) + '</div>' : '') +
      '<div class="subj">م / ' + esc(L.subject || '') + '</div>' +
      (rich ? '<div class="body rich">' + rich + '</div>' : '<div class="body">' + (greet ? '<p class="greet">' + esc(greet) + '</p>' : '') + paras.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div>' +
      (regards ? '<div class="regards">' + esc(regards) + '</div>' : '')) +
      '<div class="ltr-sign"><div><div class="sig-line"></div><b>' + esc(L.signName || '') + '</b><small>' + esc(L.signTitle || '') + '</small></div></div>' +
      (cc.length ? '<div class="cc"><b>نسخة منه إلى:</b><ul>' + cc.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<div class="grow"></div><div class="tail">' +
      (qr ? '<div class="foot"><div class="verify"><div class="q">' + qr + '</div><div class="t"><b>للتحقق من صحة الكتاب</b><br>امسح الرمز أو أدخل الرقم ورمز التحقق<br><code>' + esc(L.verifyCode) + '</code></div></div></div>' : '') +
      '<div class="contact"><span><i>' + LV2_IC.phone + '</i><b class="ltr">' + esc(CO.phone || '+964 776 565 6559') + '</b></span><span><i>' + LV2_IC.pin + '</i>' + esc(addr) + '</span>' +
      '<span><i>' + LV2_IC.mail + '</i><b class="ltr">' + esc(email) + '</b></span><span><i>' + LV2_IC.web + '</i><b class="ltr">' + esc(web) + '</b></span></div>' +
      '<div class="band">' + LV2_BAND + '</div></div>';
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(title) + '</title><base href="' + location.origin + '/"><style>' + LV2_CSS + '</style></head><body>' +
      '<div class="toolbar"><b>' + esc(title) + '</b><span class="hint">لحفظه PDF اختر «حفظ بصيغة PDF» في نافذة الطباعة</span><button class="pri" onclick="window.print()">طباعة / PDF</button><button onclick="window.close()">إغلاق</button></div>' +
      '<div class="page">' + body + '</div>' +
      (L.status === 'cancelled' ? '<div class="mark cx">مُلغى</div>' : (draft ? '<div class="mark">مسودة</div>' : '')) +
      (opt.official ? '<script>window.onload=function(){setTimeout(function(){window.print()},450)}<\/script>' : '') +
      '</body></html>';
  }
  // تسجيل الكتاب الصادر في البوابة (بعد تحقق البوابة نفسها منه في ERP) حتى تعمل صفحة التحقق العامة عند مسح الرمز
  var LV2_REG = {};
  function regLetter(L) {
    if (!L || !L.number || !L.verifyCode || (L.status !== 'issued' && L.status !== 'cancelled')) return;
    var k = L.number + '|' + L.verifyCode + '|' + L.status; if (LV2_REG[k]) return; LV2_REG[k] = 1;
    var t = NE.getToken && NE.getToken(); if (!t) { delete LV2_REG[k]; return; }
    fieldLogin().then(function () {
      return fetch('/api/mobile/office/esign/letter-reg', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + gwTok(), 'X-ERP-Auth': t }, body: JSON.stringify({ number: L.number, code: L.verifyCode }) });
    }).then(function (r) { if (!r || !r.ok) delete LV2_REG[k]; }, function () { delete LV2_REG[k]; });
  }
  /* ===== محرّر نص الكتاب الرسمي (2026-12-16) =====
     في نموذج «كتاب جديد» وتعديل الكتاب: شريط أدوات فوق النص (عريض، مائل، تسطير، حجم الخط وتكبيره وتصغيره، لون الخط والتظليل،
     المحاذاة، القوائم، تراجع/إعادة، مسح التنسيق، مسح النص). ERP يحفظ النص العادي كما هو، والتنسيق يُحفظ في البوابة
     مربوطاً ببصمة النص (/esign/rich)، فيظهر في الطباعة والنسخة الرسمية المؤرشفة ما دام النص لم يتغيّر من خارج المحرّر. */
  function richHash(s) {
    s = richNorm(s); var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return ('00000000' + (h2 >>> 0).toString(16)).slice(-8) + ('00000000' + (h1 >>> 0).toString(16)).slice(-8);
  }
  function richNorm(s) { return String(s || '').replace(/\r/g, '').replace(/ /g, ' ').split('\n').map(function (x) { return x.replace(/\s+$/, ''); }).join('\n').replace(/^\n+|\n+$/g, ''); }
  var RICH_TAGS = { P: 1, DIV: 1, BR: 1, B: 1, STRONG: 1, I: 1, EM: 1, U: 1, SPAN: 1, UL: 1, OL: 1, LI: 1, FONT: 1, S: 1, STRIKE: 1, SUB: 1, SUP: 1 };
  var RICH_CSS = ['color', 'background-color', 'font-size', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'text-align'];
  function richClean(html) {
    // يُحلَّل في مستند خامل (لا يحمّل الصور ولا ينفّذ onerror)، لا في الصفحة الحية
    var idoc = document.implementation.createHTMLDocument(''), box = idoc.createElement('div'); box.innerHTML = String(html || '');
    (function walk(n) {
      [].slice.call(n.childNodes).forEach(function (c) {
        if (c.nodeType === 3) return;
        if (c.nodeType !== 1 || !RICH_TAGS[c.tagName]) { if (c.nodeType === 1 && !/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META)$/.test(c.tagName)) { walk(c); while (c.firstChild) n.insertBefore(c.firstChild, c); } n.removeChild(c); return; }
        var keep = [];
        if (c.style) RICH_CSS.forEach(function (k) { var v = c.style.getPropertyValue(k); if (v && !/url|expression|javascript/i.test(v)) keep.push(k + ':' + v); });
        if (c.tagName === 'FONT') { var col = c.getAttribute('color'); if (col && /^#?[\w(),.\s%]+$/.test(col)) keep.push('color:' + col); var sp = idoc.createElement('span'); while (c.firstChild) sp.appendChild(c.firstChild); n.replaceChild(sp, c); c = sp; }
        [].slice.call(c.attributes).forEach(function (a) { c.removeAttribute(a.name); });
        if (keep.length) c.setAttribute('style', keep.join(';'));
        walk(c);
      });
    })(box);
    return box.innerHTML;
  }
  function richGet(text) { var t = richNorm(text); if (!t) return null; var r = gwSync('/esign/rich/' + richHash(t)); return r && r.html && richNorm(r.text) === t ? richClean(r.html) : null; }
  window.__neRichGet = richGet;
  function richCss() {
    if (document.getElementById('ne-rte-css')) return;
    var s = document.createElement('style'); s.id = 'ne-rte-css';
    s.textContent = '.ne-rte{border:1px solid #cfd9d4;border-radius:12px;background:#fff;overflow:hidden}.ne-rte-tb{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:6px 8px;background:#f3f7f5;border-bottom:1px solid #e1e9e5;position:sticky;top:0;z-index:2}' +
      '.ne-rte-tb button{min-width:32px;height:32px;border:1px solid transparent;border-radius:8px;background:transparent;font:inherit;font-size:14px;cursor:pointer;color:#163a2e;padding:0 6px}.ne-rte-tb button:hover{background:#e3eee8;border-color:#cfe0d8}' +
      '.ne-rte-tb select{height:32px;border:1px solid #cfd9d4;border-radius:8px;font:inherit;font-size:13px;padding:0 4px;background:#fff}.ne-rte-tb .sep{width:1px;height:22px;background:#d5e2dc;margin:0 3px}.ne-rte-tb label{display:inline-flex;align-items:center;gap:3px;height:32px;padding:0 6px;border-radius:8px;cursor:pointer;font-size:13px;color:#163a2e}.ne-rte-tb label:hover{background:#e3eee8}' +
      '.ne-rte-tb input[type=color]{width:22px;height:22px;border:0;padding:0;background:none;cursor:pointer}.ne-rte-tb .sw{width:18px;height:18px;min-width:18px;border-radius:50%;border:1px solid rgba(0,0,0,.15);padding:0}' +
      '.ne-rte-ed{min-height:260px;padding:12px 14px;font-size:16px;line-height:2;outline:none;direction:rtl;text-align:right;white-space:pre-wrap;word-wrap:break-word}.ne-rte-ed:empty:before{content:attr(data-ph);color:#9aa8a2}' +
      '.ne-rte-ed ul,.ne-rte-ed ol{padding-right:24px;margin:4px 0}.ne-rte-st{font-size:11.5px;color:#6b7c75;padding:4px 12px 6px;border-top:1px solid #eef2f0;background:#fafcfb}';
    document.head.appendChild(s);
  }
  function setReactValue(el, v) { var d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value'); d.set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }
  function richText(ed) {
    var out = '', BLK = /^(DIV|P|LI|UL|OL|H\d)$/;
    (function rec(n) {
      [].forEach.call(n.childNodes, function (c) {
        if (c.nodeType === 3) { out += c.data.replace(/\n/g, ' '); return; }
        if (c.nodeType !== 1) return;
        if (c.tagName === 'BR') { out += '\n'; return; }
        if (BLK.test(c.tagName)) {
          if (out && out.slice(-1) !== '\n') out += '\n';
          if (c.tagName === 'LI') out += (c.parentNode && c.parentNode.tagName === 'OL' ? ([].indexOf.call(c.parentNode.children, c) + 1) + '. ' : '• ');
          rec(c); if (out.slice(-1) !== '\n') out += '\n';
        } else rec(c);
      });
    })(ed);
    return richNorm(out);
  }
  function richTextToHtml(t) { return String(t || '').split('\n').map(function (x) { return '<div>' + (x ? hesc(x) : '<br>') + '</div>'; }).join(''); }
  function richEditor() {
    if (!/^#\/correspondence\/(new|letter\/[^/]+\/edit)/.test(location.hash || '')) return;
    var ta = document.querySelector('#root textarea.leading-8'); if (!ta || ta.__neRte) return;
    ta.__neRte = 1; richCss();
    var w = document.createElement('div'); w.className = 'ne-rte';
    var sizes = [12, 14, 16, 18, 20, 22, 24, 28, 32];
    w.innerHTML = '<div class="ne-rte-tb">' +
      '<button type="button" data-c="bold" title="عريض"><b>B</b></button><button type="button" data-c="italic" title="مائل"><i>I</i></button><button type="button" data-c="underline" title="تسطير"><u>U</u></button><button type="button" data-c="strikeThrough" title="شطب"><s>S</s></button><span class="sep"></span>' +
      '<select data-k="size" title="حجم الخط"><option value="">الحجم</option>' + sizes.map(function (z) { return '<option value="' + z + '">' + z + '</option>'; }).join('') + '</select>' +
      '<button type="button" data-k="up" title="تكبير الخط">A+</button><button type="button" data-k="down" title="تصغير الخط">A−</button><span class="sep"></span>' +
      '<label title="لون الخط">لون <input type="color" data-k="color" value="#174138"></label>' +
      ['#111111', '#174138', '#2e9a45', '#c62828', '#1f4e9c'].map(function (c) { return '<button type="button" class="sw" data-col="' + c + '" title="' + c + '" style="background:' + c + '"></button>'; }).join('') +
      '<label title="تظليل">تظليل <input type="color" data-k="hl" value="#fff59d"></label><span class="sep"></span>' +
      '<button type="button" data-c="justifyRight" title="محاذاة لليمين">⇥</button><button type="button" data-c="justifyCenter" title="توسيط">≡</button><button type="button" data-c="justifyLeft" title="محاذاة لليسار">⇤</button><button type="button" data-c="justifyFull" title="ضبط">☰</button><span class="sep"></span>' +
      '<button type="button" data-c="insertUnorderedList" title="قائمة نقطية">•</button><button type="button" data-c="insertOrderedList" title="قائمة مرقّمة">1.</button><span class="sep"></span>' +
      '<button type="button" data-c="undo" title="تراجع">↶</button><button type="button" data-c="redo" title="إعادة">↷</button><button type="button" data-c="removeFormat" title="مسح التنسيق عن النص المحدد">⌫ تنسيق</button><button type="button" data-k="clear" title="مسح النص كله">🗑 مسح</button>' +
      '</div><div class="ne-rte-ed" contenteditable="true" data-ph="اكتب نص الكتاب هنا…"></div><div class="ne-rte-st">حدّد الكلمات ثم اختر التنسيق. التنسيق يُحفظ مع الكتاب ويظهر في الطباعة.</div>';
    ta.style.display = 'none'; ta.parentNode.insertBefore(w, ta.nextSibling);
    var ed = w.querySelector('.ne-rte-ed'), st = w.querySelector('.ne-rte-st'), last = null, tm = null, savedRange = null;
    function load(v) { var rich = richGet(v); ed.innerHTML = rich || richTextToHtml(v); last = richNorm(v); }
    load(ta.value);
    function save() {
      var html = richClean(ed.innerHTML), t = richText(ed);
      if (t !== richNorm(ta.value)) setReactValue(ta, t);
      last = t;
      if (!t) return;
      gw('POST', '/esign/rich', { hash: richHash(t), text: t, html: html }).then(function () { st.textContent = 'حُفظ التنسيق ✓ — احفظ الكتاب أيضاً من زر الحفظ'; }, function () { st.textContent = 'تعذّر حفظ التنسيق (النص محفوظ)'; });
    }
    function later() { clearTimeout(tm); tm = setTimeout(save, 500); }
    ed.addEventListener('input', later); ed.addEventListener('blur', save);
    ed.addEventListener('paste', function (ev) { var h = ev.clipboardData && ev.clipboardData.getData('text/html'); if (!h) return; ev.preventDefault(); document.execCommand('insertHTML', false, richClean(h)); });
    document.addEventListener('selectionchange', function () { var s = window.getSelection(); if (s && s.rangeCount && ed.contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange(); });
    function restore() { ed.focus(); if (savedRange) { var s = window.getSelection(); s.removeAllRanges(); s.addRange(savedRange); } }
    function run(c, v) { restore(); try { document.execCommand('styleWithCSS', false, true); } catch (e) {} document.execCommand(c, false, v == null ? null : v); later(); }
    function sizeTo(px) {
      restore(); try { document.execCommand('styleWithCSS', false, false); } catch (e) {}
      document.execCommand('fontSize', false, '7');
      var made = [];
      [].forEach.call(ed.querySelectorAll('font[size="7"]'), function (f) { var sp = document.createElement('span'); sp.style.fontSize = px + 'px'; [].forEach.call(sp.querySelectorAll ? f.querySelectorAll('[style]') : [], function (x) { x.style.fontSize = ''; }); while (f.firstChild) sp.appendChild(f.firstChild); f.parentNode.replaceChild(sp, f); made.push(sp); });
      if (made.length) { var rg = document.createRange(); rg.setStartBefore(made[0]); rg.setEndAfter(made[made.length - 1]); var sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(rg); savedRange = rg.cloneRange(); }
      later();
    }
    function curSize() { var r = savedRange, n = r && r.startContainer; if (n && n.nodeType === 1 && n.childNodes[r.startOffset]) n = n.childNodes[r.startOffset]; while (n && n.nodeType === 1 && n.firstChild && n.tagName !== 'DIV') n = n.firstChild; if (n && n.nodeType === 3) n = n.parentNode; return n && ed.contains(n) ? parseFloat(getComputedStyle(n).fontSize) || 16 : 16; }
    [].forEach.call(w.querySelectorAll('[data-c]'), function (b) { b.onmousedown = function (ev) { ev.preventDefault(); }; b.onclick = function () { run(b.getAttribute('data-c')); }; });
    [].forEach.call(w.querySelectorAll('[data-col]'), function (b) { b.onmousedown = function (ev) { ev.preventDefault(); }; b.onclick = function () { run('foreColor', b.getAttribute('data-col')); }; });
    w.querySelector('[data-k="color"]').oninput = function () { run('foreColor', this.value); };
    w.querySelector('[data-k="hl"]').oninput = function () { run('hiliteColor', this.value); };
    w.querySelector('[data-k="size"]').onchange = function () { if (this.value) sizeTo(+this.value); this.value = ''; };
    w.querySelector('[data-k="up"]').onmousedown = function (ev) { ev.preventDefault(); };
    w.querySelector('[data-k="down"]').onmousedown = function (ev) { ev.preventDefault(); };
    w.querySelector('[data-k="up"]').onclick = function () { sizeTo(Math.min(48, Math.round(curSize() + 2))); };
    w.querySelector('[data-k="down"]').onclick = function () { sizeTo(Math.max(10, Math.round(curSize() - 2))); };
    w.querySelector('[data-k="clear"]').onclick = function () { if (!ed.textContent.trim() || confirmNE('مسح نص الكتاب كله؟')) { ed.innerHTML = ''; ed.focus(); save(); } };
    // تغيّر النص من خارج المحرّر (قالب الكتاب، أو تحميل الكتاب)
    var iv = setInterval(function () {
      if (!document.body.contains(ta)) { clearInterval(iv); w.remove(); return; }
      if (!document.body.contains(w)) { ta.style.display = ''; ta.__neRte = 0; clearInterval(iv); return; }
      var v = richNorm(ta.value); if (v !== last && document.activeElement !== ed) load(ta.value);
    }, 700);
  }
  function confirmNE(msg) { try { return window.confirm(msg); } catch (e) { return true; } }
  setInterval(function () { try { if (signedIn()) richEditor(); } catch (e) {} }, 800);
  function hookLetterSign() {
    var P = window.NEPrint; if (!P || P.__neSign || !P.letterHtml) return;
    var orig = P.letterHtml;
    var base = function (L, opt) { try { return neLetterV2(L || {}, opt || {}); } catch (e) { return orig.apply(this, arguments); } };
    P.letterHtml = function (L, opt) {
      var html = base.apply(this, arguments);
      try { regLetter(L); } catch (e) {}
      try { var d = L && L.id ? gwSync('/esign/letters/' + encodeURIComponent(L.id)) : null; if (d) html = injectSigns(html, L, d); } catch (e) {}
      return html;
    };
    P.__neSign = true;
  }

  // رسم التوقيع أو رفع صورته
  function sigDialog(after) {
    var bg = document.createElement('div'); bg.className = 'ne-esd-bg';
    bg.innerHTML = '<div class="ne-esd"><header><b>توقيعي الإلكتروني</b><button type="button" data-x>✕</button></header>' +
      '<p>ارسم توقيعك داخل المربع بالفأرة أو بالإصبع، أو ارفع صورة توقيعك (يفضّل خلفية بيضاء أو شفافة).</p>' +
      '<canvas width="560" height="200"></canvas><div class="ne-esd-a"><button type="button" data-clr>مسح</button><label class="ne-esd-up">رفع صورة<input type="file" accept="image/*" hidden></label>' +
      '<span style="flex:1"></span><button type="button" class="pri" data-ok>حفظ التوقيع</button></div></div>';
    document.body.appendChild(bg);
    var cv = bg.querySelector('canvas'), cx = cv.getContext('2d'), drawing = false, used = false, last = null;
    cx.lineWidth = 3.2; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.strokeStyle = '#0b2a6b';
    function pt(ev) { var r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) * cv.width / r.width, y: (ev.clientY - r.top) * cv.height / r.height }; }
    cv.addEventListener('pointerdown', function (ev) { drawing = true; used = true; last = pt(ev); try { cv.setPointerCapture(ev.pointerId); } catch (e) {} ev.preventDefault(); });
    cv.addEventListener('pointermove', function (ev) { if (!drawing) return; var p = pt(ev); cx.beginPath(); cx.moveTo(last.x, last.y); cx.lineTo(p.x, p.y); cx.stroke(); last = p; ev.preventDefault(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (k) { cv.addEventListener(k, function () { drawing = false; }); });
    bg.querySelector('[data-clr]').onclick = function () { cx.clearRect(0, 0, cv.width, cv.height); used = false; };
    bg.querySelector('[data-x]').onclick = function () { bg.remove(); };
    bg.querySelector('input[type=file]').onchange = function () {
      var f = this.files && this.files[0]; if (!f) return; var fr = new FileReader();
      fr.onload = function () { var im = new Image(); im.onload = function () { cx.clearRect(0, 0, cv.width, cv.height); var k = Math.min(cv.width / im.width, cv.height / im.height, 1), w = im.width * k, h = im.height * k; cx.drawImage(im, (cv.width - w) / 2, (cv.height - h) / 2, w, h); used = true; }; im.src = fr.result; };
      fr.readAsDataURL(f);
    };
    bg.querySelector('[data-ok]').onclick = function () {
      if (!used) return toastNE('ارسم التوقيع أو ارفع صورته', true);
      // قصّ الفراغ حول التوقيع
      var d = cx.getImageData(0, 0, cv.width, cv.height).data, x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0;
      for (var y = 0; y < cv.height; y++) for (var x = 0; x < cv.width; x++) { var i = (y * cv.width + x) * 4; if (d[i + 3] > 20 && (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      if (x1 <= x0 || y1 <= y0) return toastNE('التوقيع فارغ', true);
      var pad = 6, w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2, o = document.createElement('canvas'); o.width = w; o.height = h;
      o.getContext('2d').drawImage(cv, x0 - pad, y0 - pad, w, h, 0, 0, w, h);
      var url = o.toDataURL('image/png');
      gw('POST', '/esign/me', { img: url }).then(function () { ES.me = null; bg.remove(); toastNE('حُفظ توقيعك الإلكتروني'); if (after) after(); }, function (e) { toastNE(e.message, true); });
    };
  }
  function stampUpload(after, dept) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return; var fr = new FileReader();
      fr.onload = function () { var im = new Image(); im.onload = function () {
        var k = Math.min(1, 420 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        gw('POST', dept ? '/esign/dstamp' : '/esign/stamp', dept ? { img: c.toDataURL('image/png'), dept: dept } : { img: c.toDataURL('image/png') }).then(function () { ES.me = null; toastNE(dept ? 'حُفظ ختم الإدارة' : 'حُفظ ختم الشركة'); if (after) after(); }, function (e) { toastNE(e.message, true); });
      }; im.src = fr.result; };
      fr.readAsDataURL(f);
    };
    inp.click();
  }

  // الهيكل التنظيمي (لاختيار الأقسام ومطابقة «نسخة منه إلى»)
  function loadTree() {
    if (ES.tree) return Promise.resolve(ES.tree);
    return erpGet('/api/org/tree').then(function (j) {
      var arr = (Array.isArray(j) ? j : (j && (j.units || j.items || j.data)) || []).filter(function (u) { return u && !u.isArchived && u.nameAr; });
      var kids = {}; arr.forEach(function (u) { (kids[u.parentId || ''] = kids[u.parentId || ''] || []).push(u); });
      Object.keys(kids).forEach(function (k) { kids[k].sort(function (a, b) { return (a.sortOrder || 0) - (b.sortOrder || 0) || String(a.nameAr).localeCompare(b.nameAr); }); });
      var order = [], ids = {}; arr.forEach(function (u) { ids[u.id] = 1; });
      (function walk(pid, dep) { (kids[pid] || []).forEach(function (u) { u._d = dep; order.push(u); walk(u.id, dep + 1); }); })('', 0);
      arr.forEach(function (u) { if (u.parentId && !ids[u.parentId] && order.indexOf(u) < 0) { u._d = 0; order.push(u); } });
      var byName = {}; order.forEach(function (u) { byName[nname(u.nameAr)] = u; });
      function codesOf(u) { var r = [u.code || u.unitCode || ''].filter(Boolean); (kids[u.id] || []).forEach(function (k) { r = r.concat(codesOf(k)); }); return r; }
      function namesOf(u) { var r = [u.nameAr]; (kids[u.id] || []).forEach(function (k) { r = r.concat(namesOf(k)); }); return r; }
      ES.tree = { order: order, byName: byName, codesOf: codesOf, namesOf: namesOf };
      return ES.tree;
    });
  }
  function ccUnits(cc, tree) {
    var units = [], ext = [];
    String(cc || '').split('\n').map(function (x) { return x.replace(/^[-•*\d.)\s]+/, '').trim(); }).filter(Boolean).forEach(function (line) {
      var u = tree && tree.byName[nname(line)];
      if (u) units.push({ name: u.nameAr, codes: tree.codesOf(u), names: tree.namesOf(u) }); else ext.push(line);
    });
    return { units: units, ext: ext };
  }

  // نموذج الكتاب: زر «اختيار الأقسام» بجانب «نسخة منه إلى»
  // حقل «نسخة منه إلى» نفسه: أقرب غلاف لا يضم إلا هذا الحقل ويحمل عنوانه (لا حقل «النص» المجاور)
  function ccField() {
    return [].slice.call(document.querySelectorAll('#root main textarea')).filter(function (t) {
      for (var p = t.parentElement; p && p !== document.body && p.querySelectorAll('input,select,textarea').length === 1; p = p.parentElement) {
        var txt = [].map.call(p.querySelectorAll('label,span,div,p,b'), function (x) { return x.children.length ? '' : x.textContent; }).join(' ');
        if (/نسخة منه إلى/.test(txt)) return true;
      }
      return false;
    })[0] || null;
  }
  function ccPicker() {
    if (!/^#\/correspondence\/(new|letter\/[^/]+\/edit)/.test(location.hash || '')) return;
    var ta = ccField();
    if (!ta || ta.__neCc) return;
    ta.__neCc = 1;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'ne-ccbtn'; b.textContent = '＋ اختيار الأقسام';
    ta.insertAdjacentElement('afterend', b);
    b.onclick = function () { openCc(ta); };
  }
  function setTa(ta, v) { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, v); ta.dispatchEvent(new Event('input', { bubbles: true })); try { ta.style.height = 'auto'; ta.style.height = Math.max(42, ta.scrollHeight + 4) + 'px'; } catch (e) {} }
  function openCc(ta) {
    loadTree().then(function (tree) {
      var cur = ccUnits(ta.value, tree), sel = {}; cur.units.forEach(function (u) { sel[nname(u.name)] = 1; });
      var bg = document.createElement('div'); bg.className = 'ne-esd-bg';
      bg.innerHTML = '<div class="ne-esd wide"><header><b>نسخة منه إلى — اختيار الأقسام</b><button type="button" data-x>✕</button></header>' +
        '<p>اختر الأقسام التي تصلها نسخة من الكتاب. بعد اعتماد الكتاب وصدور رقمه تُرسل النسخة تلقائياً إلى منتسبي كل قسم مختار (إشعار + «الكتب الواردة للقسم»).</p>' +
        '<input class="ne-esd-q" placeholder="بحث عن قسم…"><div class="ne-cc-list">' + tree.order.map(function (u) {
          return '<label style="padding-inline-start:' + (6 + u._d * 20) + 'px" data-n="' + hesc(nname(u.nameAr)) + '"><input type="checkbox" value="' + hesc(u.nameAr) + '"' + (sel[nname(u.nameAr)] ? ' checked' : '') + '> <span class="' + (u._d < 2 ? 'b' : '') + '">' + hesc(u.nameAr) + '</span></label>';
        }).join('') + '</div>' +
        (cur.ext.length ? '<p class="ne-small">جهات مكتوبة يدوياً تبقى كما هي: ' + cur.ext.map(hesc).join('، ') + '</p>' : '') +
        '<div class="ne-esd-a"><button type="button" data-all>تحديد الإدارات الرئيسية</button><button type="button" data-none>إلغاء التحديد</button><span style="flex:1"></span><button type="button" class="pri" data-ok>اعتماد الاختيار</button></div></div>';
      document.body.appendChild(bg);
      var q = bg.querySelector('.ne-esd-q');
      q.oninput = function () { var v = nname(q.value); [].forEach.call(bg.querySelectorAll('.ne-cc-list label'), function (l) { l.style.display = !v || l.dataset.n.indexOf(v) >= 0 ? '' : 'none'; }); };
      bg.querySelector('[data-x]').onclick = function () { bg.remove(); };
      bg.querySelector('[data-none]').onclick = function () { [].forEach.call(bg.querySelectorAll('.ne-cc-list input'), function (i) { i.checked = false; }); };
      bg.querySelector('[data-all]').onclick = function () { [].forEach.call(bg.querySelectorAll('.ne-cc-list label'), function (l, k) { if (tree.order[k]._d <= 1) l.querySelector('input').checked = true; }); };
      bg.querySelector('[data-ok]').onclick = function () {
        var picked = [].slice.call(bg.querySelectorAll('.ne-cc-list input:checked')).map(function (i) { return i.value; });
        setTa(ta, cur.ext.concat(picked).join('\n')); bg.remove();
        toastNE(picked.length ? 'اختير ' + picked.length + ' قسم — تُرسل النسخ عند اعتماد الكتاب' : 'لم يُختر أي قسم');
      };
    }, function (e) { toastNE('تعذّر تحميل الهيكل التنظيمي: ' + e.message, true); });
  }

  // أرشفة النسخة الرسمية (PDF موقّعة ومختومة) فور اعتماد الكتاب
  function myPerms() { return ((NE.me || {}).permissions || []).map(function (x) { return x && (x.code || x); }); }
  function canArchive() { var P = myPerms(); return !(NE.me && NE.me.permissions) || ['correspondence.create', 'archive.create', 'archive.edit', 'archive.manage'].some(function (k) { return P.indexOf(k) >= 0; }); }
  function erpSend(method, path, body) {
    var t = NE.getToken && NE.getToken(), h = t ? { Authorization: 'Bearer ' + t } : {};
    if (body && !(body instanceof FormData)) { h['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
    return fetch(path, { method: method, headers: h, body: body }).then(function (r) { return r.text().then(function (x) { var j = null; try { j = JSON.parse(x); } catch (e) {} if (!r.ok) throw new Error((j && j.message) || ('ERP ' + r.status)); return j; }); });
  }
  function pdfOf(html) {
    return fieldLogin().then(function () {
      return fetch('/api/mobile/office/esign/pdf', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + gwTok() }, body: JSON.stringify({ html: html }) })
        .then(function (r) { if (!r.ok) throw new Error('pdf'); return r.blob(); })
        .then(function (b) { return { blob: b, ext: 'pdf', type: 'application/pdf' }; });
    }).catch(function () { return { blob: new Blob([html], { type: 'text/html' }), ext: 'html', type: 'text/html' }; });
  }
  var corrDepts = null;
  function corrDeptName(code) {
    var get = corrDepts ? Promise.resolve(corrDepts) : erpGet('/api/correspondence/settings').then(function (j) { corrDepts = (j && j.depts) || []; return corrDepts; }).catch(function () { return []; });
    return get.then(function (d) { var x = d.filter(function (y) { return y.code === code; })[0]; return x ? x.name : (code || ''); });
  }
  /* الأرشيف العام (2026-12-16): نسخة الكتاب الرسمية PDF تُحفظ في البوابة ليعاينها ويُنزّلها أي موظف؛
     والاستمارات والطلبات المعتمدة تُزامَن من ERP إلى البوابة (البوابة تقرأها بنفسها برمز دخول الموظف ولا تحفظه). */
  function arcPushLetter(L, f) {
    var t = NE.getToken && NE.getToken(); if (!t || !L || !L.number || !L.verifyCode || !f || !f.blob) return Promise.resolve();
    return fieldLogin().then(function () {
      var fd = new FormData();
      [['number', L.number], ['code', L.verifyCode], ['letterId', L.id || ''], ['deptCode', L.deptCode || ''], ['party', L.direction === 'in' ? (L.fromParty || '') : (L.toParty || '')], ['unitName', L.__unitName || '']].forEach(function (p) { fd.append(p[0], p[1]); });
      fd.append('file', new File([f.blob], 'كتاب ' + L.number + '.' + f.ext, { type: f.type }));
      return fetch('/api/mobile/office/arc/letter', { method: 'POST', headers: { Authorization: 'Bearer ' + gwTok(), 'X-ERP-Auth': t }, body: fd });
    }).catch(function () { });
  }
  var arcSyncAt = 0;
  function arcSync(force) {
    var t = NE.getToken && NE.getToken(); if (!t) return Promise.resolve(null);
    if (!force && Date.now() - arcSyncAt < 12 * 60e3) return Promise.resolve(null);
    arcSyncAt = Date.now();
    return fieldLogin().then(function () {
      return fetch('/api/mobile/office/arc/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + gwTok(), 'X-ERP-Auth': t }, body: JSON.stringify({ force: !!force }) }).then(function (r) { return r.json(); });
    }).catch(function () { return null; });
  }
  window.__neArcSync = arcSync;
  // أسماء الموظفين الحقيقية من ERP (للتقارير والاستمارات في المكتب) — البوابة تقرأها بنفسها برمز الدخول
  var namesAt = 0;
  setInterval(function () {
    try {
      var t = NE.getToken && NE.getToken(); if (!t || !signedIn() || !NE.field || Date.now() - namesAt < 30 * 60e3) return; namesAt = Date.now();
      fieldLogin().then(function () { return fetch('/api/mobile/office/names-sync', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + gwTok(), 'X-ERP-Auth': t }, body: '{}' }); }).catch(function () { });
    } catch (e) {}
  }, 45e3);
  // الكتب المؤرشفة قبل 2026-12-16: تُضاف نسختها الرسمية إلى الأرشيف العام عند فتح الأرشيف ممن يملك صلاحية أرشيف ERP (8 كتب في كل مرة)
  var arcBfBusy = false;
  window.__neArcBackfill = function () {
    if (arcBfBusy || !(NE.getToken && NE.getToken()) || !window.NEPrint || !window.NEPrint.letterHtml) return Promise.resolve(0);
    arcBfBusy = true;
    return fieldLogin().then(function () { return gw('GET', '/arc/list'); }).then(function (j) {
      var have = {}; (j.items || []).forEach(function (it) { if (it.kind === 'l') have[String(it.no).toUpperCase()] = 1; });
      return erpGet('/api/archive?page=1&pageSize=100').then(function (a) {
        var todo = ((a && a.items) || []).filter(function (x) { return x.letterId && x.letterNumber && !have[String(x.letterNumber).toUpperCase()]; }).slice(0, 8), n = 0;
        return todo.reduce(function (p, x) {
          return p.then(function () {
            return erpGet('/api/correspondence/' + encodeURIComponent(x.letterId)).then(function (r) {
              var L = r && (r.letter || r); if (!L || !L.number || !L.verifyCode || (L.status !== 'issued' && L.status !== 'cancelled')) return;
              var html = window.NEPrint.letterHtml(L, {}); return pdfOf(html).then(function (f) { return arcPushLetter(L, f); }).then(function () { n++; });
            }).catch(function () { });
          });
        }, Promise.resolve()).then(function () { return n; });
      });
    }).catch(function () { return 0; }).then(function (n) { arcBfBusy = false; return n; });
  };
  setInterval(function () { try { if (signedIn() && NE.field) arcSync(false); } catch (e) {} }, 60e3);
  function archiveLetter(id, L) {
    var u = '/esign/letters/' + encodeURIComponent(id);
    return gw('POST', u + '/archive-claim').then(function (c) {
      if (!c.ok) return null;
      return corrDeptName(L.deptCode).then(function (dn) {
        var html = window.NEPrint && window.NEPrint.letterHtml ? window.NEPrint.letterHtml(L, { dept: dn }) : null;
        if (!html) throw new Error('تعذّر تجهيز نسخة الكتاب');
        return pdfOf(html).then(function (f) {
          arcPushLetter(L, f);
          var name = 'النسخة الرسمية ' + L.number + '.' + f.ext, file = new File([f.blob], name, { type: f.type });
          var fd = new FormData(); fd.append('files', file);
          // 1) مرفقات الكتاب («المرفقات والأرشيف») ← 2) التأكد من وجوده في الأرشيف الإلكتروني، وإلا يُضاف مباشرة
          return erpSend('POST', '/api/correspondence/' + encodeURIComponent(id) + '/attachments', fd).then(function () { return 'attachments'; }, function () { return ''; })
            .then(function (how) {
              return erpGet('/api/archive?q=' + encodeURIComponent(L.number) + '&page=1&pageSize=20').then(function (j) {
                return ((j && j.items) || []).some(function (x) { return x.letterId === id || x.letterNumber === L.number; });
              }, function () { return false; }).then(function (found) {
                if (found) return how || 'archive';
                return Promise.all([erpGet('/api/archive/categories').catch(function () { return []; }), L.createdById ? erpGet('/api/users/' + encodeURIComponent(L.createdById)).catch(function () { return null; }) : null]).then(function (rr) {
                  var cats = rr[0], wu = rr[1] && ((rr[1].orgUnit && rr[1].orgUnit.id) || rr[1].orgUnitId);
                  cats = Array.isArray(cats) ? cats.map(function (x) { return typeof x === 'string' ? x : (x && (x.name || x.title)) || ''; }).filter(Boolean) : [];
                  var cat = cats.filter(function (x) { return /مراسل|كتب|صادر|وارد/.test(x); })[0] || cats[0] || 'المراسلات';
                  var a = new FormData();
                  [['title', 'كتاب ' + L.number + ' — ' + (L.subject || '')], ['category', cat], ['deptCode', L.deptCode || ''], ['docDate', L.date || ''], ['party', L.direction === 'in' ? (L.fromParty || '') : (L.toParty || '')],
                    ['tags', 'كتاب رسمي ' + L.number + (wu ? ' وحدة:' + wu : '')], ['notes', 'النسخة الرسمية الموقّعة والمختومة — أُرشفت تلقائياً عند الاعتماد'], ['letterId', id], ['letterNumber', L.number]].forEach(function (p) { a.append(p[0], p[1]); });
                  a.append('files', file);
                  return erpSend('POST', '/api/archive', a).then(function () { return how ? how + '+archive' : 'archive'; });
                });
              });
            });
        });
      }).then(function (how) { return gw('POST', u + '/archived', { how: how, number: L.number }); },
        function (e) { return gw('POST', u + '/archived', { failed: e.message }).then(function () { toastNE('تعذّرت أرشفة الكتاب: ' + e.message, true); }); });
    }).catch(function () { return null; });
  }

  // بعد إضافة توقيع المدير وختم إدارته على كتاب معتمد: نسخة رسمية محدّثة تُضاف إلى مرفقات الكتاب وسجله في الأرشيف
  function rearchiveLetter(id, L) {
    return corrDeptName(L.deptCode).then(function (dn) {
      var html = window.NEPrint && window.NEPrint.letterHtml ? window.NEPrint.letterHtml(L, { dept: dn }) : null; if (!html) return;
      return pdfOf(html).then(function (f) {
        arcPushLetter(L, f);
        var name = 'النسخة الرسمية ' + L.number + ' (موقّعة ومختومة من المدير).' + f.ext, file = new File([f.blob], name, { type: f.type });
        var fd = new FormData(); fd.append('files', file);
        return erpSend('POST', '/api/correspondence/' + encodeURIComponent(id) + '/attachments', fd).catch(function () { }).then(function () {
          return erpGet('/api/archive?q=' + encodeURIComponent(L.number) + '&page=1&pageSize=20').then(function (j) {
            var it = ((j && j.items) || []).filter(function (x) { return x.letterId === id || x.letterNumber === L.number; })[0]; if (!it) return;
            var a = new FormData(); a.append('files', file);
            return erpSend('POST', '/api/archive/' + encodeURIComponent(it.id) + '/files', a);
          });
        }).then(function () { toastNE('حُدّثت النسخة الرسمية في الأرشيف'); });
      });
    }).catch(function () { });
  }

  // نموذج الكتاب: بطاقة التوقيع والختم (حالة توقيعي + الإنشاء + التوقيع التلقائي)
  function esForm() {
    var pn = document.getElementById('ne-esign-f'), main = document.querySelector('#root main');
    if (!/^#\/correspondence\/(new|letter\/[^/]+\/edit)/.test(location.hash || '') || !main) { if (pn) pn.remove(); return; }
    if (pn && main.contains(pn)) return;
    if (pn) pn.remove();
    // تحت بطاقة الكتاب مباشرة (قرب «نسخة منه إلى» وأزرار الحفظ)
    var anchor = ccField() || document.querySelector('#root main textarea');
    if (!anchor) return;
    pn = document.createElement('div'); pn.id = 'ne-esign-f'; pn.className = 'no-print ne-esign-wrap';
    var blk = anchor; while (blk && blk.parentElement && blk.parentElement !== main && !(blk.parentElement.classList && blk.parentElement.classList.contains('page'))) blk = blk.parentElement;
    if (blk && blk.parentElement && blk !== anchor) blk.parentElement.insertBefore(pn, blk.nextSibling); else main.insertBefore(pn, main.firstChild);
    var draw = function () {
      var me = ES.me || {};
      pn.innerHTML = '<div class="ne-es-card"><div class="ne-es-h"><b>✍ التوقيع والختم الإلكتروني</b><span class="ne-small">' +
        (me.sig ? (me.auto ? 'يُوقَّع هذا الكتاب بتوقيعك تلقائياً بعد حفظه، ويُختم ويُؤرشف وتُرسل نسخه فور اعتماده' : 'التوقيع التلقائي متوقف — وقّع الكتاب من صفحته بعد الحفظ') : 'لم تحفظ توقيعك الإلكتروني بعد') + '</span></div>' +
        '<div class="ne-es-a">' + (me.sig ? '<img src="' + me.sig + '" alt="" style="height:40px;max-width:160px;object-fit:contain;border:1px solid #e4ece8;border-radius:8px;padding:2px 6px;background:#fff">' : '') +
        '<button type="button" class="' + (me.sig ? '' : 'pri') + '" data-f="sig">' + (me.sig ? 'تعديل توقيعي' : 'إنشاء توقيعي الإلكتروني') + '</button>' +
        (me.sig ? '<label class="ne-es-auto"><input type="checkbox" data-f="auto"' + (me.auto ? ' checked' : '') + '> وقّع تلقائياً على الكتب التي أكتبها</label>' : '') +
        '<span style="flex:1"></span><img src="' + (me.stamp || defaultStamp()) + '" alt="" title="ختم الشركة" style="height:40px;width:40px">' +
        (me.canStamp ? '<button type="button" data-f="stamp">' + (me.stamp ? 'تغيير صورة الختم' : 'رفع صورة ختم الشركة') + '</button>' : '') + '</div></div>';
      var q = function (k) { return pn.querySelector('[data-f="' + k + '"]'); };
      if (q('sig')) q('sig').onclick = function () { sigDialog(function () { load(); }); };
      if (q('stamp')) q('stamp').onclick = function () { stampUpload(function () { load(); }); };
      if (q('auto')) q('auto').onchange = function () { var on = this.checked; gw('POST', '/esign/me', { auto: on }).then(function () { if (ES.me) ES.me.auto = on; draw(); }); };
    };
    var load = function () { pn.innerHTML = '<div class="ne-es-card"><b>✍ التوقيع والختم الإلكتروني</b> <span class="ne-small">جارٍ التحميل…</span></div>'; gw('GET', '/esign/me').then(function (m) { ES.me = m; draw(); }, function (e) { pn.innerHTML = '<div class="ne-es-card"><b>✍ التوقيع والختم الإلكتروني</b> <span class="ne-small">غير متاح الآن (' + hesc(e.message) + ') — يعمل بعد تحديث الخادم</span></div>'; }); };
    if (ES.me) draw(); else load();
  }

  // صفحة الكتاب: لوحة التوقيع والختم والنسخ
  function letterId() { var m = /^#\/correspondence\/letter\/([^/?#]+)\/?(\?.*)?$/.exec(location.hash || ''); return m ? decodeURIComponent(m[1]) : null; }
  function esPanel() {
    var id = letterId(), pn = document.getElementById('ne-esign'), main = document.querySelector('#root main');
    if (!id || !main) { if (pn) pn.remove(); ES.id = null; return; }
    if (!pn || !main.contains(pn)) {
      if (pn) pn.remove();
      pn = document.createElement('div'); pn.id = 'ne-esign'; pn.className = 'no-print'; pn.innerHTML = '<div class="ne-es-card"><b>التوقيع والختم الإلكتروني</b> <span class="ne-small">جارٍ التحميل…</span></div>';
      main.insertBefore(pn, main.firstChild); ES.id = null;
    }
    var now = Date.now();
    if (ES.id === id && now - ES.lastPoll < 8000) return;
    if (ES.busy) return;
    ES.busy = true; ES.lastPoll = now; ES.id = id;
    Promise.all([erpGet('/api/correspondence/' + encodeURIComponent(id)), ES.me ? ES.me : gw('GET', '/esign/me'), gw('GET', '/esign/letters/' + encodeURIComponent(id)), loadTree().catch(function () { return null; })])
      .then(function (r) {
        ES.busy = false; var L = r[0] && (r[0].letter || r[0]); ES.me = r[1]; ES.letter = L; ES.view = r[2];
        return autoActs(id, L, r[1], r[2], r[3]).then(function (v) { if (v) ES.view = v; drawPanel(id, L, ES.me, ES.view, r[3]); });
      })
      .catch(function (e) { ES.busy = false; var p = document.getElementById('ne-esign'); if (p) p.innerHTML = '<div class="ne-es-card"><b>التوقيع والختم الإلكتروني</b> <span class="ne-small">تعذّر التحميل: ' + hesc(e.message) + '</span></div>'; });
  }
  function signBody(L, auto, stamp) { var b = { number: L.number || '', subject: L.subject || '', date: L.date || '', title: (NE.field && NE.field.employee && NE.field.employee.jobTitle) || '', auto: !!auto }; if (stamp !== undefined) b.stamp = !!stamp; return b; }
  function autoActs(id, L, me, v, tree) {
    var jobs = Promise.resolve(null), myId = NE.me && NE.me.id;
    var mine = (v.signs || []).filter(function (x) { return x.empId === (NE.field && NE.field.employee && NE.field.employee.id); })[0];
    if (me && me.sig && L && L.status !== 'cancelled') {
      if (!mine && me.auto && !v.optedOut && L.createdById && L.createdById === myId) jobs = gw('POST', '/esign/letters/' + encodeURIComponent(id) + '/sign', signBody(L, true));
      else if (mine && (mine.number || '') !== (L.number || '')) jobs = gw('POST', '/esign/letters/' + encodeURIComponent(id) + '/sign', signBody(L, mine.auto));
    }
    return jobs.then(function (nv) {
      var cur = nv || v;
      if (!L || L.status !== 'issued' || !L.number) return nv;
      if (!tree) tree = { byName: {}, codesOf: function () { return []; }, namesOf: function () { return []; } };
      var cc = ccUnits(L.cc, tree), sent = {}; (cur.copies || []).forEach(function (c) { sent[nname(c.unitName)] = 1; });
      var todo = cc.units.filter(function (u) { return !sent[nname(u.name)]; });
      var arch = function (x) { if (cur.archivedAt || !canArchive() || ES.archTried[id]) return x; ES.archTried[id] = 1; return archiveLetter(id, L).then(function () { return gw('GET', '/esign/letters/' + encodeURIComponent(id)); }, function () { return x; }); };
      if (!todo.length) return arch(nv);
      return gw('POST', '/esign/letters/' + encodeURIComponent(id) + '/distribute', { letter: L, units: todo, deptName: (NE.field && NE.field.employee && NE.field.employee.department) || '' }).then(function (r) {
        if (r.sent && r.sent.length) toastNE('أُرسلت نسخة الكتاب إلى: ' + r.sent.join('، '));
        return gw('GET', '/esign/letters/' + encodeURIComponent(id));
      }, function (e) { toastNE(e.message, true); return nv; }).then(arch);
    });
  }
  function drawPanel(id, L, me, v, tree) {
    var pn = document.getElementById('ne-esign'); if (!pn || letterId() !== id) return;
    var myEmp = NE.field && NE.field.employee && NE.field.employee.id;
    var mine = (v.signs || []).filter(function (x) { return x.empId === myEmp; })[0];
    var issued = L && L.status === 'issued' && L.number;
    var cc = tree ? ccUnits(L && L.cc, tree) : { units: [], ext: [] }, sent = {}; (v.copies || []).forEach(function (c) { sent[nname(c.unitName)] = c; });
    var h = '<div class="ne-es-card"><div class="ne-es-h"><b>✍ التوقيع والختم الإلكتروني</b><span class="ne-small">' +
      (issued ? ((v.signs || []).length ? 'الكتاب معتمد: يظهر التوقيع والختم في الطباعة' : 'الكتاب معتمد ولم يوقَّع بعد — لا يظهر الختم قبل التوقيع') : 'يظهر الختم عند اعتماد الكتاب وصدور رقمه') + '</span></div>' +
      '<div class="ne-es-sigs">' + ((v.signs || []).length ? v.signs.map(function (x) { return '<div class="ne-es-sig"><img src="' + x.img + '" alt="">' + (x.stampDept ? '<img src="' + (x.stampImg || defaultStamp(x.stampDept)) + '" alt="" title="ختم ' + hesc(x.stampDept) + '" style="height:52px;width:52px">' : '') + '<div><b>' + hesc(x.name) + '</b><span>' + hesc(x.title || '') + (x.stampDept ? ' · ختم ' + hesc(x.stampDept) : '') + '</span><span>' + hesc(fmtT(x.at)) + ' · رمز <bdi>' + hesc(x.code) + '</bdi>' + (x.auto ? ' · تلقائي' : '') + '</span></div></div>'; }).join('') : '<span class="ne-small">لا توقيعات على هذا الكتاب بعد.</span>') +
      (issued && (v.signs || []).length ? '<div class="ne-es-sig"><img src="' + (v.stamp || defaultStamp()) + '" alt="" style="height:58px;width:58px"><div><b>ختم الشركة</b><span>' + (v.stamp ? 'صورة الختم المعتمدة' : 'الختم الافتراضي') + '</span></div></div>' : '') + '</div>' +
      '<div class="ne-es-a">' + (me && me.sig
        ? (L && L.status !== 'cancelled' ? (mine ? '<button type="button" data-es="unsign">إلغاء توقيعي</button>' : '<button type="button" class="pri" data-es="sign">توقيع الكتاب إلكترونياً</button>') : '') +
          (issued && me.isMgr ? (mine && mine.stampKey ? '<button type="button" data-es="mstamp0">إزالة ختم الإدارة من توقيعي</button>' : '<button type="button" class="pri" data-es="mstamp">✔ إضافة توقيعي وختم ' + hesc(me.deptName || 'الإدارة') + '</button>') : '') +
          '<button type="button" data-es="mysig">تعديل توقيعي</button><label class="ne-es-auto"><input type="checkbox" data-es="auto"' + (me.auto ? ' checked' : '') + '> وقّع تلقائياً على الكتب التي أكتبها</label>'
        : '<button type="button" class="pri" data-es="mysig">إنشاء توقيعي الإلكتروني</button><span class="ne-small">احفظ توقيعك مرة واحدة ثم تُوقَّع به كتبك</span>') +
      (me && me.isMgr ? '<span style="flex:1"></span><img src="' + (me.dstamp || defaultStamp(me.deptName || 'الإدارة')) + '" alt="" title="ختم ' + hesc(me.deptName || '') + '" style="height:40px;width:40px"><button type="button" data-es="dstamp">' + (me.dstamp ? 'تغيير ختم ' : 'رفع صورة ختم ') + hesc(me.deptName || 'الإدارة') + '</button>' + (me.dstamp ? '<button type="button" data-es="dstamp0">الختم الافتراضي للإدارة</button>' : '') : '') +
      (me && me.canStamp ? '<span style="flex:1"></span><button type="button" data-es="stamp">' + (me.stamp ? 'تغيير صورة ختم الشركة' : 'رفع صورة ختم الشركة') + '</button>' + (me.stamp ? '<button type="button" data-es="stamp0">الختم الافتراضي</button>' : '') : '') + '</div>' +
      '<div class="ne-es-cc"><b>الأرشيف:</b> ' + (v.archivedAt ? '<span class="ne-chip ok">✓ النسخة الرسمية مؤرشفة · ' + hesc(fmtT(v.archivedAt)) + (v.archivedBy ? ' · ' + hesc(v.archivedBy) : '') + '</span>'
        : issued ? (v.archiveError ? '<span class="ne-chip">تعذّرت الأرشفة: ' + hesc(v.archiveError) + ' — تُعاد المحاولة</span>' : '<span class="ne-chip">جارٍ أرشفة النسخة الرسمية…</span>') : '<span class="ne-chip ext">تُؤرشف النسخة الرسمية تلقائياً عند الاعتماد</span>') + '</div>' +
      ((cc.units.length || cc.ext.length) ? '<div class="ne-es-cc"><b>نسخة منه إلى:</b> ' + cc.units.map(function (u) { var s = sent[nname(u.name)]; return '<span class="ne-chip ' + (s ? 'ok' : '') + '">' + hesc(u.name) + (s ? ' ✓ أُرسلت (' + s.recipients + ')' : issued ? ' — جارٍ الإرسال' : ' — تُرسل عند الاعتماد') + '</span>'; }).join('') +
        cc.ext.map(function (x) { return '<span class="ne-chip ext" title="جهة خارجية أو غير موجودة في الهيكل — لا تُرسل إلكترونياً">' + hesc(x) + '</span>'; }).join('') + '</div>' : '') + '</div>';
    pn.innerHTML = h;
    var act = function (k) {
      var u = '/esign/letters/' + encodeURIComponent(id);
      if (k === 'sign') gw('POST', u + '/sign', signBody(L, false)).then(function (nv) { ES.view = nv; drawPanel(id, L, ES.me, nv, tree); toastNE('وُقِّع الكتاب إلكترونياً'); }, function (e) { toastNE(e.message, true); });
      else if (k === 'unsign') gw('POST', u + '/unsign').then(function (nv) { ES.view = nv; drawPanel(id, L, ES.me, nv, tree); toastNE('أُلغي توقيعك'); }, function (e) { toastNE(e.message, true); });
      else if (k === 'mysig') sigDialog(function () { ES.lastPoll = 0; ES.id = null; esPanel(); });
      else if (k === 'stamp') stampUpload(function () { ES.lastPoll = 0; ES.id = null; esPanel(); });
      else if (k === 'stamp0') gw('POST', '/esign/stamp', { img: null }).then(function () { ES.me = null; ES.lastPoll = 0; ES.id = null; esPanel(); });
      else if (k === 'mstamp' || k === 'mstamp0') {
        if (!(ES.me && ES.me.sig)) { sigDialog(function () { ES.lastPoll = 0; ES.id = null; esPanel(); }); return; }
        gw('POST', u + '/sign', signBody(L, mine && mine.auto, k === 'mstamp')).then(function (nv) { ES.view = nv; drawPanel(id, L, ES.me, nv, tree); toastNE(k === 'mstamp' ? 'أُضيف توقيعك وختم الإدارة إلى الكتاب' : 'أُزيل ختم الإدارة من توقيعك'); if (k === 'mstamp' && canArchive()) rearchiveLetter(id, L); }, function (e) { toastNE(e.message, true); });
      }
      else if (k === 'dstamp') stampUpload(function () { ES.lastPoll = 0; ES.id = null; esPanel(); }, ES.me && ES.me.dept);
      else if (k === 'dstamp0') gw('POST', '/esign/dstamp', { img: null, dept: ES.me && ES.me.dept }).then(function () { ES.me = null; ES.lastPoll = 0; ES.id = null; esPanel(); });
    };
    [].forEach.call(pn.querySelectorAll('button[data-es]'), function (b) { b.onclick = function () { act(b.dataset.es); }; });
    var ab = pn.querySelector('input[data-es="auto"]');
    if (ab) ab.onchange = function () { gw('POST', '/esign/me', { auto: ab.checked }).then(function () { if (ES.me) ES.me.auto = ab.checked; toastNE(ab.checked ? 'سيُوقَّع تلقائياً على كتبك' : 'أُوقف التوقيع التلقائي'); }); };
  }
  setInterval(function () { if (letterId() && signedIn()) esPanel(); }, 9000);

  var renderPrev2 = render;
  render = function () {
    renderPrev2();
    try { hookLetterSign(); } catch (e) {}
    if (signedIn() && NE.getToken) { try { ccPicker(); } catch (e) {} try { esForm(); } catch (e) {} try { esPanel(); } catch (e) {} }
  };
  render();
  /* ---------- 8) المستخدمون: حذف مستخدم (2026-12-03) ----------
     ERP لا يملك واجهة حذف، فالحذف هنا: إنهاء الجلسات + تعطيل الحساب في ERP + إخفاؤه من كشف المستخدمين
     + تعطيله في البوابة. السجلات القديمة (الكتب، الطلبات، الحضور) تبقى محفوظة، ويمكن الاستعادة. */
  var DU = { list: null, at: 0, busy: false };
  function delUsers() {
    if (DU.list && Date.now() - DU.at < 60000) return Promise.resolve(DU.list);
    if (DU.busy) return Promise.resolve(DU.list || []);
    DU.busy = true;
    return gw('GET', '/users/deleted').then(function (j) { DU.busy = false; DU.list = j.items || []; DU.at = Date.now(); return DU.list; }, function () { DU.busy = false; return DU.list || []; });
  }
  function canDelUsers() { var o = org(); return myPerms().indexOf('users.archive') >= 0 && !!o && o.isTop; }
  function confirmType(title, text, word, okLabel) {
    return new Promise(function (resolve) {
      var bg = document.createElement('div'); bg.className = 'ne-esd-bg';
      bg.innerHTML = '<div class="ne-esd"><header><b>' + hesc(title) + '</b><button type="button" data-x>✕</button></header><p>' + text + '</p>' +
        (word ? '<p>للتأكيد اكتب اسم المستخدم: <b dir="ltr">' + hesc(word) + '</b></p><input class="ne-esd-q" dir="ltr">' : '') +
        '<div class="ne-esd-a"><span style="flex:1"></span><button type="button" data-x>إلغاء</button><button type="button" class="pri" data-ok style="background:#b42318;border-color:#b42318">' + hesc(okLabel) + '</button></div></div>';
      document.body.appendChild(bg);
      var done = function (v) { bg.remove(); resolve(v); };
      [].forEach.call(bg.querySelectorAll('[data-x]'), function (b) { b.onclick = function () { done(false); }; });
      bg.querySelector('[data-ok]').onclick = function () { var q = bg.querySelector('input'); if (q && q.value.trim().toLowerCase() !== String(word).toLowerCase()) { toastNE('اسم المستخدم غير مطابق', true); return; } done(true); };
    });
  }
  function usersPage() {
    var h = location.hash || '';
    if (/^#\/users\/?([?#]|$)/.test(h) || /^#\/users\/[^/?#]+/.test(h)) {
      delUsers().then(function (L) {
        var names = {}; L.forEach(function (x) { names[String(x.userName).toLowerCase()] = 1; });
        [].forEach.call(document.querySelectorAll('#root main tbody tr'), function (tr) { var u = tr.querySelector('.ltr'); if (u && names[u.textContent.trim().toLowerCase()]) tr.style.display = 'none'; });
      });
    }
    var m = /^#\/users\/([^/?#]+)/.exec(h);
    if (!m || !canDelUsers()) return;
    var id = decodeURIComponent(m[1]);
    var tile = [].slice.call(document.querySelectorAll('button')).filter(function (b) { var t = (b.textContent || '').trim(); return t.length < 140 && /(تعطيل الحساب|تفعيل الحساب)/.test(t) && b.id !== 'ne-deluser'; })[0];
    if (!tile || document.getElementById('ne-deluser')) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'ne-deluser';
    b.className = 'flex items-center gap-4 text-start rounded-xl border p-4 transition hover:-translate-y-px hover:shadow-card border-red-200 hover:bg-red-50';
    b.innerHTML = '<span class="grid place-items-center w-10 h-10 rounded-xl bg-red-100 text-red-700" style="font-size:18px">🗑</span><span><span class="block font-bold text-sm text-red-700">حذف المستخدم</span><span class="block text-xs text-ink-500 mt-0.5">يُعطَّل الحساب ويُزال من كشف المستخدمين وكل القوائم، وتبقى سجلاته القديمة</span></span>';
    tile.insertAdjacentElement('afterend', b);
    delUsers().then(function (L) {
      var del = L.filter(function (x) { return x.erpUserId === id; })[0];
      if (del) { b.querySelector('.text-red-700.font-bold').textContent = 'استعادة المستخدم'; b.querySelector('.text-ink-500').textContent = 'محذوف بواسطة ' + (del.byName || '') + ' — الاستعادة تعيد تفعيل الحساب'; b.dataset.restore = '1'; }
    });
    b.onclick = function () {
      erpGet('/api/users/' + encodeURIComponent(id)).then(function (j) {
        var u = (j && (j.user || j)) || {};
        if (!u.userName) throw new Error('تعذّر قراءة بيانات المستخدم');
        if (NE.me && NE.me.id === id) throw new Error('لا يمكنك حذف حسابك');
        var restore = b.dataset.restore === '1';
        return confirmType(restore ? 'استعادة المستخدم' : 'حذف المستخدم',
          restore ? 'سيُعاد تفعيل حساب <b>' + hesc(u.fullNameAr) + '</b> ويظهر في كشف المستخدمين.' : 'سيُحذف <b>' + hesc(u.fullNameAr) + '</b>: تنتهي جلساته فوراً، ويُعطَّل دخوله، ويُزال من كشف المستخدمين وقوائم البوابة. الكتب والطلبات والسجلات المرتبطة به تبقى محفوظة.',
          restore ? '' : u.userName, restore ? 'استعادة' : 'حذف نهائي').then(function (ok) {
          if (!ok) return;
          var steps = restore ? erpSend('POST', '/api/users/' + encodeURIComponent(id) + '/enable').catch(function () {})
            : erpSend('POST', '/api/users/' + encodeURIComponent(id) + '/revoke-sessions').catch(function () {}).then(function () { return u.isActive === false ? null : erpSend('POST', '/api/users/' + encodeURIComponent(id) + '/disable'); });
          return steps.then(function () { return gw('POST', '/users/delete', { erpUserId: id, userName: u.userName, name: u.fullNameAr, restore: restore }); })
            .then(function () { DU.list = null; toastNE(restore ? 'استُعيد المستخدم' : 'حُذف المستخدم'); location.hash = '#/users'; setTimeout(function () { location.reload(); }, 400); });
        });
      }).catch(function (e) { toastNE(e.message, true); });
    };
  }
  var renderPrev3 = render;
  render = function () { renderPrev3(); if (signedIn() && NE.getToken) { try { usersPage(); } catch (e) {} try { unitsCard(); } catch (e) {} } };
  render();

  /* ---------- 9) المستخدمون: الانتماء لأكثر من وحدة تنظيمية (2026-12-06) ----------
     ERP يقبل «وحدة تنظيمية» واحدة للمستخدم. هنا تُضاف وحدات إضافية (مثلاً مدير المالية ومدير العمليات مستخدم واحد):
     · تُحفظ في البوابة، فتظهر للمستخدم الإدارات كلها في الشاشة الرئيسية ونوافذ «المكتب» (التقارير، البروتوكول، المحاضر…)
     · «مدير هذه الوحدة» يجعله مدير الوحدة في الهيكل التنظيمي لـ ERP (اعتماد طلبات الوحدة واستماراتها) */
  var XU = { id: null, user: null, list: null, busy: false };
  // درج المستخدم قد يُرسم خارج #root، فيُراقَب الجسم كله في صفحة المستخدم
  var xuPend = 0; new MutationObserver(function () { if (xuPend || !/^#\/users\//.test(location.hash || '')) return; xuPend = 1; setTimeout(function () { xuPend = 0; try { if (signedIn() && NE.getToken) unitsCard(); } catch (e) {} }, 300); }).observe(document.body, { childList: true, subtree: true });
  function canEditUnits() { var o = org(); return !!o && o.isTop && myPerms().indexOf('users.edit') >= 0; }
  function treeUnits() {
    return erpGet('/api/org/tree').then(function (j) { return (Array.isArray(j) ? j : (j && (j.units || j.items || j.data)) || []).filter(function (u) { return u && !u.isArchived && u.nameAr; }); });
  }
  function setUnitManager(u, userId) {
    var data = { parentId: u.parentId || null, type: u.type, code: u.code || '', nameAr: u.nameAr || '', nameEn: u.nameEn || '', description: u.description || '', managerUserId: userId, sortOrder: u.sortOrder || 0 };
    return erpSend('PUT', '/api/org/units/' + encodeURIComponent(u.id), { data: data, version: u.version });
  }
  function unitsCard() {
    var m = /^#\/users\/([^/?#]+)/.exec(location.hash || '');
    var old = document.getElementById('ne-xunits');
    if (!m || !canEditUnits()) { if (old) old.remove(); return; }
    var id = decodeURIComponent(m[1]);
    var lab = [].slice.call(document.querySelectorAll('label')).filter(function (l) { var t = (l.textContent || '').trim(); return t.indexOf('الوحدة التنظيمية') === 0 && (l.querySelector('select') || t === 'الوحدة التنظيمية'); })[0];
    if (!lab) return;
    var field = lab.querySelector('select') ? lab : lab.parentNode; if (!field) return;
    if (old && old.dataset.id === id && old.previousElementSibling === field) return;
    if (old) old.remove();
    var card = document.createElement('div'); card.id = 'ne-xunits'; card.dataset.id = id;
    card.style.cssText = 'border:1px solid #d6e4de;border-radius:12px;padding:12px;margin:10px 0;background:#f7fbf9';
    card.innerHTML = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><b style="color:#194239">وحدات تنظيمية إضافية</b><span style="font-size:12px;color:#5b6b66">ينتمي المستخدم إليها إضافةً إلى وحدته الأساسية — يرى أعمال كل إداراته ويأخذ صلاحياتها (مثلاً إضافة «المبيعات والتسويق» تتيح له ملفات التنفيذ المؤرشفة)</span></div><div class="nx-l" style="font-size:13px;color:#5b6b66">جارٍ التحميل…</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><select class="input nx-s" style="flex:1;min-width:180px"></select><label style="display:flex;align-items:center;gap:5px;font-size:13px;white-space:nowrap"><input type="checkbox" class="nx-m"> مدير هذه الوحدة</label><button type="button" class="nx-a" style="border:1px solid #194239;color:#194239;border-radius:10px;padding:6px 12px;font-weight:700;background:#fff">＋ إضافة</button></div>';
    field.insertAdjacentElement('afterend', card);
    var L = card.querySelector('.nx-l'), S = card.querySelector('.nx-s');
    var units = [], user = null, cur = [];
    function draw() {
      L.innerHTML = cur.length ? cur.map(function (u, i) { return '<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;background:#fff;border:1px solid #e3ebe7;margin-bottom:5px"><b style="flex:1">' + hesc(u.nameAr) + '</b>' + (u.manager ? '<span style="font-size:12px;background:#194239;color:#fff;border-radius:99px;padding:1px 9px">مدير الوحدة</span>' : '<span style="font-size:12px;color:#5b6b66">عضو</span>') + '<button type="button" data-rm="' + i + '" title="إزالة" style="border:0;background:none;color:#b42318;font-size:16px;cursor:pointer">✕</button></div>'; }).join('') : '<span>لا توجد — المستخدم ينتمي إلى وحدته الأساسية فقط</span>';
      var used = {}; cur.forEach(function (u) { used[u.unitId] = 1; }); if (user && user.orgUnit) used[user.orgUnit.id] = 1;
      S.innerHTML = '<option value="">— اختر وحدة —</option>' + units.filter(function (u) { return !used[u.id]; }).map(function (u) { return '<option value="' + u.id + '">' + hesc(u.nameAr) + '</option>'; }).join('');
    }
    function save(next, mgrChange) {
      // أي تغيير على «مدير الوحدة» في هيكل ERP يحتاج تأكيداً صريحاً
      if (mgrChange && !confirm(mgrChange.userId ? 'سيُعيَّن «' + (user.fullNameAr || user.userName) + '» مديراً لوحدة «' + mgrChange.unit.nameAr + '» في الهيكل التنظيمي لـ ERP. متابعة؟' : 'سيُزال «' + (user.fullNameAr || user.userName) + '» من إدارة وحدة «' + mgrChange.unit.nameAr + '» في الهيكل التنظيمي لـ ERP. متابعة؟')) return Promise.resolve();
      card.style.opacity = '.6';
      var p = mgrChange ? setUnitManager(mgrChange.unit, mgrChange.userId) : Promise.resolve();
      return p.then(function () { return gw('POST', '/users/units', { userName: user.userName, units: next }); })
        .then(function (j) { cur = j.units || next; draw(); toastNE('حُفظت وحدات المستخدم'); XU.list = null; }, function (e) { toastNE(e.message, true); })
        .then(function () { card.style.opacity = ''; });
    }
    card.addEventListener('click', function (ev) {
      var rm = ev.target.closest('[data-rm]');
      if (rm) {
        var i = +rm.getAttribute('data-rm'), x = cur[i], u = units.filter(function (z) { return z.id === x.unitId; })[0];
        var next = cur.filter(function (_, j) { return j !== i; });
        save(next, x.manager && u && u.managerUserId === id ? { unit: u, userId: null } : null).then(function () { if (x.manager && u) u.managerUserId = null; });
        return;
      }
      if (ev.target.closest('.nx-a')) {
        var uid2 = S.value; if (!uid2) { toastNE('اختر الوحدة', true); return; }
        var u2 = units.filter(function (z) { return z.id === uid2; })[0], mg = card.querySelector('.nx-m').checked;
        if (mg && u2.managerUserId && u2.managerUserId !== id && !confirm('للوحدة «' + u2.nameAr + '» مدير آخر في الهيكل التنظيمي. هل تريد جعل هذا المستخدم مديرها بدلاً منه؟')) return;
        var nx = cur.concat([{ unitId: u2.id, code: u2.code || '', nameAr: u2.nameAr, manager: mg }]);
        save(nx, mg ? { unit: u2, userId: id } : null).then(function () { if (mg) u2.managerUserId = id; card.querySelector('.nx-m').checked = false; });
      }
    });
    Promise.all([treeUnits(), erpGet('/api/users/' + encodeURIComponent(id))]).then(function (r) {
      units = r[0]; user = (r[1] && (r[1].user || r[1])) || {};
      if (!user.userName) throw new Error('تعذّر قراءة المستخدم');
      return gw('GET', '/users/units?user=' + encodeURIComponent(user.userName)).then(function (j) { cur = j.units || []; draw(); });
    }).catch(function (e) { L.textContent = e.message; });
  }
})();

/* ===== PU-F02 «محضر مقارنة عروض أسعار» — تعديلات 2026-12-02 =====
   ١) فوارز الآلاف في الأسعار  ٢) أعمدة «المادة» و«سعر المادة» بعد المورد و«السعر كتابةً» بعد السعر الإجمالي
   ٣) يُرسل الطلب إلى الإدارة العليا للاعتماد  ٤) المورد يُختار من الموردين المدرجين فقط
   تُحقن داخل إطار الموارد البشرية (/hr/) لأن شيفرة ERP مترجمة ولا تُعدَّل مباشرة */
(function () {
  function hrExt() {
    if (window.__nePUF02) return; window.__nePUF02 = 1;
    var COLS = ['المورد', 'المادة', 'سعر المادة', 'السعر الإجمالي', 'السعر كتابةً', 'مدة التجهيز', 'الضمان / الملاحظات'];
    var TOP = 'الإدارة العليا';
    // ملاحظة: سياسة أمان الصفحة تمنع eval، فالوصول إلى متغيرات ERP العامة يكون بالاسم مباشرة
    function G(n) { try { if (n === 'FX_FORMS') return typeof FX_FORMS !== 'undefined' ? FX_FORMS : undefined; if (n === 'state') return typeof state !== 'undefined' ? state : undefined; if (n === 'toast') return typeof toast !== 'undefined' ? toast : undefined; } catch (e) {} return undefined; }
    function tst(m, k) { var t = G('toast'); if (typeof t === 'function') t(m, k); else console.warn(m); }
    function num(s) { s = String(s == null ? '' : s).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/[٫]/g, '.').replace(/[^\d.]/g, ''); return s === '' ? NaN : Number(s); }
    function fmt(s) { var n = num(s); if (!isFinite(n)) return ''; var p = String(s).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/[^\d.]/g, '').split('.'); return Number(p[0] || 0).toLocaleString('en-US') + (p.length > 1 ? '.' + p[1].slice(0, 3) : ''); }
    var ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
    var TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
    var HUN = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
    function w999(n) { var h = Math.floor(n / 100), r = n % 100, o = []; if (h) o.push(HUN[h]); if (r) { if (r < 20) o.push(ONES[r]); else { var u = r % 10; o.push(u ? ONES[u] + ' و' + TENS[Math.floor(r / 10)] : TENS[Math.floor(r / 10)]); } } return o.join(' و'); }
    var SC = [['', '', '', ''], ['ألف', 'ألفان', 'آلاف', 'ألف'], ['مليون', 'مليونان', 'ملايين', 'مليون'], ['مليار', 'ملياران', 'مليارات', 'مليار']];
    function words(n) {
      n = Math.floor(n); if (!n) return 'صفر'; var parts = [], i = 0;
      while (n > 0 && i < SC.length) { var g = n % 1000; n = Math.floor(n / 1000);
        if (g) { var s = SC[i], t; if (!i) t = w999(g); else if (g === 1) t = s[0]; else if (g === 2) t = s[1]; else if (g <= 10) t = w999(g) + ' ' + s[2]; else t = w999(g) + ' ' + s[3]; parts.unshift(t); }
        i++; }
      return parts.join(' و');
    }
    function inWords(v) { var n = num(v); return isFinite(n) && n > 0 ? words(n) + ' دينار عراقي لا غير' : ''; }
    function suppliers() { var s = G('state'); var l = (s && s.suppliers) || []; return l.map(function (x) { return x.name; }).filter(Boolean).sort(function (a, b) { return a.localeCompare(b, 'ar'); }); }

    // HR-F06 مذكرة داخلية — استفسار (2026-12-03): من الموارد البشرية إلى الموظف أو من الموظف إلى الموارد البشرية
    var DIR_HR = 'من الموارد البشرية إلى الموظف', DIR_EMP = 'من الموظف إلى الموارد البشرية';
    function addInquiry(F) {
      if (F.some(function (x) { return x.id === 'inquiry'; })) return;
      F.push({ id: 'inquiry', dept: 'HR', code: 'HR-F06', cat: 'personnel', title: 'مذكرة داخلية — استفسار', req: true, self: true,
        desc: 'استفسار من الموارد البشرية إلى موظف، أو من الموظف إلى الموارد البشرية. يكتب الطرف الآخر الرد من زر «تعديل» في الطلب، ثم تغلقه الموارد البشرية بالاعتماد.',
        fields: [{ k: 'dir', t: 'select', l: 'اتجاه المذكرة', o: [DIR_HR, DIR_EMP], req: 1 }, { k: 'emp', t: 'emp', l: 'الموظف' },
          { k: 'subject', l: 'موضوع الاستفسار', req: 1, w: 2 }, { k: 'question', t: 'textarea', l: 'نص الاستفسار', req: 1 }, { k: 'reply', t: 'textarea', l: 'الرد' }],
        appr: ['مقدّم الاستفسار', 'المُجيب', 'قسم الموارد البشرية'] });
    }
    // غير منتسبي الموارد البشرية: الاتجاه دائماً من الموظف إلى الموارد البشرية، والرد يكتبه الطرف المستلم فقط
    function inquiryForm() {
      var dir = document.getElementById('fx_dir'), rep = document.getElementById('fx_reply'); if (!dir || dir.__ne) return; dir.__ne = 1;
      var info = window.neFormsInfo, hr = !!(info && info.isMember && info.isMember('HR'));
      if (!hr) { if (!dir.value) dir.value = DIR_EMP; [].forEach.call(dir.options, function (o) { if (o.value && o.value !== dir.value) o.disabled = true; }); }
      else if (!dir.value) dir.value = DIR_HR;
      if (rep && !rep.value) rep.placeholder = 'يكتبه الطرف المستلم عند الرد (زر «تعديل» في الطلب)';
    }
    function patchForm() {
      var F = G('FX_FORMS'); if (!F) return false;
      try { addInquiry(F); } catch (e) {}
      // SA-F02 «تقرير زيارة عميل» (2026-12-15): تُقدَّم كطلب ويعتمدها مدير المبيعات والتسويق
      try { var vr = F.find(function (x) { return x.id === 'visit-report'; }); if (vr && !vr.req) { vr.req = true; vr.desc = 'نتيجة زيارة عميل أو جهة والخطوة التالية — يُرسل إلى مدير المبيعات والتسويق للاعتماد.'; }
        // «الشخص المقابَل» صار «الموظف الذي أجرى المقابلة» (اختيار عدة موظفين)، وحقل جديد اختياري «أُجريت المقابلة مع:» (عدة أسماء) — 2026-12-15
        if (vr && !vr.__neMet) {
          vr.__neMet = 1;
          // الترتيب: العميل، التاريخ، الغرض، ثم الحقلان بعرض كامل
          var ct = vr.fields.filter(function (fd) { return fd.k === 'contact'; })[0] || { k: 'contact' }, mt = vr.fields.filter(function (fd) { return fd.k === 'met'; })[0] || { k: 'met' };
          ct.l = 'الموظف الذي أجرى المقابلة'; mt.l = 'أُجريت المقابلة مع:';
          vr.fields = vr.fields.filter(function (fd) { return fd !== ct && fd !== mt; });
          var pi = -1; vr.fields.forEach(function (fd, i) { if (fd.k === 'purpose') pi = i; });
          vr.fields.splice(pi >= 0 ? pi + 1 : vr.fields.length, 0, ct, mt);
        } } catch (e) {}
      var f = F.find(function (x) { return x.id === 'quotes'; }); if (!f) return true; if (f.__ne) return true; f.__ne = 1;
      f.fields.forEach(function (fd) { if (fd.k === 'offers') fd.cols = COLS.slice(); });
      f.req = true; // تُقدَّم كطلب للاعتماد
      if (f.appr.indexOf(TOP) < 0) f.appr = f.appr.concat([TOP]);
      f.desc = 'مقارنة ثلاثة عروض على الأقل واختيار العرض الأنسب — يُرسل إلى الإدارة العليا للاعتماد.';
      return true;
    }
    // الطلبات القديمة (٤ أعمدة) تُعرض بالترتيب الجديد
    function fixOld() {
      var s = G('state'); if (!s || !s.hrrequests) return;
      s.hrrequests.forEach(function (r) {
        if (r.code !== 'PU-F02' || !r.data || !Array.isArray(r.data.offers) || r.__neCols) return; r.__neCols = 1;
        r.data.offers = r.data.offers.map(function (x) { return (Array.isArray(x) && x.length <= 4) ? [x[0] || '', '', '', fmt(x[1]) || x[1] || '', inWords(x[1]), x[2] || '', x[3] || ''] : x; });
      });
    }
    // الإحالة إلى الإدارة العليا عند التقديم
    function wrapDb() {
      var s = G('state'), db = s && s.db; if (!db || db.__nePU) return; db.__nePU = 1;
      var orig = db.collection;
      db.collection = function (n) {
        var c = orig.apply(db, arguments);
        if (n === 'hrrequests' && c && typeof c.add === 'function' && !c.__nePU) {
          var a = c.add; c.__nePU = 1;
          c.add = function (doc) {
            if (doc && doc.code === 'PU-F02' && !doc.stages) { doc.stages = ['final']; doc.stage = 'final'; doc.stageLabel = TOP; doc.routed = 'أُحيل إلى ' + TOP + ' للاعتماد'; }
            // «أمر تغيّب» (ADM-C01): يصدره مدير الشؤون الإدارية والدعم الإداري معتمداً مباشرة — لا يمر بمسار اعتماد
            if (doc && doc.code === 'ADM-C01' && doc.status !== 'approved') {
              var now = new Date().toISOString(), by = doc.createdBy || {};
              doc.stages = ['dept']; doc.stage = 'dept'; doc.stageAt = now; doc.stageLabel = 'مدير الشؤون الإدارية والدعم الإداري';
              doc.status = 'approved'; doc.decidedAt = now; doc.decidedBy = by; doc.effect = doc.effect || '';
              doc.history = (doc.history || []).concat([{ at: now, by: by.name || '', action: 'إصدار واعتماد مباشر — مدير الشؤون الإدارية والدعم الإداري', note: '' }]);
            }
            return a.apply(c, arguments);
          };
        }
        return c;
      };
    }
    function money(inp) {
      if (inp.__ne) return; inp.__ne = 1; inp.setAttribute('inputmode', 'decimal'); inp.style.direction = 'ltr'; inp.style.textAlign = 'right';
      if (inp.value) inp.value = fmt(inp.value);
      inp.addEventListener('input', function () { var end = inp.value.length - inp.selectionEnd; inp.value = fmt(inp.value); try { var p = Math.max(0, inp.value.length - end); inp.setSelectionRange(p, p); } catch (e) {} inp.dispatchEvent(new Event('ne-calc', { bubbles: true })); });
    }
    function enhanceRow(tr) {
      if (tr.__ne) return; var ins = tr.querySelectorAll('input'); if (ins.length < COLS.length) return; tr.__ne = 1;
      var sup = ins[0], unit = ins[2], tot = ins[3], wr = ins[4];
      var list = suppliers(), cur = sup.value;
      var sel = document.createElement('select'); sel.style.width = '100%'; sel.className = 'ne-sup';
      sel.innerHTML = '<option value="">— اختر المورد —</option>' + list.map(function (n) { return '<option>' + n.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }) + '</option>'; }).join('') +
        (cur && list.indexOf(cur) < 0 ? '<option value="__x" data-old="1">' + cur.replace(/</g, '&lt;') + ' (غير مدرج)</option>' : '');
      sel.value = cur ? (list.indexOf(cur) < 0 ? '__x' : cur) : '';
      sup.type = 'hidden'; sup.parentNode.insertBefore(sel, sup);
      sel.addEventListener('change', function () { sup.value = sel.value === '__x' ? cur : sel.value; });
      if (!list.length) sel.title = 'لا يوجد موردون مدرجون — أضفهم من المشتريات › الموردون';
      money(unit); money(tot);
      wr.readOnly = true; wr.style.fontSize = '12px'; wr.tabIndex = -1; wr.style.background = '#f4f6f5'; wr.placeholder = 'يُكتب تلقائياً';
      var upd = function () { wr.value = inWords(tot.value); }; upd();
      tot.addEventListener('input', upd);
    }
    function enhance() {
      try { inquiryForm(); } catch (e) {}
      var t = document.getElementById('fx_offers'); if (!t) return;
      var th = t.querySelectorAll('thead th'); if (th.length !== COLS.length) return;
      if (!t.__neWrap) { t.__neWrap = 1; var wrap = document.createElement('div'); wrap.style.cssText = 'overflow-x:auto;max-width:100%'; t.parentNode.insertBefore(wrap, t); wrap.appendChild(t);
        t.style.minWidth = '1050px'; t.style.tableLayout = 'fixed'; var W = ['17%', '13%', '11%', '12%', '22%', '10%', '15%']; [].forEach.call(th, function (h, i) { h.style.width = W[i]; }); }
      [].forEach.call(t.querySelectorAll('tbody tr'), enhanceRow);
      if (!t.__neHint) { t.__neHint = 1; var p = document.createElement('div'); p.className = 'small'; p.style.cssText = 'margin-top:4px;color:#5b6b66';
        p.textContent = suppliers().length ? 'المورد يُختار من سجل الموردين المدرجين (المشتريات › الموردون). السعر كتابةً يُملأ تلقائياً من السعر الإجمالي.' : 'لا يوجد موردون مدرجون بعد — أضفهم أولاً من المشتريات › الموردون.';
        t.parentNode.insertBefore(p, t.nextSibling); }
    }
    // التحقق عند التقديم: كل سطر فيه بيانات يجب أن يحمل مورداً مدرجاً
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-act="fxSend"]'); if (!b) return;
      var t = document.getElementById('fx_offers'); if (!t) return;
      var list = suppliers(), bad = 0, rows = 0;
      [].forEach.call(t.querySelectorAll('tbody tr'), function (tr) { var v = [].map.call(tr.querySelectorAll('input'), function (i) { return i.value.trim(); }); if (!v.some(Boolean)) return; rows++; if (list.indexOf(v[0]) < 0) bad++; });
      if (bad) { e.stopImmediatePropagation(); e.preventDefault(); tst('اختر المورد من قائمة الموردين المدرجين في كل سطر من العروض', 'err'); }
      else if (!rows) { e.stopImmediatePropagation(); e.preventDefault(); tst('أدخل عرضاً واحداً على الأقل', 'err'); }
    }, true);
    var tries = 0;
    (function boot() { if (!patchForm() && tries++ < 300) return setTimeout(boot, 100);
      // إعادة رسم الشاشة الحالية حتى تظهر الاستمارة بإعداداتها الجديدة
      try { if (typeof render === 'function') render(); } catch (e) {}
      /* (2026-12-20) إلغاء مرحلة «القسم المختص»: الاعتماد يجري من المسؤول المباشر فقط، ويُعدّ اعتماده نهائياً
         (فتعمل آثار الاعتماد كاملة، مثل تسجيل الإجازة). تبقى مرحلة القسم إذا كان القسم المعتمِد هو «قسم إدارة الجودة»،
         وتبقى مرحلة «المدير المفوّض» حيث هي مضبوطة في الاستمارة. الطلب الذي لا مسؤول مباشر له يبقى للقسم المختص. */
      function isQualityReq(r) {
        try {
          var fx = window.neFx; if (!fx) return false;
          var cf = (fx.customForms() || []).filter(function (f) { return f.id === r.formId; })[0]; if (!cf || !cf.raw) return false;
          var by = (fx.ORG && fx.ORG.byId) || {}, ap = (cf.raw.perms && cf.raw.perms.approve) || {};
          var ids = [cf.raw.unitId].concat(ap.units || []);
          return ids.some(function (id) { var u = by[id]; return u && /جود/.test(u.nameAr || u.name || ''); });
        } catch (e) { return false; }
      }
      function trimStages() {
        var s = G('state'); if (!s || !s.hrrequests) return;
        s.hrrequests.forEach(function (r) {
          if (!r || r.status !== 'pending' || r.stage !== 'manager' || !Array.isArray(r.stages) || r.stages.indexOf('dept') < 0) return;
          if (isQualityReq(r)) return;
          r.stages = r.stages.filter(function (x) { return x !== 'dept'; });
        });
      }
      /* (2026-12-30) اعتماد واحد وأثر واحد: لا يُنفَّذ القرار مرتين بالنقر المزدوج، ولا على طلب صدر فيه قرار من مسؤول آخر.
         وسجل الإجازة/العهدة الناتج عن الاعتماد يحمل معرّفاً ثابتاً مشتقاً من الطلب، فلا يتكرر مهما أُعيدت المحاولة. */
      var deciding = null;
      function wrapDecide() {
        var A = window.__actions; if (!A || !A.rqDecide || A.rqDecide.__neOnce) return;
        var orig = A.rqDecide;
        var once = async function (t) {
          var id = t.getAttribute('data-id'), foot = t.parentNode;
          if (deciding) { tst('يُنفَّذ القرار الآن — انتظر لحظة', ''); return; }
          deciding = { id: id, n: {} };
          var bs = foot ? [].slice.call(foot.querySelectorAll('[data-act="rqDecide"]')) : []; bs.forEach(function (b) { b.disabled = true; });
          try {
            var r = await fetch('/api/hrms/load', { headers: { Authorization: 'Bearer ' + window.parent.neErpAuth.token() }, cache: 'no-store' });
            var j = r.ok ? await r.json() : null, cur = j && j.collections && j.collections.hrrequests && j.collections.hrrequests[id];
            if (cur && cur.status !== 'pending') {
              tst('صدر قرار في هذا الطلب مسبقاً' + (cur.decidedBy && cur.decidedBy.name ? ' من ' + cur.decidedBy.name : '') + ' — لا يُعتمد أكثر من مرة', 'err');
              try { A.closeModal(); } catch (e) {} return;
            }
            await orig(t);
          } catch (e) { tst('تعذّر تنفيذ القرار: ' + (e.message || e), 'err'); }
          finally { deciding = null; bs.forEach(function (b) { b.disabled = false; }); }
        };
        once.__neOnce = true; once.__guarded = true; A.rqDecide = once;
      }
      function wrapEffects() {
        var s = G('state'), db = s && s.db; if (!db || db.__neOnce) return; db.__neOnce = 1;
        var orig = db.collection;
        db.collection = function (n) {
          var c = orig.apply(db, arguments);
          if ((n === 'attendance' || n === 'custody') && deciding && c) {
            var ctx = deciding;
            return Object.assign({}, c, { add: async function (doc) {
              var k = ctx.n[n] = (ctx.n[n] || 0) + 1, d = c.doc('rq-' + ctx.id + (n === 'custody' ? '-' + k : ''));
              await d.set(doc); return d;
            } });
          }
          return c;
        };
      }
      // الرصيد: اليوم الواحد من نوع الإجازة نفسه يُحسب مرة واحدة ولو تكرر سجله
      function wrapBalance() {
        if (typeof window.leaveSummary !== 'function' || window.leaveSummary.__neOnce || typeof window.workDaysIn !== 'function') return;
        var orig = window.leaveSummary;
        var f = function (empId, year) {
          var out = orig(empId, year), s = G('state'), wk = window.hrS().weekend, seen = {}, sum = { annual: 0, sick: 0, emergency: 0, unpaid: 0 };
          (s.attendance || []).forEach(function (a) {
            if (a.employeeId !== empId || a.kind !== 'leave' || !a.leaveFrom) return;
            var k = a.leaveType || 'annual', d = new Date(a.leaveFrom + 'T00:00:00'), end = new Date((a.leaveTo || a.leaveFrom) + 'T00:00:00');
            for (var i = 0; d <= end && i < 800; i++, d.setDate(d.getDate() + 1)) {
              if (d.getFullYear() !== +year || wk.indexOf(d.getDay()) >= 0) continue;
              var key = k + d.getTime(); if (seen[key]) continue; seen[key] = 1; sum[k] = (sum[k] || 0) + 1;
            }
          });
          return Object.assign(out, sum, { remaining: out.entitlement - sum.annual });
        };
        f.__neOnce = true; window.leaveSummary = f;
      }
      function once() { wrapDb(); fixOld(); trimStages(); wrapDecide(); wrapEffects(); wrapBalance(); }
      setInterval(function () { try { once(); } catch (e) {} }, 1500); try { once(); } catch (e) {}
      new MutationObserver(function () { try { enhance(); } catch (e) {} }).observe(document.documentElement, { childList: true, subtree: true });
    })();
  }
  var SRC = '(' + hrExt.toString() + ')();';
  function inject() {
    [].forEach.call(document.querySelectorAll('iframe'), function (f) {
      try { var w = f.contentWindow, d = f.contentDocument; if (!w || !d || !d.body || w.__nePUF02 || !/\/hr\//.test(w.location.pathname)) return;
        var s = d.createElement('script'); s.textContent = SRC; d.body.appendChild(s); } catch (e) {}
    });
  }
  setInterval(inject, 800);
})();

/* ===== اختيار «اسم المسؤول» / «الفني المكلف» في استمارات العمليات (PRJ-C01, PRJ-C02) — 2026-12-05 =====
   كان الحقل من نوع «موظف» فيُقفل على مقدّم الطلب نفسه للموظف الذي لا يملك صلاحية التعديل، ويُطبع باسم مقدّم الطلب.
   أصبح الحقل نصاً (empPick) — وهنا تُضاف إليه قائمة اقتراحات بأسماء الموظفين ليختار منها أي موظف يقدّم الاستمارة */
(function () {
  function hrPick() {
    if (window.__neEmpPick) return; window.__neEmpPick = 1;
    var LABEL = /اسم المسؤول|الفني المكلف/;
    function names() {
      var s; try { s = typeof state !== 'undefined' ? state : null; } catch (e) { s = null; }
      var l = (s && s.employees) || [];
      return l.filter(function (e) { return e && e.name && e.status !== 'terminated'; })
        .map(function (e) { return e.name; })
        .filter(function (n, i, a) { return a.indexOf(n) === i; })
        .sort(function (a, b) { return a.localeCompare(b, 'ar'); });
    }
    function st() { try { return typeof state !== 'undefined' ? state : null; } catch (e) { return null; } }
    function units() {
      var O = window.neFx && window.neFx.ORG, l = (O && O.units) || [];
      return l.filter(function (u) { return u && u.nameAr && !u.isArchived; }).map(function (u) { return u.nameAr; })
        .filter(function (n, i, a) { return a.indexOf(n) === i; });
    }
    function unitName(id) { var O = window.neFx && window.neFx.ORG, u = O && O.byId && O.byId[id]; if (!u && O && O.units) u = O.units.filter(function (x) { return x.id === id; })[0]; return (u && u.nameAr) || ''; }
    function lbl(f) { var lb = f.querySelector('label'); return lb ? lb.textContent.replace(/[*★]/g, '').replace(/\s+/g, ' ').trim() : ''; }
    function attach(inp, list, ph) {
      inp.__nePick = 1;
      var dl = document.createElement('datalist'); dl.id = 'nePick' + Math.random().toString(36).slice(2, 7);
      dl.innerHTML = list.map(function (n) { return '<option value="' + n.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }) + '">'; }).join('');
      inp.setAttribute('list', dl.id); inp.setAttribute('autocomplete', 'off');
      inp.placeholder = ph; inp.after(dl);
    }
    function setIf(form, re, v) {
      if (!v) return;
      [].forEach.call(form.querySelectorAll('.field'), function (f) {
        if (!re.test(lbl(f))) return; var i = f.querySelector('input:not([type]), input[type="text"]');
        if (!i || i.readOnly || i.disabled || i.value.trim()) return;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v);
        i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
    function enhance() {
      [].forEach.call(document.querySelectorAll('.fx-form .field'), function (f) {
        var lb = f.querySelector('label'), inp = f.querySelector('input:not([type]), input[type="text"]');
        if (!lb || !inp || inp.__nePick) return;
        var t = lbl(f);
        if (LABEL.test(lb.textContent)) {
          attach(inp, names(), inp.placeholder || 'اكتب اسم الموظف أو اختره من القائمة…'); inp.disabled = false; inp.readOnly = false;
        } else if (/^اسم الموظف$/.test(t) && !inp.readOnly && !inp.disabled) {
          // اختيار الموظف من القائمة، ثم ملء عنوانه الوظيفي وقسمه تلقائياً إن كانا فارغين
          attach(inp, names(), 'اختر الموظف من القائمة…');
          inp.addEventListener('change', function () {
            var s = st(), v = inp.value.trim(), e = s && (s.employees || []).filter(function (x) { return x && x.name === v; })[0];
            if (!e) return; var form = inp.closest('.fx-form') || document;
            setIf(form, /^(العنوان الوظيفي|المسمى الوظيفي)$/, e.jobTitle || e.position || '');
            setIf(form, /^(القسم \/ الوحدة|القسم|الوحدة|القسم \/ الشعبة)$/, unitName(e.orgUnitId));
          });
        } else if (/^(القسم \/ الوحدة|القسم \/ الشعبة)$/.test(t) && !inp.readOnly && !inp.disabled) {
          attach(inp, units(), 'اختر القسم من القائمة…');
        }
      });
      // زر «✕ مسح» لكل حقل غير إجباري (الوقت والتاريخ والأرقام والقوائم…) في كل الاستمارات — لحذف قيمة أُدخلت بالخطأ
      if (!document.getElementById('ne-clr-css')) { var cs = document.createElement('style'); cs.id = 'ne-clr-css'; cs.textContent = '.ne-clrw{position:relative;display:flex;align-items:center;gap:6px}.ne-clrw>input,.ne-clrw>select{flex:1;min-width:0}.ne-clr{flex:none;border:1px solid #e3c9c6;background:#fff5f4;color:#c0392b;border-radius:8px;height:34px;padding:0 10px;font:inherit;font-size:13px;font-weight:700;cursor:pointer}.ne-clr[hidden]{display:none}'; document.head.appendChild(cs); }
      [].forEach.call(document.querySelectorAll('.fx-form .field'), function (f) {
        var lb = f.querySelector('label'); if (!lb || /\*/.test(lb.textContent)) return;
        var el = f.querySelector('input[type="time"], input[type="date"], input[type="datetime-local"], input[type="month"], input[type="number"], input:not([type]), input[type="text"], select');
        if (!el || el.__neClr || el.disabled || el.readOnly || el.closest('table') || f.querySelector('.ne-files, [data-ne-files]') || getComputedStyle(el).display === 'none') return;
        el.__neClr = 1;
        var w = document.createElement('div'); w.className = 'ne-clrw'; el.parentNode.insertBefore(w, el); w.appendChild(el);
        var dl = el.getAttribute('list') && document.getElementById(el.getAttribute('list')); if (dl) w.appendChild(dl);
        var b = document.createElement('button'); b.type = 'button'; b.className = 'ne-clr'; b.textContent = '✕ مسح'; b.title = 'حذف القيمة';
        function sync() { var hid = false; try { hid = getComputedStyle(el).display === 'none'; } catch (e) { } b.hidden = hid || !String(el.value || '').trim(); }
        setTimeout(sync, 600);
        b.onclick = function () {
          var P = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
          Object.getOwnPropertyDescriptor(P, 'value').set.call(el, ''); if (el.tagName === 'SELECT') el.selectedIndex = [].findIndex.call(el.options, function (o) { return o.value === ''; });
          el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); sync();
        };
        el.addEventListener('input', sync); el.addEventListener('change', sync); w.appendChild(b); sync();
      });
      // «أمر تغيّب»: يصدره مدير الشؤون الإدارية معتمداً مباشرة — زر الإرسال بعنوان «إصدار الأمر»
      [].forEach.call(document.querySelectorAll('button'), function (bt) {
        if (bt.__neAdm || (bt.textContent || '').trim() !== 'تقديم كطلب للاعتماد') return;
        var m = bt.closest('.modal, [role="dialog"], .fx-modal') || bt.parentElement && bt.parentElement.parentElement;
        if (!m || !/أمر تغيّب|ADM-C01/.test(m.textContent || '')) return;
        bt.__neAdm = 1; bt.textContent = '✔ إصدار الأمر (معتمد مباشرة)';
      });
    }
    enhance();
    new MutationObserver(function () { try { enhance(); } catch (e) {} }).observe(document.documentElement, { childList: true, subtree: true });
  }
  var SRC = '(' + hrPick.toString() + ')();';
  setInterval(function () {
    [].forEach.call(document.querySelectorAll('iframe'), function (f) {
      try { var w = f.contentWindow, d = f.contentDocument; if (!w || !d || !d.body || w.__neEmpPick || !/\/hr\//.test(w.location.pathname)) return;
        var s = d.createElement('script'); s.textContent = SRC; d.body.appendChild(s); } catch (e) {}
    });
  }, 900);
})();

/* ===== SA-F02 «تقرير زيارة عميل»: اختيار عدة أسماء في حقل واحد — 2026-12-15 =====
   · «الموظف الذي أجرى المقابلة» (fx_contact): كتابة اسم موظف أو أكثر (أُزيلت قائمة اختيار الموظفين بطلب المستخدم)
   · «أُجريت المقابلة مع:» (fx_met): كتابة أكثر من اسم (Enter أو فاصلة بعد كل اسم)
   تُحفظ القيمة في الحقل الأصلي نصاً مفصولاً بـ «، » فتظهر كما هي في الطلب والطباعة والمسودات */
(function () {
  function hrMulti() {
    if (window.__neMulti) return; window.__neMulti = 1;
    var SEP = '، ';
    var DEFS = [
      { id: 'fx_contact', re: /الموظف الذي أجرى المقابلة/, emp: false, ph: 'اكتب اسم الموظف ثم اضغط Enter أو فاصلة لإضافة اسم آخر…' },
      { id: 'fx_met', re: /أُجريت المقابلة مع|أجريت المقابلة مع/, emp: false, ph: 'اكتب الاسم ثم اضغط Enter أو فاصلة لإضافة اسم آخر…' },
      // (2026-12-21) SAL-C03 «تقرير زيارة تسويقية ميدانية»
      { form: /تقرير زيارة تسويقية ميدانية/, re: /^\s*فريق التسويق/, emp: true, ph: 'اختر موظفاً أو أكثر من الموظفين المسجلين…', hint: 'اختر موظفاً أو أكثر من القائمة' },
      { form: /تقرير زيارة تسويقية ميدانية/, re: /^\s*اسم مسؤول المؤسسة/, emp: false, ph: 'اكتب الاسم والصفة ثم اضغط Enter لإضافة اسم آخر…', hint: 'يمكن إضافة أكثر من اسم — اضغط Enter بعد كل اسم' },
      { form: /تقرير زيارة تسويقية ميدانية/, re: /^\s*الهاتف/, emp: false, ph: 'اكتب الرقم ثم اضغط Enter لإضافة رقم آخر…', hint: 'يمكن إضافة أكثر من رقم — اضغط Enter بعد كل رقم', tel: true }
    ];
    function inForm(inp, re) {
      var a = inp;
      for (var i = 0; i < 14 && a; i++) {
        a = a.parentElement; if (!a) break;
        var h = a.querySelector('h1,h2,h3,h4,header,.modal-title,.mh');
        if (h && re.test(h.textContent || '')) return true;
      }
      return false;
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function uniq(n, i, a) { return a.indexOf(n) === i; }
    function emps() {
      var s; try { s = typeof state !== 'undefined' ? state : null; } catch (e) { s = null; }
      return ((s && s.employees) || []).filter(function (e) { return e && e.name && e.status !== 'terminated'; })
        .map(function (e) { return String(e.name).trim(); }).filter(uniq).sort(function (a, b) { return a.localeCompare(b, 'ar'); });
    }
    function split(v) { return String(v || '').split(/\s*[،,]\s*|\n+/).map(function (x) { return x.trim(); }).filter(Boolean).filter(uniq); }
    function css() {
      if (document.getElementById('neMultiCss')) return;
      var st = document.createElement('style'); st.id = 'neMultiCss';
      st.textContent = '.nem{position:relative}.nem-box{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:44px;padding:5px 8px;border:1px solid #d4ddd9;border-radius:10px;background:#fff;cursor:text}' +
        '.nem-box:focus-within{border-color:#3f9a5a;box-shadow:0 0 0 3px rgba(99,199,109,.18)}' +
        '.nem-chip{display:inline-flex;align-items:center;gap:4px;background:#eaf6ec;color:#174138;border:1px solid #cfe6d4;border-radius:99px;padding:2px 4px 2px 10px;font-size:14px;font-weight:600}' +
        '.nem-chip button{border:0;background:#174138;color:#fff;width:18px;height:18px;border-radius:50%;cursor:pointer;font-size:11px;line-height:18px;padding:0}' +
        '.nem-in{flex:1;min-width:140px;border:0!important;outline:0;box-shadow:none!important;padding:6px 2px!important;font:inherit;background:transparent}' +
        '.nem-dd{position:absolute;inset-inline:0;top:100%;margin-top:4px;z-index:50;background:#fff;border:1px solid #d4ddd9;border-radius:10px;box-shadow:0 10px 28px rgba(0,0,0,.14);max-height:240px;overflow:auto;display:none}' +
        '.nem-dd.on{display:block}.nem-dd label{display:flex;align-items:center;gap:8px;padding:8px 12px;cursor:pointer;font-size:14px;margin:0;font-weight:400}' +
        '.nem-dd label:hover{background:#f3f8f5}.nem-dd input{width:16px;height:16px;accent-color:#174138}.nem-dd .nem-e{padding:10px 12px;color:#5b6b66;font-size:13px}' +
        '.nem-h{font-size:12px;color:#5b6b66;margin-top:4px}';
      document.head.appendChild(st);
    }
    function setVal(inp, arr) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, arr.join(SEP));
      inp.__neSelf = 1; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); inp.__neSelf = 0;
    }
    function build(inp, d) {
      inp.__neMulti = 1; inp.__neClr = 1; css();
      var fld = inp.closest('.field'); if (fld) fld.style.gridColumn = '1/-1';
      var host = inp.parentNode && inp.parentNode.classList && inp.parentNode.classList.contains('ne-clrw') ? inp.parentNode : inp;
      host.style.display = 'none';
      var w = document.createElement('div'); w.className = 'nem';
      w.innerHTML = '<div class="nem-box"><input class="nem-in" type="text" autocomplete="off"></div>' + (d.emp ? '<div class="nem-dd"></div>' : '') +
        '<div class="nem-h">' + (d.hint || (d.emp ? 'اختر موظفاً أو أكثر من القائمة' : 'يمكن كتابة أكثر من اسم')) + '</div>';
      host.parentNode.insertBefore(w, host.nextSibling);
      var box = w.querySelector('.nem-box'), q = w.querySelector('.nem-in'), dd = w.querySelector('.nem-dd');
      q.placeholder = d.ph; if (d.tel) { q.inputMode = 'tel'; q.dir = 'ltr'; }
      function cur() { return split(inp.value); }
      function draw() {
        [].forEach.call(box.querySelectorAll('.nem-chip'), function (c) { c.remove(); });
        cur().forEach(function (n) {
          var c = document.createElement('span'); c.className = 'nem-chip'; c.innerHTML = esc(n) + '<button type="button" title="إزالة">✕</button>';
          c.querySelector('button').onclick = function (ev) { ev.stopPropagation(); setVal(inp, cur().filter(function (x) { return x !== n; })); draw(); list(); };
          box.insertBefore(c, q);
        });
        q.placeholder = cur().length ? '' : d.ph;
      }
      function list() {
        if (!dd) return;
        var sel = cur(), t = q.value.trim(), all = emps().filter(function (n) { return !t || n.indexOf(t) >= 0; });
        dd.innerHTML = all.length ? all.slice(0, 200).map(function (n) { return '<label><input type="checkbox" value="' + esc(n) + '"' + (sel.indexOf(n) >= 0 ? ' checked' : '') + '>' + esc(n) + '</label>'; }).join('')
          : '<div class="nem-e">' + (emps().length ? 'لا يوجد موظف بهذا الاسم' : 'لا توجد أسماء موظفين متاحة') + '</div>';
      }
      function add(n) { n = String(n || '').trim(); if (!n) return; var c = cur(); if (c.indexOf(n) < 0) c.push(n); setVal(inp, c); draw(); }
      box.addEventListener('click', function () { q.focus(); });
      if (dd) {
        q.addEventListener('focus', function () { list(); dd.classList.add('on'); });
        q.addEventListener('input', function () { list(); dd.classList.add('on'); });
        dd.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
        dd.addEventListener('change', function (ev) {
          var cb = ev.target; if (!cb || cb.type !== 'checkbox') return;
          var c = cur().filter(function (x) { return x !== cb.value; }); if (cb.checked) c.push(cb.value);
          setVal(inp, c); draw(); q.value = ''; list(); q.focus();
        });
        q.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') { ev.preventDefault(); var f = dd.querySelector('input[type=checkbox]:not(:checked)'); if (f && q.value.trim()) { f.checked = true; f.dispatchEvent(new Event('change', { bubbles: true })); } }
          else if (ev.key === 'Escape') dd.classList.remove('on');
          else if (ev.key === 'Backspace' && !q.value) { var c = cur(); c.pop(); setVal(inp, c); draw(); list(); }
        });
        q.addEventListener('blur', function () { setTimeout(function () { dd.classList.remove('on'); q.value = ''; }, 150); });
      } else {
        q.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ',' || ev.key === '،') { ev.preventDefault(); add(q.value); q.value = ''; }
          else if (ev.key === 'Backspace' && !q.value) { var c = cur(); c.pop(); setVal(inp, c); draw(); }
        });
        q.addEventListener('input', function () { if (/[،,]/.test(q.value)) { split(q.value).forEach(add); q.value = ''; } });
        q.addEventListener('blur', function () { if (q.value.trim()) { add(q.value); q.value = ''; } });
      }
      // تعبئة من الخارج (فتح مسودة / تعديل طلب)
      inp.addEventListener('input', function () { if (!inp.__neSelf) draw(); });
      inp.addEventListener('change', function () { if (!inp.__neSelf) draw(); });
      draw();
    }
    function enhance() {
      DEFS.forEach(function (d) {
        if (d.form) {
          [].forEach.call(document.querySelectorAll('input[id^="fx_"]'), function (inp) {
            if (inp.__neMulti || inp.type !== 'text' || inp.disabled || inp.readOnly) return;
            var f = inp.closest('.field'), lb = f && f.querySelector('label');
            if (!lb || !d.re.test(lb.textContent || '') || !inForm(inp, d.form)) return;
            build(inp, d);
          });
          return;
        }
        var inp = document.getElementById(d.id);
        if (!inp || inp.__neMulti || inp.tagName !== 'INPUT' || inp.disabled || inp.readOnly) return;
        var f = inp.closest('.field'), lb = f && f.querySelector('label');
        if (!lb || !d.re.test(lb.textContent || '')) return;
        build(inp, d);
      });
    }
    enhance();
    new MutationObserver(function () { try { enhance(); } catch (e) {} }).observe(document.documentElement, { childList: true, subtree: true });
  }
  var SRC = '(' + hrMulti.toString() + ')();';
  setInterval(function () {
    [].forEach.call(document.querySelectorAll('iframe'), function (f) {
      try { var w = f.contentWindow, d = f.contentDocument; if (!w || !d || !d.body || w.__neMulti || !/\/hr\//.test(w.location.pathname)) return;
        var s = d.createElement('script'); s.textContent = SRC; d.body.appendChild(s); } catch (e) {}
    });
  }, 900);
})();

/* ===== (2026-12-21) حقول «خيارات متعددة» في نافذة عرض الطلب: تُعرض الخيارات المختارة فقط =====
   ERP يعرض كل الخيارات متلاصقة ويميّز المختار بمربع ملوّن لا يظهر في نافذة العرض. هنا تُستبدل بالمختار فقط
   مفصولاً بـ «، »، أو «—» إن لم يُختر شيء. الطباعة الفارغة (مربعات بلا style) لا تُمسّ. */
(function () {
  function hrChecks() {
    if (window.__neChecks) return; window.__neChecks = 1;
    function fix() {
      [].forEach.call(document.querySelectorAll('.fm-checks:not([data-ne-ck])'), function (box) {
        var spans = [].slice.call(box.children).filter(function (x) { return x.tagName === 'SPAN'; });
        if (!spans.length) return;
        var ii = spans.map(function (sp) { return sp.querySelector('i'); });
        if (!ii.some(function (i) { return i && i.hasAttribute('style'); })) return; // طباعة فارغة
        var sel = spans.filter(function (sp, k) { var i = ii[k]; return i && /background/i.test(i.getAttribute('style') || ''); })
          .map(function (sp) { return (sp.textContent || '').trim(); }).filter(Boolean);
        box.setAttribute('data-ne-ck', '1');
        box.textContent = sel.length ? sel.join('، ') : '—';
      });
    }
    fix();
    new MutationObserver(function () { try { fix(); } catch (e) {} }).observe(document.documentElement, { childList: true, subtree: true });
  }
  var SRC = '(' + hrChecks.toString() + ')();';
  setInterval(function () {
    [].forEach.call(document.querySelectorAll('iframe'), function (f) {
      try { var w = f.contentWindow, d = f.contentDocument; if (!w || !d || !d.body || w.__neChecks || !/\/hr\//.test(w.location.pathname)) return;
        var s = d.createElement('script'); s.textContent = SRC; d.body.appendChild(s); } catch (e) {}
    });
  }, 900);
})();

/* ===== حقل «مرفقات (صور وفيديو)» في منشئ استمارات ERP — 2026-12-06 =====
   · منشئ الاستمارات: نوع حقل جديد «مرفقات (صور وفيديو)» (t:'files')
   · تعبئة الاستمارة: زر إرفاق صور/فيديو (من الكاميرا أو الملفات) — تُرفع إلى البوابة (/api/mobile/office/formfiles، حتى 300MB)
   · القيمة المحفوظة في الطلب: «⟦مرفقات⟧ الاسم¦الرقم¦النوع ؛ …» وتُعرض صوراً ومقاطع في نافذة الطلب وفي الطباعة */
(function () {
  function hrFiles() {
    if (window.__neFiles) return; window.__neFiles = 1;
    var TAG = '⟦مرفقات⟧', SEP = ' ؛ ', TOPW = window.top;
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function tok() { try { return TOPW.__NE && TOPW.__NE.field && TOPW.__NE.field.token; } catch (e) { return null; } }
    function ensure() { if (tok()) return Promise.resolve(tok()); try { return TOPW.__neFieldSession().then(function () { return tok(); }); } catch (e) { return Promise.reject(new Error('أعد فتح الصفحة من منظومة ERP')); } }
    function clean(n) { return String(n || 'ملف').replace(/[¦؛⟦⟧]/g, ' ').replace(/\s+/g, ' ').trim(); }
    function kind(t, n) { if (/^image\//.test(t || '') || /\.(jpe?g|png|gif|webp|heic|bmp)$/i.test(n)) return 'img'; if (/^video\//.test(t || '') || /\.(mp4|mov|webm|3gp|mkv|avi|m4v)$/i.test(n)) return 'vid'; return 'file'; }
    function parse(v) { v = String(v || '').trim(); if (v.indexOf(TAG) !== 0) return null; return v.slice(TAG.length).split('؛').map(function (s) { return s.trim(); }).filter(Boolean).map(function (s) { var p = s.split('¦'); return { name: (p[0] || '').trim(), id: (p[1] || '').trim(), k: (p[2] || 'file').trim() }; }).filter(function (x) { return x.id; }); }
    function fmt(list) { return list.length ? TAG + ' ' + list.map(function (x) { return clean(x.name) + '¦' + x.id + '¦' + x.k; }).join(SEP) : ''; }
    function url(id) { return location.origin + '/api/mobile/office/formfiles/' + encodeURIComponent(id) + '?t=' + encodeURIComponent(tok() || ''); }
    function css() {
      if (document.getElementById('neFilesCss')) return;
      var st = document.createElement('style'); st.id = 'neFilesCss';
      st.textContent = '.nef-g{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}.nef-i{position:relative;width:120px;border:1px solid #dfe8e3;border-radius:10px;overflow:hidden;background:#f7faf9}' +
        '.nef-i img,.nef-i video{display:block;width:120px;height:90px;object-fit:cover;background:#000}.nef-i .nef-n{font-size:11px;padding:3px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;direction:ltr;text-align:right}' +
        '.nef-i .nef-f{display:flex;align-items:center;justify-content:center;height:90px;font-size:30px}.nef-i button{position:absolute;top:3px;left:3px;border:0;border-radius:99px;width:22px;height:22px;background:rgba(0,0,0,.6);color:#fff;cursor:pointer;line-height:22px;padding:0}' +
        '.nef-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.nef-bar .btn{cursor:pointer}.nef-s{font-size:12px;color:#5b6b66}';
      document.head.appendChild(st);
    }
    function gallery(list, editable) {
      return '<div class="nef-g">' + list.map(function (x, i) {
        var u = url(x.id), m = x.k === 'img' ? '<a href="' + u + '" target="_blank"><img src="' + u + '" alt=""></a>' : x.k === 'vid' ? '<video src="' + u + '" controls preload="metadata" playsinline></video>' : '<a class="nef-f" href="' + u + '" target="_blank">📄</a>';
        return '<div class="nef-i">' + m + '<div class="nef-n" title="' + esc(x.name) + '">' + esc(x.name) + '</div>' + (editable ? '<button type="button" data-nef-rm="' + i + '" title="إزالة">✕</button>' : '') + '</div>';
      }).join('') + '</div>';
    }
    function fileKeys() {
      var s = {}; try { (window.neFx && window.neFx.customForms() || []).forEach(function (f) { (f.fields || []).forEach(function (fd) { if (fd.t === 'files') s['fx_' + fd.k] = 1; }); }); } catch (e) {}
      return s;
    }
    function upload(files, bar) {
      return ensure().then(function (t) {
        return new Promise(function (res, rej) {
          var fd = new FormData(); [].forEach.call(files, function (f) { fd.append('file', f, f.name); });
          var x = new XMLHttpRequest(); x.open('POST', '/api/mobile/office/formfiles'); x.setRequestHeader('Authorization', 'Bearer ' + t);
          x.upload.onprogress = function (e) { if (e.lengthComputable && bar) bar.textContent = 'جارٍ الرفع… ' + Math.round(e.loaded * 100 / e.total) + '%'; };
          x.onload = function () { var j = null; try { j = JSON.parse(x.responseText); } catch (e) {} if (x.status === 200 && j && j.files) res(j.files); else rej(new Error((j && j.message) || 'تعذّر رفع الملفات (' + x.status + ')')); };
          x.onerror = function () { rej(new Error('تعذّر الاتصال بالخادم')); };
          x.send(fd);
        });
      });
    }
    function tst(m, k) { try { if (typeof toast === 'function') return toast(m, k); } catch (e) {} alert(m); }
    // ١) تعبئة الاستمارة
    function enhanceInputs() {
      var keys = null;
      [].forEach.call(document.querySelectorAll('.fx-form .field input[id^="fx_"]'), function (inp) {
        if (inp.__nef) return; if (!keys) keys = fileKeys(); if (!keys[inp.id]) return; inp.__nef = 1;
        var field = inp.closest('.field'); if (field) field.style.gridColumn = '1/-1';
        inp.style.display = 'none';
        var w = document.createElement('div');
        w.innerHTML = '<div class="nef-bar"><label class="btn btn-sm">📷 صورة<input type="file" accept="image/*" multiple hidden></label><label class="btn btn-sm">🎬 فيديو<input type="file" accept="video/*" multiple hidden></label><label class="btn btn-sm btn-ghost">📎 ملفات<input type="file" multiple hidden></label><span class="nef-s"></span></div><div class="nef-list"></div>';
        inp.after(w);
        var st = w.querySelector('.nef-s'), box = w.querySelector('.nef-list');
        function list() { return parse(inp.value) || []; }
        function draw() { var l = list(); box.innerHTML = l.length ? gallery(l, true) : ''; st.textContent = l.length ? l.length + ' مرفق' : 'لا مرفقات — يمكن التقاط صورة أو فيديو بالكاميرا من الهاتف'; }
        function set(l) { inp.value = fmt(l); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); draw(); }
        w.addEventListener('change', function (ev) {
          var fi = ev.target; if (fi.type !== 'file' || !fi.files || !fi.files.length) return;
          var picked = fi.files; st.textContent = 'جارٍ الرفع…';
          upload(picked, st).then(function (got) {
            set(list().concat(got.map(function (g) { return { name: g.name, id: g.id, k: kind(g.type, g.name) }; })));
          }, function (e) { tst(e.message, 'err'); draw(); }).then(function () { fi.value = ''; });
        });
        w.addEventListener('click', function (ev) { var b = ev.target.closest('[data-nef-rm]'); if (!b) return; var l = list(); l.splice(+b.getAttribute('data-nef-rm'), 1); set(l); });
        ensure().then(draw, draw); draw();
      });
    }
    // ٢) عرض الطلب: كل خلية قيمتها مرفقات تُعرض صوراً ومقاطع
    function enhanceViews() {
      [].forEach.call(document.querySelectorAll('td, .fm-v'), function (el) {
        if (el.__nef || el.children.length > 1) return; var l = parse(el.textContent); if (!l) return; el.__nef = 1;
        ensure().then(function () { el.innerHTML = l.length ? gallery(l, false) : '—'; }, function () {});
      });
    }
    // ٣) الطباعة: الصور مصغّرة، والمقاطع بأسمائها
    try {
      if (typeof openPrintWindow === 'function' && !openPrintWindow.__nef) {
        var prevP = openPrintWindow;
        openPrintWindow = function (html) {
          try {
            html = String(html).replace(/⟦مرفقات⟧([^<]*)/g, function (m, rest) {
              var l = parse(TAG + rest.replace(/&amp;/g, '&')) || [];
              if (!l.length) return '';
              return '<div style="display:flex;flex-wrap:wrap;gap:6px">' + l.map(function (x) {
                return x.k === 'img' ? '<img src="' + url(x.id) + '" style="height:38mm;max-width:60mm;object-fit:cover;border:1px solid #ccc;border-radius:2mm">' : '<span style="border:1px solid #ccc;border-radius:2mm;padding:1mm 3mm">' + (x.k === 'vid' ? '🎬 ' : '📄 ') + esc(x.name) + '</span>';
              }).join('') + '</div>';
            });
          } catch (e) {}
          return prevP.apply(this, [html].concat([].slice.call(arguments, 1)));
        };
        openPrintWindow.__nef = 1;
      }
    } catch (e) {}
    // ٤) منشئ الاستمارات: نوع الحقل «مرفقات (صور وفيديو)» — مع الحفاظ على النوع عند تعديل استمارة محفوظة
    var editing = null, bSeen = false;
    document.addEventListener('click', function (ev) { var b = ev.target.closest && ev.target.closest('[data-act="neFdEdit"]'); if (!b) return; try { var f = window.neFx.formById(b.getAttribute('data-id')); editing = f && f.raw ? f.raw.fields || [] : null; } catch (e) { editing = null; } }, true);
    function enhanceBuilder() {
      var sels = document.querySelectorAll('select.fd-t'); if (!sels.length) { if (bSeen) { editing = null; bSeen = false; } return; } bSeen = true;
      [].forEach.call(sels, function (s, i) {
        if (s.__nef) return; s.__nef = 1;
        if (![].some.call(s.options, function (o) { return o.value === 'files'; })) { var o = document.createElement('option'); o.value = 'files'; o.textContent = 'مرفقات (صور وفيديو)'; s.appendChild(o); }
        if (editing && editing[i] && editing[i].t === 'files') { s.value = 'files'; var row = s.parentNode, op = row && row.querySelector('.fd-o'); if (op) op.style.visibility = 'hidden'; }
      });
    }
    css();
    function all() { try { enhanceBuilder(); } catch (e) {} try { enhanceInputs(); } catch (e) {} try { enhanceViews(); } catch (e) {} }
    all();
    var pend = 0; new MutationObserver(function () { if (pend) return; pend = 1; requestAnimationFrame(function () { pend = 0; all(); }); }).observe(document.documentElement, { childList: true, subtree: true });
  }
  var SRC = '(' + hrFiles.toString() + ')();';
  setInterval(function () {
    [].forEach.call(document.querySelectorAll('iframe'), function (f) {
      try { var w = f.contentWindow, d = f.contentDocument; if (!w || !d || !d.body || w.__neFiles || !/\/hr\//.test(w.location.pathname)) return;
        var s = d.createElement('script'); s.textContent = SRC; d.body.appendChild(s); } catch (e) {}
    });
  }, 1000);
})();

/* ===== زر «رجوع» في شريط ERP العلوي — 2026-12-06 =====
   كان يستدعي history.back() فقط: لا يغلق نافذة «المكتب/العمل الميداني» المفتوحة فوق الصفحة ولا النوافذ المنبثقة،
   ويعلق بين صفحتين حين تُحوّل ERP مساراً إلى آخر (مثل #/ ← #/dashboard)، ولا يفعل شيئاً عند فتح الصفحة مباشرة.
   الآن: يغلق النافذة المفتوحة أولاً، ثم يرجع إلى آخر صفحة مختلفة زارها المستخدم (سجل خاص)، وإلا فإلى الرئيسية. */
(function () {
  var KEY = 'ne.backStack', stack = [], going = false;
  try { stack = JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch (e) { stack = []; }
  function norm(h) { h = String(h || '#/'); if (/^#\/\?v=/.test(h)) return h; /* صفحات الواجهة الجديدة: مهامي، الموافقات، الإدارة… */ h = h.split('?')[0]; if (h === '' || h === '#' || h === '#/dashboard') h = '#/'; return h; }
  function saveS() { try { sessionStorage.setItem(KEY, JSON.stringify(stack.slice(-60))); } catch (e) {} }
  function track() {
    var h = norm(location.hash);
    if (going) { going = false; while (stack.length && stack[stack.length - 1] !== h) stack.pop(); if (!stack.length) stack.push(h); saveS(); return; }
    if (stack[stack.length - 1] !== h) { stack.push(h); saveS(); }
  }
  track();
  window.addEventListener('hashchange', track);
  function hrWin() { try { var f = document.querySelector('iframe[src*="/hr/"]'); return f && f.offsetParent !== null ? f.contentWindow : null; } catch (e) { return null; } }
  function closeOverlays() {
    // ١) نافذة «المكتب / العمل الميداني» المنزلقة
    var p = document.getElementById('ne-field');
    if (p && !p.classList.contains('ne-hide')) { var b = document.getElementById('ne-fback'); if (b) { b.click(); return true; } }
    // ٢) معاينة الطباعة ونوافذ الجسر
    var pv = document.querySelector('.ne-pvbar button[data-a="close"]'); if (pv && pv.offsetParent !== null) { pv.click(); return true; }
    // ٣) نافذة منبثقة داخل الموارد البشرية / الاستمارات
    var w = hrWin();
    if (w) { try { if (w.document.getElementById('modalBackdrop')) { if (typeof w.neModalBack === 'function') w.neModalBack(); else w.document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; } } catch (e) {} }
    // ٤) نافذة منبثقة في ERP
    var o = [].filter.call(document.querySelectorAll('.fixed.inset-0'), function (x) { return x.offsetParent !== null || getComputedStyle(x).display !== 'none'; })[0];
    if (o) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; }
    return false;
  }
  function goBack() {
    if (closeOverlays()) return;
    var cur = norm(location.hash);
    while (stack.length && stack[stack.length - 1] === cur) stack.pop();
    var target = stack.length ? stack[stack.length - 1] : '#/';
    saveS();
    if (target === cur) return;
    going = true; location.hash = target;
  }
  window.neBack = goBack;
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('.ne-back-btn'); if (!b) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); goBack();
  }, true);
})();

/* ===== الاستمارات والطلبات: «حفظ كمسودة» قبل الإرسال للاعتماد — 2026-12-06 =====
   · في نافذة تعبئة أي استمارة (كل الأقسام): زر «💾 حفظ كمسودة» بجانب «إرسال»
   · «📝 مسوداتي» في صفحة الاستمارات: فتح المسودة لإكمالها ثم إرسالها، أو حذفها
   · تُحفظ المسودات في البوابة لكل مستخدم (تظهر له من أي جهاز)، وتُحذف تلقائياً بعد إرسال الطلب */
(function () {
  function hrDrafts() {
    if (window.__neDrafts) return; window.__neDrafts = 1;
    var TOPW = window.top, CUR = null, LIST = [], busy = false;
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function tst(m, k) { try { if (typeof toast === 'function') return toast(m, k); } catch (e) {} alert(m); }
    function tok() { try { return TOPW.__NE && TOPW.__NE.field && TOPW.__NE.field.token; } catch (e) { return null; } }
    function ensure() { if (tok()) return Promise.resolve(tok()); try { return TOPW.__neFieldSession().then(function () { return tok(); }); } catch (e) { return Promise.reject(new Error('أعد فتح الصفحة من منظومة ERP')); } }
    function api(method, path, body) {
      return ensure().then(function (t) {
        return fetch('/api/mobile/office/formdrafts' + path, { method: method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: body ? JSON.stringify(body) : undefined })
          .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.message || 'تعذّر الحفظ'); return j; }); });
      });
    }
    function load() { return api('GET', '').then(function (j) { LIST = (j.drafts || []).filter(function (x) { return !/^report:/.test(x.formId || ''); }); drawFab(); return LIST; }, function () { return LIST; }); }
    function formDef(id) { try { return window.neFx.formById(id); } catch (e) { return null; } }
    function fmtD(t) { try { var d = new Date(t); return d.toLocaleDateString('en-GB') + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
    // نسخة من collect() في ERP: قراءة قيم الحقول من النافذة
    function collect(def) {
      var d = {};
      (def.fields || []).forEach(function (fd) {
        var el = document.getElementById('fx_' + fd.k); if (!el || fd.t === 'calc') return;
        if (fd.t === 'checks') d[fd.k] = [].map.call(el.querySelectorAll('input:checked'), function (i) { return i.value; });
        else if (fd.t === 'rating') { var m = {}; (fd.items || []).forEach(function (it, i) { var r = el.querySelector('input[name="fx_' + fd.k + '_' + i + '"]:checked'); if (r) m[it] = r.value; }); d[fd.k] = m; }
        else if (fd.t === 'list') d[fd.k] = [].map.call(el.querySelectorAll('tbody tr'), function (tr) { return [].map.call(tr.querySelectorAll('input'), function (i) { return i.value.trim(); }); }).filter(function (r) { return r.some(Boolean); });
        else d[fd.k] = el.value;
      });
      return d;
    }
    // تعبئة النافذة بقيم المسودة (إجراء ERP لا يمرّر القيم المسبقة)
    function fill(def, data) {
      if (!def) return;
      (def.fields || []).forEach(function (fd) {
        var el = document.getElementById('fx_' + fd.k), v = data[fd.k]; if (!el || v == null || fd.t === 'calc') return;
        if (fd.t === 'checks') { [].forEach.call(el.querySelectorAll('input[type=checkbox]'), function (i) { i.checked = (v || []).indexOf(i.value) >= 0; }); return; }
        if (fd.t === 'rating') { (fd.items || []).forEach(function (it, i) { var r = el.querySelector('input[name="fx_' + fd.k + '_' + i + '"][value="' + String(v[it] || '').replace(/"/g, '') + '"]'); if (r) r.checked = true; }); return; }
        if (fd.t === 'list') {
          var rows = Array.isArray(v) ? v : [], add = document.querySelector('[data-act="fxAddRow"][data-t="fx_' + fd.k + '"]');
          for (var n = 0; n < 50 && el.querySelectorAll('tbody tr').length < rows.length + 1 && add; n++) add.click();
          var trs = el.querySelectorAll('tbody tr');
          rows.forEach(function (r, i) { var ins = trs[i] ? trs[i].querySelectorAll('input') : []; [].forEach.call(ins, function (inp, j) { inp.value = r[j] || ''; }); });
          return;
        }
        el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
    function openForm(formId, data, draftId) {
      var el = document.createElement('div'); el.setAttribute('data-id', formId);
      CUR = { formId: formId, draftId: draftId || null, edit: false };
      try { window.__actions.fxOpen(el); } catch (e) { tst('تعذّر فتح الاستمارة', 'err'); return; }
      CUR = { formId: formId, draftId: draftId || null, edit: false };
      if (data) { try { fill(formDef(formId), data); } catch (e) {} }
    }
    // تتبّع الاستمارة المفتوحة
    document.addEventListener('click', function (ev) {
      var t = ev.target.closest && ev.target.closest('[data-act]'); if (!t) return;
      var a = t.getAttribute('data-act');
      if (a === 'fxOpen') CUR = { formId: t.getAttribute('data-id'), draftId: null, edit: false };
      else if (a === 'rqEdit' || a === 'rqView') CUR = { edit: true };
      else if (a === 'fxSend' && CUR && CUR.draftId) {
        var did = CUR.draftId;
        setTimeout(function () { if (!document.querySelector('#modalBackdrop [data-act="fxSend"]')) api('POST', '/' + encodeURIComponent(did) + '/delete').then(load); }, 3000);
      }
    }, true);
    function saveDraft(btn) {
      if (!CUR || !CUR.formId || busy) return;
      var def = formDef(CUR.formId); if (!def) { tst('تعذّر قراءة الاستمارة', 'err'); return; }
      busy = true; btn.disabled = true; btn.textContent = 'جارٍ الحفظ…';
      api('POST', '', { id: CUR.draftId || undefined, formId: def.id, code: def.code, title: def.title, data: collect(def) }).then(function (j) {
        CUR.draftId = j.draft.id; tst('حُفظت المسودة — تجدها في «مسوداتي»', 'ok');
        try { window.__actions.closeModal(); } catch (e) {}
        load();
      }, function (e) { tst(e.message, 'err'); }).then(function () { busy = false; btn.disabled = false; btn.textContent = '💾 حفظ كمسودة'; });
    }
    function enhanceModal() {
      var send = document.querySelector('#modalBackdrop [data-act="fxSend"]');
      if (!send || !CUR || CUR.edit || !CUR.formId) return;
      if (!document.getElementById('neDraftBtn')) {
        var b = document.createElement('button'); b.type = 'button'; b.id = 'neDraftBtn'; b.className = 'btn';
        b.textContent = '💾 حفظ كمسودة'; b.title = 'احفظ ما كتبته الآن وأكمله لاحقاً قبل الإرسال للاعتماد';
        b.onclick = function () { saveDraft(b); };
        send.parentNode.insertBefore(b, send);
      }
      // حذف المسودة من نافذتها (عند فتح مسودة محفوظة)
      var delB = document.getElementById('neDraftDel');
      if (CUR.draftId && !delB) {
        delB = document.createElement('button'); delB.type = 'button'; delB.id = 'neDraftDel'; delB.className = 'btn btn-ghost';
        delB.style.color = '#b42318'; delB.textContent = '🗑 حذف المسودة';
        delB.onclick = function () {
          if (!CUR || !CUR.draftId || !confirm('حذف هذه المسودة نهائياً؟')) return;
          var did = CUR.draftId; delB.disabled = true;
          api('POST', '/' + encodeURIComponent(did) + '/delete').then(function () {
            CUR.draftId = null; tst('حُذفت المسودة', 'ok'); try { window.__actions.closeModal(); } catch (e) {} load();
          }, function (e) { delB.disabled = false; tst(e.message, 'err'); });
        };
        var dbtn = document.getElementById('neDraftBtn'); dbtn.parentNode.insertBefore(delB, dbtn);
      } else if (!CUR.draftId && delB) delB.remove();
      var form = document.querySelector('#modalBackdrop .fx-form');
      if (form && !document.getElementById('neDraftNote')) {
        var mine = LIST.filter(function (x) { return x.formId === CUR.formId && x.id !== CUR.draftId; });
        var n = document.createElement('div'); n.id = 'neDraftNote';
        n.style.cssText = 'margin-bottom:10px;padding:8px 12px;border-radius:10px;font-size:13px;' + (CUR.draftId ? 'background:#fff7e6;border:1px solid #f3d9a4' : 'background:#eef5f2;border:1px solid #d6e4de');
        if (CUR.draftId) n.innerHTML = '📝 هذه <b>مسودة</b> — أكملها ثم اضغط «إرسال» للاعتماد، أو «حفظ كمسودة» لحفظ التعديلات.';
        else if (mine.length) n.innerHTML = '📝 لديك ' + mine.length + ' مسودة محفوظة من هذه الاستمارة (آخرها ' + esc(fmtD(mine[0].updatedAt)) + ') — <a href="#" data-nd-open="' + mine[0].id + '" style="font-weight:700;color:#194239">فتح المسودة</a>';
        else n.style.display = 'none';
        form.insertBefore(n, form.firstChild);
      }
    }
    // قائمة «مسوداتي»
    // تبويب «المسودات المحفوظة» بجانب «استماراتي وطلباتي» و«بانتظار اعتمادي»
    function rowsHtml() {
      return LIST.length ? LIST.map(function (x) { var def = formDef(x.formId); return '<div style="display:flex;align-items:center;gap:10px;padding:12px 18px;border-bottom:1px solid #f0f4f2"><div style="flex:1"><div style="font-weight:700">' + esc(x.title || (def && def.title) || 'استمارة') + '</div><div style="font-size:12px;color:#5b6b66">' + esc(x.code || '') + ' · آخر حفظ ' + esc(fmtD(x.updatedAt)) + (def ? '' : ' · <span style="color:#b42318">الاستمارة غير متاحة</span>') + '</div></div>' + (def ? '<button type="button" class="btn btn-sm btn-accent" data-open="' + x.id + '">فتح وإكمال</button>' : '') + '<button type="button" class="btn btn-sm btn-ghost" data-del="' + x.id + '" style="color:#b42318">🗑 حذف</button></div>'; }).join('')
        : '<div style="padding:30px 18px;text-align:center;color:#5b6b66">لا توجد مسودات محفوظة.<br><small>عند تعبئة أي استمارة اضغط «💾 حفظ كمسودة» لحفظها هنا وإكمالها لاحقاً قبل إرسالها للاعتماد.</small></div>';
    }
    function rowsClick(ev, after) {
      var o = ev.target.closest('[data-open]'), d = ev.target.closest('[data-del]');
      if (o) { var x = LIST.filter(function (y) { return y.id === o.getAttribute('data-open'); })[0]; if (after) after(); if (x) openForm(x.formId, x.data, x.id); return true; }
      if (d) { if (confirm('حذف المسودة نهائياً؟')) api('POST', '/' + encodeURIComponent(d.getAttribute('data-del')) + '/delete').then(load).then(function () { drawPanel(); }); return true; }
      return false;
    }
    var TABON = false;
    function drawPanel() {
      var pn = document.getElementById('neDraftPanel'); if (!pn) return;
      pn.innerHTML = '<div class="card" style="padding:0;overflow:hidden"><div style="padding:14px 18px;border-bottom:1px solid #e3ebe7;display:flex;align-items:center;gap:8px"><b style="font-size:16px;color:#194239;flex:1">📝 المسودات المحفوظة</b><span style="font-size:13px;color:#5b6b66">' + LIST.length + ' مسودة</span></div>' + rowsHtml() + '</div>';
    }
    function showTab(on) {
      var nav = document.querySelector('nav.ne-tabs'), body = nav && nav.parentNode.querySelector('.hx-body'), tab = document.getElementById('neDraftTab');
      TABON = !!on;
      if (!nav || !tab) return;
      var pn = document.getElementById('neDraftPanel');
      if (on) {
        [].forEach.call(nav.querySelectorAll('a'), function (a) { if (a !== tab) { if (a.classList.contains('on')) a.dataset.neWasOn = '1'; a.classList.remove('on'); } });
        tab.classList.add('on');
        if (body) body.style.display = 'none';
        if (!pn) { pn = document.createElement('div'); pn.id = 'neDraftPanel'; pn.className = 'hx-body'; pn.addEventListener('click', function (ev) { rowsClick(ev); }); (body ? body.parentNode : nav.parentNode).insertBefore(pn, body ? body.nextSibling : null); }
        drawPanel();
      } else {
        tab.classList.remove('on'); if (pn) pn.remove(); if (body) body.style.display = '';
        [].forEach.call(nav.querySelectorAll('a[data-ne-was-on]'), function (a) { a.classList.add('on'); delete a.dataset.neWasOn; });
      }
    }
    function ensureTab() {
      var nav = document.querySelector('nav.ne-tabs'); if (!nav || !nav.querySelector('[data-tab="myreq"]')) return false;
      var tab = document.getElementById('neDraftTab');
      if (!tab) {
        tab = document.createElement('a'); tab.id = 'neDraftTab'; tab.href = 'javascript:void 0'; tab.style.cursor = 'pointer';
        var ref = nav.querySelector('[data-tab="myappr"]') || nav.querySelector('[data-tab="myreq"]');
        ref.insertAdjacentElement('afterend', tab);
        tab.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); showTab(true); });
        nav.addEventListener('click', function (ev) { var a = ev.target.closest('a'); if (a && a !== tab && TABON) showTab(false); }, true);
      }
      var t = '📝 المسودات المحفوظة' + (LIST.length ? ' (' + LIST.length + ')' : '');
      if (tab.textContent !== t) tab.textContent = t;
      if (TABON && !document.getElementById('neDraftPanel')) showTab(true);
      else if (TABON && LIST.length + ' مسودة' !== ((document.querySelector('#neDraftPanel .card span') || {}).textContent || '')) drawPanel();
      return true;
    }
    function drawFab() {
      var hasTab = false; try { hasTab = ensureTab(); } catch (e) {}
      var onForms = !hasTab && (/sec=forms/.test(location.search) || !!document.querySelector('[data-act="fxOpen"]'));
      var f = document.getElementById('neDraftFab');
      if (!LIST.length || !onForms) { if (f) f.remove(); return; }
      if (!f) { f = document.createElement('button'); f.type = 'button'; f.id = 'neDraftFab'; f.style.cssText = 'position:fixed;bottom:18px;left:18px;z-index:900;background:#194239;color:#fff;border:0;border-radius:99px;padding:10px 16px;font-weight:700;box-shadow:0 6px 18px rgba(0,0,0,.18);cursor:pointer;font-family:inherit'; f.onclick = openList; document.body.appendChild(f); }
      f.textContent = '📝 مسوداتي (' + LIST.length + ')';
    }
    function openList() {
      var bg = document.createElement('div'); bg.id = 'neDraftList';
      bg.style.cssText = 'position:fixed;inset:0;z-index:1000;background:rgba(10,30,25,.35);display:flex;align-items:center;justify-content:center;padding:16px';
      function draw() {
        bg.innerHTML = '<div style="background:#fff;border-radius:16px;max-width:620px;width:100%;max-height:80vh;overflow:auto;box-shadow:0 18px 50px rgba(0,0,0,.25)"><div style="display:flex;align-items:center;padding:14px 18px;border-bottom:1px solid #e3ebe7"><b style="flex:1;font-size:17px;color:#194239">📝 مسوداتي</b><button type="button" data-x style="border:0;background:none;font-size:20px;cursor:pointer">✕</button></div>' +
          (LIST.length ? LIST.map(function (x) { var def = formDef(x.formId); return '<div style="display:flex;align-items:center;gap:10px;padding:12px 18px;border-bottom:1px solid #f0f4f2"><div style="flex:1"><div style="font-weight:700">' + esc(x.title || (def && def.title) || 'استمارة') + '</div><div style="font-size:12px;color:#5b6b66">' + esc(x.code || '') + ' · آخر حفظ ' + esc(fmtD(x.updatedAt)) + (def ? '' : ' · <span style="color:#b42318">الاستمارة غير متاحة</span>') + '</div></div>' + (def ? '<button type="button" class="btn btn-sm btn-accent" data-open="' + x.id + '">فتح وإكمال</button>' : '') + '<button type="button" class="btn btn-sm btn-ghost" data-del="' + x.id + '" style="color:#b42318">🗑 حذف</button></div>'; }).join('') : '<p style="padding:18px;color:#5b6b66">لا توجد مسودات.</p>') + '</div>';
      }
      draw(); document.body.appendChild(bg);
      bg.addEventListener('click', function (ev) {
        if (ev.target === bg || ev.target.closest('[data-x]')) { bg.remove(); return; }
        var o = ev.target.closest('[data-open]'), d = ev.target.closest('[data-del]');
        if (o) { var x = LIST.filter(function (y) { return y.id === o.getAttribute('data-open'); })[0]; bg.remove(); if (x) openForm(x.formId, x.data, x.id); }
        if (d && confirm('حذف المسودة نهائياً؟')) api('POST', '/' + encodeURIComponent(d.getAttribute('data-del')) + '/delete').then(load).then(draw);
      });
    }
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest && ev.target.closest('[data-nd-open]'); if (!a) return; ev.preventDefault();
      var x = LIST.filter(function (y) { return y.id === a.getAttribute('data-nd-open'); })[0]; if (!x) return;
      try { window.__actions.closeModal(); } catch (e) {}
      setTimeout(function () { openForm(x.formId, x.data, x.id); }, 50);
    });
    var pend = 0;
    new MutationObserver(function () { if (pend) return; pend = 1; requestAnimationFrame(function () { pend = 0; try { enhanceModal(); } catch (e) {} try { drawFab(); } catch (e) {} }); }).observe(document.documentElement, { childList: true, subtree: true });
    load(); setInterval(load, 60000);
  }
  var SRC = '(' + hrDrafts.toString() + ')();';
  setInterval(function () {
    [].forEach.call(document.querySelectorAll('iframe'), function (f) {
      try { var w = f.contentWindow, d = f.contentDocument; if (!w || !d || !d.body || w.__neDrafts || !/\/hr\//.test(w.location.pathname)) return;
        var s = d.createElement('script'); s.textContent = SRC; d.body.appendChild(s); } catch (e) {}
    });
  }, 1000);
})();

/* ===== الحضور والانصراف: «ملخص التأخير والغياب» — لكل موظف عدد مرات التأخير والغياب وساعات العمل في الشهر (2026-12-10) ===== */
(function () {
  if (window.__neAttSum) return; window.__neAttSum = 1;
  var AR_M = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api(p) {
    var t = window.__NE && window.__NE.getToken && window.__NE.getToken();
    return fetch(p, { headers: t ? { Authorization: 'Bearer ' + t } : {} }).then(function (r) { if (!r.ok) throw new Error('تعذّر جلب البيانات (' + r.status + ')'); return r.json(); });
  }
  function mins(s) { var m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function hm(n) { n = Math.round(n || 0); if (!n) return '0:00'; return Math.floor(n / 60) + ':' + ('0' + (n % 60)).slice(-2); }
  function pad(n) { return ('0' + n).slice(-2); }
  function dmy(d) { return d.slice(8, 10) + '/' + d.slice(5, 7); }
  var ST = { month: null, unit: '', q: '', unrec: false, data: null, open: {} };

  function css() {
    if (document.getElementById('ne-as-css')) return;
    var s = document.createElement('style'); s.id = 'ne-as-css';
    s.textContent = '#ne-as{position:fixed;inset:0;z-index:2147483000;background:rgba(15,30,25,.45);display:flex;align-items:stretch;justify-content:center;padding:18px;direction:rtl}' +
      '#ne-as .bx{background:#fff;border-radius:16px;width:100%;max-width:1180px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.25)}' +
      '#ne-as .hd{display:flex;align-items:center;gap:10px;padding:14px 18px;background:#0f3d2e;color:#fff}#ne-as .hd b{font-size:17px;flex:1}' +
      '#ne-as .hd button{background:rgba(255,255,255,.15);color:#fff;border:0;border-radius:9px;padding:7px 12px;font:inherit;cursor:pointer}' +
      '#ne-as .tb{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px 18px;border-bottom:1px solid #e5ebe8;background:#f7faf8}' +
      '#ne-as .tb input,#ne-as .tb select{height:36px;border:1px solid #cfd9d4;border-radius:9px;padding:0 10px;font:inherit;font-size:14px;background:#fff}' +
      '#ne-as .tb .b{height:36px;border:1px solid #0f3d2e;border-radius:9px;padding:0 12px;font:inherit;font-weight:700;cursor:pointer;background:#fff;color:#0f3d2e}#ne-as .tb .b.p{background:#0f3d2e;color:#fff}' +
      '#ne-as .kp{display:flex;gap:10px;flex-wrap:wrap;padding:12px 18px 0}#ne-as .kp div{flex:1;min-width:120px;border:1px solid #e5ebe8;border-radius:12px;padding:8px 12px;text-align:center}#ne-as .kp b{display:block;font-size:20px}#ne-as .kp span{font-size:12.5px;color:#5b6b64}' +
      '#ne-as .sc{overflow:auto;flex:1;padding:12px 18px 18px}#ne-as table{width:100%;border-collapse:collapse;font-size:14px}' +
      '#ne-as th{position:sticky;top:0;background:#eef4f1;color:#0f3d2e;font-weight:800;padding:9px 8px;border-bottom:2px solid #cfe0d8;text-align:center;white-space:nowrap}' +
      '#ne-as td{padding:8px;border-bottom:1px solid #edf1ef;text-align:center;font-weight:600}#ne-as td.n{text-align:right}#ne-as tr.r{cursor:pointer}#ne-as tr.r:hover td{background:#f6faf8}' +
      '#ne-as .w{color:#b26b00}#ne-as .x{color:#c0392b}#ne-as .g{color:#1e7a4f}#ne-as .mu{color:#7a8a83;font-weight:500;font-size:12.5px}#ne-as tr.dt td{background:#fbfcfb;text-align:right;font-weight:500;font-size:13px;line-height:1.9}' +
      '@media(max-width:700px){#ne-as{padding:0}#ne-as .bx{border-radius:0}#ne-as .hide-sm{display:none}}';
    s.textContent += s.textContent.replace(/#ne-as/g, '#ne-fa') + '#ne-fa .sfb{border:0;background:none;padding:0;cursor:zoom-in;display:block;margin:auto}#ne-fa .sfb img{width:46px;height:46px;object-fit:cover;border-radius:10px;display:block;background:#dfe7e3}#ne-fa .big{position:absolute;inset:0;z-index:2;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center;padding:20px;border:0;cursor:zoom-out}#ne-fa .big img{max-width:100%;max-height:100%;border-radius:12px}';
    document.head.appendChild(s);
  }

  function load(month) {
    var y = +month.slice(0, 4), m = +month.slice(5, 7), last = new Date(y, m, 0).getDate();
    var from = month + '-01', to = month + '-' + pad(last);
    return Promise.all([api('/api/attendance/meta?all=true'), api('/api/attendance/records?from=' + from + '&to=' + to), api('/api/org/tree').catch(function () { return []; })]).then(function (r) {
      var units = (Array.isArray(r[2]) ? r[2] : (r[2] && (r[2].units || r[2].items || r[2].data)) || []); var un = {}; units.forEach(function (u) { un[u.id] = u.nameAr; });
      return { meta: r[0], recs: Array.isArray(r[1]) ? r[1] : (r[1] && (r[1].items || r[1].records)) || [], units: un, from: from, to: to, last: last };
    });
  }

  function compute(D) {
    var meta = D.meta || {}, types = meta.types || [], pol = meta.policy || {}, grace = +pol.graceMin || 0, wk = pol.weekend || [5];
    var byId = {}; types.forEach(function (t) { byId[t.id] = t; });
    function T(id) { return byId[id] || byId.full || types[0] || { kind: 'present', timed: true, start: '08:00', end: '14:00' }; }
    function dur(t) { var a = mins(t.start), b = mins(t.end); return a != null && b != null ? ((b - a + 1440) % 1440) - (t.breakMin || 0) : 0; }
    var today = new Date(), tIso = today.getFullYear() + '-' + pad(today.getMonth() + 1) + '-' + pad(today.getDate());
    var R = {}; D.recs.forEach(function (x) { (R[x.employeeId] = R[x.employeeId] || {})[x.date] = x; });
    var emps = (meta.employees || []).filter(function (e) { return e.status === 'active' || R[e.id]; });
    return emps.map(function (e) {
      var o = { id: e.id, name: e.name, unit: D.units[e.orgUnitId] || '', unitId: e.orgUnitId || '', present: 0, late: 0, lateMin: 0, absent: 0, leave: 0, unrec: 0, worked: 0, expected: 0, lateDays: [], absDays: [], unrecDays: [] };
      var defT = T(e.defaultTypeId && byId[e.defaultTypeId] && byId[e.defaultTypeId].enabled ? e.defaultTypeId : (pol.fillDefault || 'full'));
      for (var d = 1; d <= D.last; d++) {
        var ds = D.from.slice(0, 8) + pad(d); if (ds > tIso) break; if (e.hireDate && ds < String(e.hireDate).slice(0, 10)) continue;
        var wd = new Date(ds + 'T00:00:00').getDay(), wkend = wk.indexOf(wd) >= 0, rec = (R[e.id] || {})[ds];
        if (!rec) { if (!wkend && ds < tIso) { o.unrec++; o.unrecDays.push(ds); o.expected += dur(defT); } continue; }
        var t = T(rec.type), k = t.kind || 'present';
        if (k === 'absent') { o.absent++; o.absDays.push(ds); if (!wkend) o.expected += dur(defT); continue; }
        if (k === 'leave') { o.leave++; continue; }
        o.present++;
        if (t.timed) {
          o.expected += dur(t);
          var s = mins(t.start), i = mins(rec.timeIn), u = mins(rec.timeOut);
          if (i != null && s != null && i - s > grace) { o.late++; o.lateMin += i - s; o.lateDays.push([ds, i - s]); }
          if (i != null && u != null) { var w = u - i; if (w < 0) w += 1440; w -= (t.breakMin || 0); o.worked += Math.max(0, w); }
        }
      }
      return o;
    }).sort(function (a, b) { return String(a.name).localeCompare(b.name, 'ar'); });
  }

  function rowsNow() {
    var L = ST.rows || [], q = ST.q.trim();
    return L.filter(function (o) { return (!ST.unit || o.unitId === ST.unit) && (!q || String(o.name).indexOf(q) >= 0); });
  }
  function absOf(o) { return o.absent + (ST.unrec ? o.unrec : 0); }
  function tableHtml(L, forPrint) {
    return '<table class="ft"><thead><tr><th>ت</th><th>الموظف</th>' + (forPrint ? '<th>القسم</th>' : '<th class="hide-sm">القسم</th>') + '<th>أيام الحضور</th><th>مرات التأخير</th><th>مجموع التأخير (س:د)</th><th>مرات الغياب</th><th>أيام غير مسجّلة</th><th>الإجازات</th><th>ساعات العمل الفعلية</th><th>الساعات المقررة</th></tr></thead><tbody>' +
      L.map(function (o, i) {
        var row = '<tr class="r" data-as="' + esc(o.id) + '"><td>' + (i + 1) + '</td><td class="n">' + esc(o.name) + '</td><td class="' + (forPrint ? '' : 'hide-sm ') + 'mu">' + esc(o.unit) + '</td><td class="g">' + o.present + '</td><td class="' + (o.late ? 'w' : '') + '">' + o.late + '</td><td class="' + (o.lateMin ? 'w' : '') + '">' + hm(o.lateMin) + '</td><td class="' + (absOf(o) ? 'x' : '') + '">' + absOf(o) + '</td><td class="mu">' + o.unrec + '</td><td>' + o.leave + '</td><td><b>' + hm(o.worked) + '</b></td><td class="mu">' + hm(o.expected) + '</td></tr>';
        if (!forPrint && ST.open[o.id]) {
          var dd = function (a) { return a.map(function (x) { var d = Array.isArray(x) ? x[0] : x; return DAYS[new Date(d + 'T00:00:00').getDay()] + ' ' + dmy(d) + (Array.isArray(x) ? ' (' + x[1] + ' د)' : ''); }).join('، ') || '—'; };
          row += '<tr class="dt"><td></td><td colspan="10"><b class="w">أيام التأخير:</b> ' + dd(o.lateDays) + '<br><b class="x">أيام الغياب:</b> ' + dd(o.absDays) + '<br><b class="mu">أيام غير مسجّلة:</b> ' + dd(o.unrecDays) + '</td></tr>';
        }
        return row;
      }).join('') + '</tbody></table>';
  }
  function monthLabel() { return AR_M[+ST.month.slice(5, 7) - 1] + ' ' + ST.month.slice(0, 4); }

  function draw() {
    var box = document.getElementById('ne-as'); if (!box) return;
    var sc = box.querySelector('.sc'), kp = box.querySelector('.kp');
    if (!ST.rows) { sc.innerHTML = '<div style="padding:40px;text-align:center;color:#5b6b64">' + (ST.err ? esc(ST.err) : 'جارٍ التحميل…') + '</div>'; kp.innerHTML = ''; return; }
    var L = rowsNow(), sum = function (f) { return L.reduce(function (a, o) { return a + f(o); }, 0); };
    kp.innerHTML = [['الموظفون', L.length, ''], ['مرات التأخير', sum(function (o) { return o.late; }), 'w'], ['مجموع التأخير', hm(sum(function (o) { return o.lateMin; })), 'w'], ['مرات الغياب', sum(absOf), 'x'], ['ساعات العمل', hm(sum(function (o) { return o.worked; })), 'g']]
      .map(function (k) { return '<div><b class="' + k[2] + '">' + k[1] + '</b><span>' + k[0] + '</span></div>'; }).join('');
    sc.innerHTML = L.length ? tableHtml(L) + '<div class="mu" style="margin-top:10px">التأخير يُحتسب عند الدخول بعد بداية الدوام بأكثر من ' + ((ST.data && ST.data.meta && ST.data.meta.policy && ST.data.meta.policy.graceMin) || 0) + ' دقيقة (فترة السماح في سياسة الحضور). ساعات العمل = من الدخول إلى الخروج ناقص الاستراحة. اضغط على اسم الموظف لعرض الأيام.</div>' : '<div style="padding:40px;text-align:center;color:#5b6b64">لا يوجد موظفون لهذه التصفية</div>';
    [].forEach.call(sc.querySelectorAll('[data-as]'), function (tr) { tr.onclick = function () { var id = tr.getAttribute('data-as'); ST.open[id] = !ST.open[id]; draw(); }; });
  }
  function refresh() {
    ST.rows = null; ST.err = null; ST.open = {}; draw();
    load(ST.month).then(function (D) {
      ST.data = D; ST.rows = compute(D);
      var sel = document.querySelector('#ne-as [data-k="unit"]'), seen = {};
      if (sel) sel.innerHTML = '<option value="">كل الأقسام</option>' + ST.rows.filter(function (o) { if (!o.unitId || seen[o.unitId]) return false; seen[o.unitId] = 1; return true; }).map(function (o) { return '<option value="' + esc(o.unitId) + '"' + (o.unitId === ST.unit ? ' selected' : '') + '>' + esc(o.unit) + '</option>'; }).join('');
      draw();
    }).catch(function (e) { ST.err = e.message; draw(); });
  }
  function printIt() {
    var L = rowsNow(); if (!L.length) return;
    var me = (window.__NE && window.__NE.me) || {}, title = 'ملخص التأخير والغياب وساعات العمل — ' + monthLabel();
    var unitName = ST.unit ? (L[0] && L[0].unit) : 'كل الأقسام';
    var body = '<p style="text-align:center;margin:0 0 8px;font-weight:700">' + esc(unitName) + (ST.unrec ? ' · الأيام غير المسجّلة محسوبة غياباً' : '') + '</p>' + tableHtml(L, true);
    var cssP = 'table.ft{width:100%;border-collapse:collapse;font-size:11.5px}table.ft th,table.ft td{border:1px solid #9fb5ab;padding:4px 5px;text-align:center}table.ft th{background:#e8f0ec}table.ft td.n{text-align:right}.w{color:#b26b00}.x{color:#c0392b}';
    var html = window.NEPrint && window.NEPrint.report ? window.NEPrint.report({ title: title, eyebrow: 'الحضور والانصراف', by: me.fullName || me.name || me.username || '', body: body, css: cssP, landscape: true })
      : '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>body{font-family:system-ui,sans-serif;padding:20px}' + cssP + '</style></head><body>' + body + '</body></html>';
    if (window.nePrintPreview) window.nePrintPreview(html, title); else { var w = window.open('', '_blank'); w.document.write(html); w.document.close(); }
  }
  function csv() {
    var L = rowsNow(), H = ['الموظف', 'القسم', 'أيام الحضور', 'مرات التأخير', 'مجموع التأخير (دقيقة)', 'مرات الغياب', 'أيام غير مسجّلة', 'الإجازات', 'ساعات العمل الفعلية', 'الساعات المقررة'];
    var q = function (v) { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v) && !/^[-+]?\d+(\.\d+)?$/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var txt = '﻿' + [H].concat(L.map(function (o) { return [o.name, o.unit, o.present, o.late, o.lateMin, absOf(o), o.unrec, o.leave, (o.worked / 60).toFixed(2), (o.expected / 60).toFixed(2)]; })).map(function (r) { return r.map(q).join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = 'ملخص-التأخير-والغياب-' + ST.month + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 1000);
  }
  function open() {
    css(); if (document.getElementById('ne-as')) return;
    if (!ST.month) { var d = new Date(); ST.month = d.getFullYear() + '-' + pad(d.getMonth() + 1); }
    var b = document.createElement('div'); b.id = 'ne-as';
    b.innerHTML = '<div class="bx"><div class="hd"><b>ملخص التأخير والغياب وساعات العمل الشهرية</b><button type="button" data-k="x">✕ إغلاق</button></div>' +
      '<div class="tb"><label>الشهر <input type="month" data-k="month" value="' + ST.month + '"></label><select data-k="unit"><option value="">كل الأقسام</option></select>' +
      '<input data-k="q" placeholder="بحث باسم الموظف" value="' + esc(ST.q) + '" style="min-width:170px"><label style="display:flex;gap:6px;align-items:center;font-size:14px"><input type="checkbox" data-k="unrec"' + (ST.unrec ? ' checked' : '') + ' style="height:auto"> احتساب الأيام غير المسجّلة غياباً</label>' +
      '<span style="flex:1"></span><button type="button" class="b p" data-k="print">🖨 طباعة</button><button type="button" class="b" data-k="csv">Excel (CSV)</button></div>' +
      '<div class="kp"></div><div class="sc"></div></div>';
    document.body.appendChild(b);
    var g = function (k) { return b.querySelector('[data-k="' + k + '"]'); };
    g('x').onclick = function () { b.remove(); };
    b.onclick = function (ev) { if (ev.target === b) b.remove(); };
    g('month').onchange = function () { if (this.value) { ST.month = this.value; refresh(); } };
    g('unit').onchange = function () { ST.unit = this.value; draw(); };
    g('q').oninput = function () { ST.q = this.value; draw(); };
    g('unrec').onchange = function () { ST.unrec = this.checked; draw(); };
    g('print').onclick = printIt; g('csv').onclick = csv;
    refresh();
  }
  window.neAttSummary = open;

  /* «الموظفون الميدانيون»: تاريخ ووقت كل مسح لرمز الحضور مع السيلفي (2026-12-26) — المصدر: البوابة /api/mobile/office/field-attendance */
  var FA = { from: '', to: '', q: '', label: '', rows: null, err: null };
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dmyY(d) { return d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4); }
  function faOk() { var f = window.__NE && window.__NE.field; return !!(f && f.org && f.org.fieldAtt); }
  function faRows() { var q = FA.q.trim(); return (FA.rows || []).filter(function (x) { return (!FA.label || x.label === FA.label) && (!q || (x.name + ' ' + x.unit + ' ' + x.schedule).indexOf(q) >= 0); }); }
  function faImg(id) { return '/api/mobile/office/field-attendance/' + encodeURIComponent(id) + '/selfie?t=' + encodeURIComponent((window.__NE.field && window.__NE.field.token) || ''); }
  function faTable(L, pr) {
    return '<table class="ft"><thead><tr><th>ت</th>' + (pr ? '' : '<th>السيلفي</th>') + '<th>الموظف</th><th' + (pr ? '' : ' class="hide-sm"') + '>القسم</th><th>التاريخ</th><th>وقت المسح</th><th>النوع</th><th' + (pr ? '' : ' class="hide-sm"') + '>الجدول / الموقع</th><th' + (pr ? '' : ' class="hide-sm"') + '>ملاحظات</th></tr></thead><tbody>' + L.map(function (x, i) {
      var h = pr ? '' : ' hide-sm', map = !pr && x.lat != null ? '<a target="_blank" rel="noopener" href="https://maps.google.com/?q=' + (+x.lat) + ',' + (+x.lng) + '">الموقع على الخريطة</a>' : '';
      return '<tr><td>' + (i + 1) + '</td>' + (pr ? '' : '<td>' + (x.selfie ? '<button type="button" class="sfb" data-sf="' + esc(x.id) + '" aria-label="عرض سيلفي ' + esc(x.name) + '"><img loading="lazy" alt="" src="' + faImg(x.id) + '"></button>' : '—') + '</td>') + '<td class="n">' + esc(x.name) + '</td><td class="mu' + h + '">' + esc(x.unit) + '</td><td>' + DAYS[new Date(x.date + 'T00:00:00').getDay()] + ' ' + dmyY(x.date) + '</td><td><b>' + esc(x.time) + '</b></td><td>' + esc(x.label) + '</td><td class="mu' + h + '">' + esc(x.schedule) + '</td><td class="mu' + h + '">' + map + (map && x.notes.length ? ' · ' : '') + (x.notes.length ? '<span class="w">' + esc(x.notes.join('، ')) + '</span>' : '') + '</td></tr>';
    }).join('') + '</tbody></table>';
  }
  function faDraw() {
    var b = document.getElementById('ne-fa'); if (!b) return; var sc = b.querySelector('.sc'), msg = function (t) { sc.innerHTML = '<div style="padding:40px;text-align:center;color:#5b6b64">' + esc(t) + '</div>'; };
    if (!FA.rows) { b.querySelector('.kp').innerHTML = ''; return msg(FA.err || 'جارٍ التحميل…'); }
    var L = faRows(), ppl = {}; L.forEach(function (x) { ppl[x.name] = 1; });
    b.querySelector('.kp').innerHTML = [['عمليات المسح', L.length], ['الموظفون', Object.keys(ppl).length]].map(function (k) { return '<div><b>' + k[1] + '</b><span>' + k[0] + '</span></div>'; }).join('');
    if (L.length) sc.innerHTML = faTable(L); else msg(FA.rows.length ? 'لا نتائج لهذه التصفية' : 'لا توجد عمليات مسح في هذه الفترة');
  }
  function faLoad() {
    FA.rows = null; FA.err = null; faDraw(); var key = FA.from + FA.to;
    fetch('/api/mobile/office/field-attendance?from=' + FA.from + '&to=' + FA.to, { headers: { Authorization: 'Bearer ' + ((window.__NE.field && window.__NE.field.token) || '') } })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.message || 'تعذّر جلب السجل'); return j; }); })
      .then(function (j) {
        if (key !== FA.from + FA.to) return; FA.rows = j.items || [];
        var s = document.querySelector('#ne-fa [data-k="label"]'), seen = {}; FA.rows.forEach(function (x) { if (x.label) seen[x.label] = 1; }); if (FA.label) seen[FA.label] = 1;
        if (s) s.innerHTML = '<option value="">كل الأنواع</option>' + Object.keys(seen).map(function (k) { return '<option' + (k === FA.label ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('');
        faDraw();
      }).catch(function (e) { if (key !== FA.from + FA.to) return; FA.err = e.message; faDraw(); });
  }
  function faPrint() {
    var L = faRows(); if (!L.length) return;
    var me = (window.__NE && window.__NE.me) || {}, title = 'حضور الموظفين الميدانيين';
    var body = '<p style="text-align:center;margin:0 0 8px;font-weight:700">من ' + dmyY(FA.from) + ' إلى ' + dmyY(FA.to) + '</p>' + faTable(L, true);
    var cssP = 'table.ft{width:100%;border-collapse:collapse;font-size:11.5px}table.ft th,table.ft td{border:1px solid #9fb5ab;padding:4px 5px;text-align:center}table.ft th{background:#e8f0ec}table.ft td.n{text-align:right}';
    var html = window.NEPrint && window.NEPrint.report ? window.NEPrint.report({ title: title, eyebrow: 'الحضور والانصراف', by: me.fullName || me.name || me.username || '', body: body, css: cssP, landscape: true })
      : '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + title + '</title><style>body{font-family:system-ui,sans-serif;padding:20px}' + cssP + '</style></head><body>' + body + '</body></html>';
    if (window.nePrintPreview) window.nePrintPreview(html, title); else { var w = window.open('', '_blank'); w.document.write(html); w.document.close(); }
  }
  function faCsv() {
    var L = faRows(); if (!L.length) return;
    var q = function (v) { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var txt = '\ufeff' + [['الموظف', 'القسم', 'التاريخ', 'وقت المسح', 'النوع', 'الجدول / الموقع', 'المسؤول', 'ملاحظات']].concat(L.map(function (x) { return [x.name, x.unit, x.date, x.time, x.label, x.schedule, x.responsible, x.notes.join('، ')]; })).map(function (r) { return r.map(q).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = 'حضور-الموظفين-الميدانيين-' + FA.from + '-' + FA.to + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function faOpen() {
    css(); if (document.getElementById('ne-fa')) return;
    var d = new Date(); FA.from = iso(new Date(d.getFullYear(), d.getMonth(), 1)); FA.to = iso(d); FA.q = ''; FA.label = '';
    var b = document.createElement('div'); b.id = 'ne-fa';
    b.innerHTML = '<div class="bx" role="dialog" aria-label="الموظفون الميدانيون"><div class="hd"><b>الموظفون الميدانيون</b><button type="button" data-k="x">✕ إغلاق</button></div>' +
      '<div class="tb"><label>من <input type="date" data-k="from" value="' + FA.from + '"></label><label>إلى <input type="date" data-k="to" value="' + FA.to + '"></label><select data-k="label" aria-label="النوع"><option value="">كل الأنواع</option></select>' +
      '<input data-k="q" aria-label="بحث" placeholder="بحث باسم الموظف أو القسم" style="min-width:190px"><span style="flex:1"></span><button type="button" class="b p" data-k="print">طباعة</button><button type="button" class="b" data-k="csv">Excel (CSV)</button></div>' +
      '<div class="kp"></div><div class="sc"></div></div>';
    document.body.appendChild(b);
    var g = function (k) { return b.querySelector('[data-k="' + k + '"]'); };
    g('x').onclick = function () { b.remove(); }; b.onclick = function (ev) { if (ev.target === b) b.remove(); };
    ['from', 'to'].forEach(function (k) { g(k).onchange = function () { if (!this.value) return; FA[k] = this.value; faLoad(); }; });
    g('label').onchange = function () { FA.label = this.value; faDraw(); }; g('q').oninput = function () { FA.q = this.value; faDraw(); };
    g('print').onclick = faPrint; g('csv').onclick = faCsv;
    b.querySelector('.sc').onclick = function (ev) {
      var t = ev.target.closest('[data-sf]'); if (!t) return;
      var v = document.createElement('button'); v.type = 'button'; v.className = 'big'; v.setAttribute('aria-label', 'إغلاق الصورة'); v.innerHTML = '<img alt="" src="' + faImg(t.getAttribute('data-sf')) + '">';
      v.onclick = function (e2) { e2.stopPropagation(); v.remove(); t.focus(); }; b.appendChild(v); v.focus();
    };
    faLoad();
  }
  window.neFieldAttendance = faOpen;
  function faBtn(ref) {
    if (document.getElementById('ne-fa-tab') || !faOk()) return;
    var b = ref.cloneNode(true); b.id = 'ne-fa-tab'; b.type = 'button'; b.textContent = 'الموظفون الميدانيون';
    b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); faOpen(); };
    ref.parentNode.insertBefore(b, ref.nextSibling);
  }
  function tabBtn() {
    if (!/^#\/attendance(\?|$|\/)/.test(location.hash || '')) return;
    var had = document.getElementById('ne-as-tab'); if (had) return faBtn(had);
    var ref = [].slice.call(document.querySelectorAll('#root main button, #root main a')).filter(function (x) { return (x.textContent || '').trim() === 'الاستيراد والتصدير'; })[0];
    if (!ref) return;
    var b = ref.cloneNode(true); b.id = 'ne-as-tab'; b.removeAttribute('href'); b.type = 'button';
    b.className = String(ref.className || ''); b.setAttribute('aria-selected', 'false');
    b.textContent = '⏱ ملخص التأخير والغياب';
    b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); open(); };
    ref.parentNode.insertBefore(b, ref.nextSibling); faBtn(b);
  }
  var pend = 0;
  new MutationObserver(function () { if (pend || !/^#\/attendance/.test(location.hash || '')) return; pend = 1; setTimeout(function () { pend = 0; try { tabBtn(); } catch (e) { } }, 250); }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('hashchange', function () { setTimeout(tabBtn, 400); });
})();

/* ===== الأرشيف الإلكتروني حسب الإدارات والأقسام (2026-12-12) =====
   تبويب «🗂 الأرشيف حسب الإدارات» في صفحة الأرشيف الإلكتروني: شجرة الإدارات ← الأقسام، وفي كل قسم ما اعتُمد منه:
   · الكتب الرسمية المؤرشفة (تُنسب إلى وحدة كاتب الكتاب)
   · الاستمارات والأوامر المعتمدة (تُنسب إلى وحدة مقدّم الطلب / مُصدر الأمر، وإلا إلى وحدة الاستمارة)
   كل موظف يرى إداراته فقط؛ الإدارة العليا ومدير النظام يرون الكل. */
(function () {
  if (window.__neArcDept) return; window.__neArcDept = 1;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function tok() { return window.__NE && window.__NE.getToken && window.__NE.getToken(); }
  function api(p, h) { var t = tok(), H = Object.assign({}, h || {}); if (t) H.Authorization = 'Bearer ' + t; return fetch(p, { headers: H }).then(function (r) { if (!r.ok) throw new Error('تعذّر جلب البيانات (' + r.status + ')'); return r.json(); }); }
  function nn(v) { return String(v || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim(); }
  function d10(v) { v = String(v || ''); return v ? v.slice(8, 10) + '/' + v.slice(5, 7) + '/' + v.slice(0, 4) : ''; }
  var CODE_KEY = { GM: 'top', ADM: 'adm', HR: 'adm', FIN: 'fin', TRN: 'trn', PRJ: 'ops', ENG: 'eng', SAL: 'sales', PUR: 'pur', LEG: 'leg' };
  var PREFIX = { HR: 'HR', AD: 'ADM', ADM: 'ADM', FN: 'FIN', FIN: 'FIN', TR: 'TRN', TRN: 'TRN', PR: 'PRJ', PRJ: 'PRJ', EN: 'ENG', ENG: 'ENG', SA: 'SAL', SAL: 'SAL', PU: 'PUR', PUR: 'PUR', LEG: 'LEG', GM: 'GM' };
  var AS = { data: null, sel: null, q: '', kind: '' };

  function css() {
    if (document.getElementById('ne-ad-css')) return;
    var s = document.createElement('style'); s.id = 'ne-ad-css';
    s.textContent = '#ne-ad{position:fixed;inset:0;z-index:2147483000;background:rgba(15,30,25,.45);display:flex;justify-content:center;padding:18px;direction:rtl}' +
      '#ne-ad .bx{background:#fff;border-radius:16px;width:100%;max-width:1240px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.25)}' +
      '#ne-ad .hd{display:flex;align-items:center;gap:10px;padding:14px 18px;background:#0f3d2e;color:#fff}#ne-ad .hd b{font-size:17px;flex:1}#ne-ad .hd button{background:rgba(255,255,255,.15);color:#fff;border:0;border-radius:9px;padding:7px 12px;font:inherit;cursor:pointer}' +
      '#ne-ad .bd{display:flex;flex:1;min-height:0}#ne-ad .tr{width:300px;flex:none;border-left:1px solid #e5ebe8;overflow:auto;background:#f7faf8;padding:10px}' +
      '#ne-ad .nd{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;cursor:pointer;font-weight:700;font-size:14.5px;color:#163a2e}#ne-ad .nd:hover{background:#e9f2ed}#ne-ad .nd.on{background:#0f3d2e;color:#fff}' +
      '#ne-ad .nd.sub{font-weight:600;font-size:13.5px;margin-right:18px}#ne-ad .nd i{font-style:normal;margin-right:auto;font-size:12px;background:rgba(15,61,46,.1);border-radius:20px;padding:1px 8px}#ne-ad .nd.on i{background:rgba(255,255,255,.2)}' +
      '#ne-ad .mn{flex:1;display:flex;flex-direction:column;min-width:0}#ne-ad .tb{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px 16px;border-bottom:1px solid #e5ebe8}' +
      '#ne-ad .tb input,#ne-ad .tb select{height:36px;border:1px solid #cfd9d4;border-radius:9px;padding:0 10px;font:inherit;font-size:14px}#ne-ad .ls{overflow:auto;flex:1;padding:10px 16px 16px}' +
      '#ne-ad table{width:100%;border-collapse:collapse;font-size:14px}#ne-ad th{position:sticky;top:0;background:#eef4f1;color:#0f3d2e;padding:9px 8px;text-align:right;border-bottom:2px solid #cfe0d8}#ne-ad td{padding:9px 8px;border-bottom:1px solid #edf1ef}' +
      '#ne-ad tr.it{cursor:pointer}#ne-ad tr.it:hover td{background:#f6faf8}#ne-ad .k{display:inline-block;border-radius:20px;padding:1px 9px;font-size:12px;font-weight:700}#ne-ad .k.l{background:#e6effc;color:#1f4e9c}#ne-ad .k.f{background:#e8f5ee;color:#1e7a4f}#ne-ad .k.o{background:#fdf1e3;color:#a35f00}#ne-ad .k.a{background:#f0f0f0;color:#555}' +
      '#ne-ad .mu{color:#6b7c75;font-size:12.5px}#ne-ad .em{padding:40px;text-align:center;color:#6b7c75}@media(max-width:760px){#ne-ad{padding:0}#ne-ad .bx{border-radius:0}#ne-ad .bd{flex-direction:column}#ne-ad .tr{width:auto;max-height:34vh;border-left:0;border-bottom:1px solid #e5ebe8}#ne-ad .hs{display:none}}';
    document.head.appendChild(s);
  }

  /* (2026-12-16) المصدر صار الأرشيف العام في البوابة: كل موظف يرى ما اعتُمد من كل الإدارات ويعاين المرفقات وينزّلها،
     عدا المستثنى (الرواتب والأمور المالية الشخصية، وطلبات الموظفين الشخصية، والشؤون القانونية) فيراه أصحابه فقط. */
  function gtok() { return window.__NE && window.__NE.field && window.__NE.field.token; }
  function gget(p) { return fetch('/api/mobile/office' + p, { headers: { Authorization: 'Bearer ' + gtok() } }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.message || 'تعذّر جلب الأرشيف'); return j; }); }); }
  function fsize(n) { n = +n || 0; return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n > 1024 ? Math.round(n / 1024) + ' KB' : n ? n + ' B' : ''; }
  function furl(it, f, dl) { return '/api/mobile/office/arc/file/' + encodeURIComponent(it.id) + '/' + encodeURIComponent(f.id) + '?t=' + encodeURIComponent(gtok() || '') + (dl ? '&dl=1' : ''); }
  function load() {
    var sync = window.__neArcSync ? window.__neArcSync(true) : Promise.resolve();
    return Promise.resolve(sync).catch(function () { }).then(function () { return gget('/arc/list'); }).then(function (j) {
      var depts = (j.depts || []).map(function (d) { return { key: d[0], name: d[1] }; });
      return { depts: depts, items: j.items || [] };
    });
  }
  function draw() {
    var box = document.getElementById('ne-ad'); if (!box) return;
    var tr = box.querySelector('.tr'), ls = box.querySelector('.ls'), D = AS.data;
    if (!D) { ls.innerHTML = '<div class="em">' + (AS.err ? esc(AS.err) : 'جارٍ تحميل الأرشيف…') + '</div>'; tr.innerHTML = ''; return; }
    var inSel = function (it) { if (!AS.sel || AS.sel === '*') return true; var p = AS.sel.split('|'); return it.deptKey === p[0] && (p.length < 2 || it.unitName === p[1]); };
    var h = '<div class="nd' + (!AS.sel || AS.sel === '*' ? ' on' : '') + '" data-u="*">🗂 كل الإدارات<i>' + D.items.length + '</i></div>';
    D.depts.forEach(function (d) {
      var its = D.items.filter(function (it) { return it.deptKey === d.key; });
      h += '<div class="nd' + (AS.sel === d.key ? ' on' : '') + '" data-u="' + esc(d.key) + '">🗂 ' + esc(d.name) + '<i>' + its.length + '</i></div>';
      var subs = {}; its.forEach(function (it) { if (it.unitName) subs[it.unitName] = (subs[it.unitName] || 0) + 1; });
      Object.keys(subs).sort().forEach(function (u) { var k = d.key + '|' + u; h += '<div class="nd sub' + (AS.sel === k ? ' on' : '') + '" data-u="' + esc(k) + '">📁 ' + esc(u) + '<i>' + subs[u] + '</i></div>'; });
    });
    tr.innerHTML = h;
    [].forEach.call(tr.querySelectorAll('[data-u]'), function (n) { n.onclick = function () { AS.sel = n.getAttribute('data-u'); draw(); }; });
    var q = nn(AS.q);
    var L = D.items.filter(function (it) { return inSel(it) && (!AS.kind || it.kind === AS.kind) && (!q || nn([it.no, it.title, it.who, it.by, it.code, it.unitName, it.deptName].join(' ')).indexOf(q) >= 0); })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    var KN = { l: ['كتاب', 'l'], f: ['استمارة', 'f'], o: ['أمر', 'o'], a: ['وثيقة', 'a'] };
    var selName = !AS.sel || AS.sel === '*' ? 'كل الإدارات' : (function () { var p = AS.sel.split('|'), d = D.depts.filter(function (x) { return x.key === p[0]; })[0]; return (d ? d.name : '') + (p[1] ? ' — ' + p[1] : ''); })();
    box.querySelector('.ttl').textContent = selName;
    ls.innerHTML = L.length ? '<table><thead><tr><th>النوع</th><th>الرقم</th><th>العنوان / الموضوع</th><th class="hs">الإدارة / القسم</th><th>التاريخ</th><th class="hs">مقدّم / الجهة</th><th>الملفات</th></tr></thead><tbody>' + L.map(function (it) {
      var k = KN[it.kind] || KN.a;
      return '<tr class="it" data-id="' + esc(it.id) + '"><td><span class="k ' + k[1] + '">' + k[0] + '</span>' + (it.restricted ? ' <span title="مقيّد: يراه أصحابه فقط">🔒</span>' : '') + '</td><td><bdi>' + esc(it.no) + '</bdi></td><td>' + esc(it.title) + (it.code ? '<div class="mu">' + esc(it.code) + '</div>' : '') + '</td>' +
        '<td class="hs mu">' + esc(it.deptName) + (it.unitName ? ' — ' + esc(it.unitName) : '') + '</td><td>' + d10(it.date) + '</td><td class="hs">' + esc(it.who) + '</td><td>' + (it.files.length ? '📎 ' + it.files.length : '<span class="mu">—</span>') + '</td></tr>';
    }).join('') + '</tbody></table>' : '<div class="em">لا توجد عناصر معتمدة محفوظة هنا' + (q || AS.kind ? ' لهذه التصفية' : '') + '</div>';
    box.querySelector('.ct').textContent = L.length + ' عنصر';
    [].forEach.call(ls.querySelectorAll('[data-id]'), function (r) { r.onclick = function () { var id = r.getAttribute('data-id'); openItem(D.items.filter(function (x) { return x.id === id; })[0]); }; });
  }
  function openItem(it) {
    if (!it) return; var box = document.getElementById('ne-ad'); if (!box) return;
    var old = box.querySelector('.dv'); if (old) old.remove();
    var KN = { l: 'كتاب صادر', f: 'استمارة / طلب', o: 'أمر', a: 'وثيقة' };
    var dv = document.createElement('div'); dv.className = 'dv';
    dv.style.cssText = 'position:absolute;inset:0;background:rgba(15,30,25,.35);display:flex;align-items:center;justify-content:center;padding:16px;z-index:5';
    var row = function (k, v) { return v ? '<div style="display:flex;gap:12px;padding:7px 0;border-bottom:1px solid #eef2f0"><span style="color:#6b7c75;min-width:110px">' + k + '</span><b style="color:#0f3d2e">' + esc(v) + '</b></div>' : ''; };
    var files = it.files.map(function (f) {
      var ic = f.type === 'img' ? '🖼' : f.type === 'vid' ? '🎬' : '📄';
      return '<div style="display:flex;align-items:center;gap:10px;padding:9px 10px;border:1px solid #e3ebe7;border-radius:10px;margin-top:8px"><span style="font-size:20px">' + ic + '</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(f.name) + ' <span class="mu">' + fsize(f.size) + '</span></span>' +
        '<a href="' + furl(it, f) + '" target="_blank" rel="noopener" style="background:#e8f5ee;color:#1e7a4f;border-radius:8px;padding:6px 12px;font-weight:700;text-decoration:none">معاينة</a>' +
        '<a href="' + furl(it, f, 1) + '" download="' + esc(f.name) + '" style="background:#0f3d2e;color:#fff;border-radius:8px;padding:6px 12px;font-weight:700;text-decoration:none">تنزيل</a></div>';
    }).join('');
    dv.innerHTML = '<div style="background:#fff;border-radius:14px;width:100%;max-width:620px;max-height:90%;overflow:auto;padding:18px 20px;box-shadow:0 14px 40px rgba(0,0,0,.25)">' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><b style="flex:1;font-size:17px;color:#0f3d2e">' + esc(KN[it.kind] || '') + (it.no ? ' <bdi>' + esc(it.no) + '</bdi>' : '') + '</b><button type="button" data-k="cx" style="border:0;background:#eef3f1;border-radius:8px;padding:6px 12px;font:inherit;cursor:pointer">✕</button></div>' +
      row('العنوان', it.title) + row('الرمز', it.code) + row('الإدارة', it.deptName) + row('القسم', it.unitName) + row('التاريخ', d10(it.date)) + row(it.kind === 'l' ? 'الجهة' : 'مقدّم الطلب', it.who) + row('اعتمده', it.by) + row('الحالة', it.status === 'cancelled' ? 'ملغى' : '') +
      '<div style="margin-top:12px;font-weight:700;color:#0f3d2e">الملفات</div>' + (files || '<div class="mu" style="padding:10px 0">لا توجد مرفقات لهذا العنصر</div>') + '</div>';
    box.querySelector('.bx').style.position = 'relative';
    box.querySelector('.bx').appendChild(dv);
    dv.querySelector('[data-k="cx"]').onclick = function () { dv.remove(); };
    dv.onclick = function (ev) { if (ev.target === dv) dv.remove(); };
  }
  function open() {
    if (!arcMgr()) return;
    css(); if (document.getElementById('ne-ad')) return;
    var b = document.createElement('div'); b.id = 'ne-ad';
    b.innerHTML = '<div class="bx"><div class="hd"><b>🗂 '+(arcTop() ? 'الأرشيف — كل الإدارات والأقسام' : 'أرشيف الإدارة')+'</b><button type="button" data-k="x">✕ إغلاق</button></div><div class="bd"><div class="tr"></div><div class="mn">' +
      '<div class="tb"><b class="ttl" style="font-size:16px;color:#0f3d2e"></b><span class="ct mu"></span><span style="flex:1"></span><select data-k="kind"><option value="">الكل</option><option value="l">الكتب</option><option value="f">الاستمارات والطلبات</option><option value="o">الأوامر</option></select>' +
      '<input data-k="q" placeholder="بحث بالرقم أو الموضوع أو الاسم" style="min-width:200px"></div><div class="ls"></div></div></div></div>';
    document.body.appendChild(b);
    b.querySelector('[data-k="x"]').onclick = function () { b.remove(); };
    b.onclick = function (ev) { if (ev.target === b) b.remove(); };
    b.querySelector('[data-k="kind"]').onchange = function () { AS.kind = this.value; draw(); };
    b.querySelector('[data-k="q"]').oninput = function () { AS.q = this.value; draw(); };
    AS.data = null; AS.err = null; AS.sel = '*'; draw();
    if (!gtok()) { AS.err = 'لم يكتمل الدخول بعد — انتظر لحظة ثم أعد فتح الأرشيف'; draw(); return; }
    load().then(function (D) { AS.data = D; draw(); if (window.__neArcBackfill) window.__neArcBackfill().then(function (n) { if (n) load().then(function (D2) { AS.data = D2; draw(); }); }); }).catch(function (e) { AS.err = e.message; draw(); });
  }
  function arcOrg() { var N = window.__NE; return (N && N.field && N.field.org) || null; }
  function arcTop() { var o = arcOrg(); return !!(o && o.isTop); }
  function arcMgr() { var o = arcOrg(); return !!(o && (o.isTop || o.isMgr)); }
  window.neArchiveByDept = open;
  function tabBtn() {
    if (!/^#\/archive(\?|$|\/)/.test(location.hash || '') || document.getElementById('ne-ad-btn')) return;
    if (!arcMgr()) return; // (2026-12-20) الأرشيف مغلق إلا للإدارة العليا ومدراء الإدارات
    var main = document.querySelector('#root main'); if (!main) return;
    var h = main.querySelector('h1, h2'); if (!h) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'ne-ad-btn';
    b.style.cssText = 'margin:0 12px;background:#0f3d2e;color:#fff;border:0;border-radius:10px;padding:8px 14px;font:inherit;font-weight:700;cursor:pointer;font-size:14px';
    b.textContent = arcTop() ? '🗂 أرشيف كل الإدارات' : '🗂 أرشيف الإدارة'; b.onclick = open;
    h.parentNode.insertBefore(b, h.nextSibling);
  }
  var pend = 0;
  new MutationObserver(function () { if (pend || !/^#\/archive/.test(location.hash || '')) return; pend = 1; setTimeout(function () { pend = 0; try { tabBtn(); } catch (e) { } }, 300); }).observe(document.documentElement, { childList: true, subtree: true });
})();
