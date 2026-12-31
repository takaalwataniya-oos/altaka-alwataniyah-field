/* ALTAKA-ALWATANIYAH — «المكتب»: الإدارات، دورة المشروع، التقارير الدورية، البروتوكول وخطة العمل.
   يعمل داخل بوابة التطبيق (server.js) ويستعمل جلسة الموظف المأخوذة من دخول منظومة ERP.

   دورة المشروع (ملف التعديلات 2026-11-29):
   المبيعات (إضافة المشروع ونوعه) ← الكشف الموقعي (يحدد الحاجة للتصميم) ← التصميم (اختياري) ← الحسابات (التسعير)
   ← المبيعات (موافقة الزبون: رفض ← الأرشيف «ملغى»، موافقة ← التنفيذ) ← التنفيذ (تقرير) ← الجودة والمتابعة
   (رفض ← إدارة العمليات ← التنفيذ مجدداً، موافقة ← الأرشيف «منفّذ»). ويمكن تعديل مسار المشروع من المخوّلين. */
'use strict';
const fs = require('fs');
const path = require('path');
const { sanitizeRich } = require('./sanitize');

// هل المسار داخل المجلد؟ (يمنع الخروج منه ومن مجلد مجاور يبدأ بالاسم نفسه)
function inside(dir, f) { const d = path.normalize(dir); return f.startsWith(d.endsWith(path.sep) ? d : d + path.sep); }
// إرسال ملف بتدفّق آمن: خطأ القراءة لا يوقف الخادم
function pipeFile(fp, res) {
  const rs = fs.createReadStream(fp);
  rs.on('error', () => res.destroy());
  res.on('close', () => rs.destroy());
  rs.pipe(res);
}

module.exports = function office(ctx) {
  const { route, send, readJson, readBody, parseMultipart, storeFile, mobileAuth, can, isSysAdmin, serveFile, uid, nowIso, MEDIA, DATA } = ctx;
  const db = () => ctx.db();
  const save = () => ctx.save();

  ['projects', 'workReports'].forEach(k => { if (!Array.isArray(db()[k])) db()[k] = []; });
  if (!db().deptDocs || typeof db().deptDocs !== 'object') db().deptDocs = {};

  /* ---------------- الإدارات ---------------- */
  const DEPTS = [
    { k: 'adm', t: 'الشؤون الإدارية والدعم الإداري' },
    { k: 'trn', t: 'إدارة التدريب والتطوير' },
    { k: 'fin', t: 'الإدارة المالية والحسابات' },
    { k: 'ops', t: 'إدارة العمليات' },
    { k: 'eng', t: 'الإدارة الهندسية' },
    { k: 'sales', t: 'إدارة المبيعات والتسويق' },
    { k: 'pur', t: 'إدارة المشتريات والتجارة العامة' },
    { k: 'leg', t: 'إدارة الشؤون القانونية' }
  ];
  const DEPT_NAME = Object.fromEntries(DEPTS.map(d => [d.k, d.t]).concat([['top', 'الإدارة العليا']]));
  // الترتيب مهم: «قسم التنفيذ الميداني» يتبع العمليات، و«الإشراف والتنفيذ» يتبع الهندسية
  const DEPT_RE = [
    ['top', /الإدارة العليا|المدير العام|المدير المفو[ضّ]+|مجلس الإدارة/],
    ['leg', /القانوني|الشؤون القانونية|محام/],
    ['ops', /العمليات|المشاريع|المقاولات|الطاقة المتجددة|التنفيذ الميداني/],
    ['eng', /الهندسي|التصميم|الإشراف|الجودة|السلامة|إدارة الطاقة/],
    ['sales', /المبيعات|التسويق/],
    ['pur', /المشتريات|التجارة|المخازن/],
    ['fin', /المالي|الحسابات|الرواتب|المستحقات|محاسب/],
    ['trn', /التدريب|التطوير|التهيئة/],
    ['adm', /الشؤون الإدارية|الدعم الإداري|الموارد البشرية|شؤون الموظفين|المكتبة|الاستقبال|السكرتارية|الإدارية|الأرشيف والمراسلات|التوظيف/]
  ];
  // رموز وحدات ERP (أدق من الأسماء): GM الإدارة العليا، ADM/HR الشؤون الإدارية، ENG الهندسية، PRJ العمليات، FIN المالية، PUR المشتريات، SAL المبيعات، TRN التدريب
  const CODE_DEPT = { GM: 'top', ADM: 'adm', HR: 'adm', ENG: 'eng', PRJ: 'ops', FIN: 'fin', PUR: 'pur', SAL: 'sales', TRN: 'trn', LEG: 'leg' };
  function deptFromCodes(codes) {
    if (!Array.isArray(codes) || !codes.length) return '';
    const ks = [...new Set(codes.map(c => CODE_DEPT[String(c).split('-')[0].toUpperCase()]).filter(Boolean))];
    if (ks.includes('top')) return 'top';
    return ks.length === 1 ? ks[0] : '';
  }
  function deptOf(e) {
    if (!e) return '';
    if (e.officeDept && DEPT_NAME[e.officeDept]) return e.officeDept;
    const byCode = deptFromCodes(e.deptCodes); if (byCode) return byCode;
    const d = String(e.department || '');
    for (const [k, re] of DEPT_RE) if (re.test(d)) return k;
    const j = String(e.jobTitle || '');
    for (const [k, re] of DEPT_RE) if (k !== 'top' && re.test(j)) return k;
    return '';
  }
  function deptOfName(n) { n = String(n || ''); for (const [k, re] of DEPT_RE) if (re.test(n)) return k; return ''; }
  // الانتماء لأكثر من وحدة تنظيمية (2026-12-06): وحدات إضافية للمستخدم تُحفظ في البوابة (ERP يقبل وحدة واحدة)
  function extraUnits(e) { const m = db().extraUnits || {}; return (e && e.erpUser && m[String(e.erpUser).toLowerCase()]) || []; }
  function deptsOf(e) {
    if (!e) return [];
    const out = [deptOf(e)];
    extraUnits(e).forEach(u => { const k = deptFromCodes([u.code]) || deptOfName(u.nameAr); if (k) out.push(k); });
    return [...new Set(out.filter(Boolean))];
  }
  function inDept(e, k) { return !!k && deptsOf(e).includes(k); }
  const ROLE_TOP = /general[-_ ]?manager|top[-_ ]?(management|manager)|authori[sz]ed[-_ ]?manager|مدير الإدارة العليا|\bceo\b|director|deputy|المدير العام|المدير المفو|مدير الأقسام|مدير عام/i;
  const ROLE_MGR = /manager|head|مدير|رئيس قسم/i;
  function isTop(e) { return !!e && (isSysAdmin(e) || inDept(e, 'top') || (e.erpRoles || []).some(r => ROLE_TOP.test(r))); }
  /* (2026-12-20) أرشيف المشاريع: الإدارة العليا ومنتسبو العمليات والمبيعات والتسويق والهندسية فقط */
  function canProjArc(e) { return !!e && (isTop(e) || isSysAdmin(e) || ['ops', 'sales', 'eng'].some(k => inDept(e, k))); }
  function isMgr(e) { return !!e && (isTop(e) || (e.erpRoles || []).some(r => ROLE_MGR.test(r)) || /^مدير|\sمدير|رئيس قسم/.test(' ' + String(e.jobTitle || ''))); }
  // الجداول (اتصالات الزبائن، بيانات الزبائن، المقابلات…): للموظفين الإداريين والاستقبال
  const RECEPTION_RE = /استقبال|الاستعلامات|رسبشن|reception|سكرتار/i;
  function canSheets(e) { return !!e && (isTop(e) || inDept(e, 'adm') || (e.deptCodes || []).some(c => /^ADM-REC/i.test(c)) || RECEPTION_RE.test(String(e.department || '') + ' ' + String(e.jobTitle || '') + ' ' + (e.erpRoles || []).join(' '))); }
  function canSheetCols(e) { return !!e && (isTop(e) || (isMgr(e) && inDept(e, 'adm'))); }
  // سجل حضور الموظفين الميدانيين (مسح رموز الحضور): الشؤون الإدارية والإدارة العليا ومن يدير رموز الحضور
  function canFieldAtt(e) { return !!e && (isTop(e) || inDept(e, 'adm') || can(e, 'attadmin')); }
  function orgOf(e) {
    const k = deptOf(e);
    return { dept: k, depts: deptsOf(e), deptNames: deptsOf(e).map(x => DEPT_NAME[x] || x), deptName: DEPT_NAME[k] || '', unit: e.department || '', isMgr: isMgr(e), isTop: isTop(e), projArc: canProjArc(e), sheets: canSheets(e), sheetCols: canSheetCols(e), swot: !!e && (isTop(e) || inDept(e, 'sales')), visits: !!e && (isTop(e) || inDept(e, 'sales')), mkt: !!e && (isTop(e) || inDept(e, 'sales')), pricing: !!e && (isTop(e) || inDept(e, 'fin')), autoReports: inDept(e, 'sales'), legal: canLegal(e), notice: canNotice(e), fieldAtt: canFieldAtt(e) };
  }
  function active(e) { return e && e.active !== false; }
  function staff() { return db().employees.filter(active); }
  function mini(e) { return e ? Object.assign({ id: e.id, name: e.name, jobTitle: e.jobTitle || '' }, orgOf(e)) : null; }

  /* ---------------- المصادقة ---------------- */
  function auth(req, res, url) {
    let a = mobileAuth(req);
    if (!a && url) { const t = url.searchParams.get('t'); if (t) a = mobileAuth({ headers: { authorization: 'Bearer ' + t } }); }
    if (!a) { send(res, 401, { error: 'unauthorized', message: 'انتهت الجلسة — أعد فتح الصفحة من منظومة ERP' }); return null; }
    return a.employee;
  }

  /* ---------------- الإشعارات ---------------- */
  function notify(emps, title, body, from) {
    const codes = [...new Set(emps.filter(Boolean).map(e => String(e.code)))];
    if (!codes.length) return;
    db().notifications.push({ id: uid('N'), title, body, audience: 'codes', codes, from: (from && from.name) || 'المكتب', fromUnit: from ? (DEPT_NAME[deptOf(from)] || from.department || '') : '', priority: 'normal', createdAt: nowIso(), active: true, reads: {}, source: 'office' });
    if (db().notifications.length > 3000) db().notifications = db().notifications.slice(-3000);
  }

  /* ---------------- الإشعارات والتبليغات العامة (2026-12-13) ----------------
     نافذة يرسل منها المخوَّلون (admin7 افتراضياً + الإدارة العليا + مدير النظام) تبليغاً لكل الموظفين أو لإدارات أو موظفين محددين.
     التبليغ يصل إلى جرس الإشعارات في البرنامج والتطبيق (db.notifications). */
  function noticeSenders() { if (!Array.isArray(db().noticeSenders)) db().noticeSenders = ['admin7']; return db().noticeSenders; }
  function canNotice(e) { return !!e && (isTop(e) || noticeSenders().includes(String(e.erpUser || '').toLowerCase())); }
  function canNoticeAdmin(e) { return !!e && (isTop(e) || isSysAdmin(e)); }
  function noticeView(n, e) {
    const total = n.audience === 'all' ? staff().length : (n.codes || []).length;
    return { id: n.id, title: n.title, body: n.body, priority: n.priority, createdAt: n.createdAt, from: n.from, fromUnit: n.fromUnit, audience: n.audience, target: n.target || '', total, reads: Object.keys(n.reads || {}).length, mine: n.sentBy === e.id, active: n.active !== false };
  }

  /* ---------------- مراحل المشروع ---------------- */
  const TYPES = ['منزلي', 'صناعي', 'زراعي', 'تجاري'];
  const STAGES = {
    survey: { t: 'الكشف الموقعي', who: 'موظف الكشف', depts: ['eng', 'ops'], perm: 'survey' },
    design: { t: 'التصميم', who: 'قسم التصميم', depts: ['eng'] },
    pricing: { t: 'التسعير', who: 'قسم الحسابات', depts: ['fin'] },
    approval: { t: 'موافقة الزبون', who: 'قسم المبيعات', depts: ['sales'] },
    execution: { t: 'التنفيذ', who: 'قسم التنفيذ', depts: ['ops'], perm: 'execution' },
    quality: { t: 'الجودة والمتابعة', who: 'قسم الجودة والمتابعة', depts: ['eng'] },
    opsreview: { t: 'مراجعة إدارة العمليات', who: 'إدارة العمليات', depts: ['ops'], mgr: true },
    done: { t: 'منفّذ — في الأرشيف', archived: true },
    cancelled: { t: 'ملغى — في الأرشيف', archived: true }
  };
  const FLOW = ['survey', 'design', 'pricing', 'approval', 'execution', 'quality', 'done'];
  // الاستمارات ومرحلة تعبئتها
  const FORM_STAGE = { survey: ['survey'], offer: ['pricing'], equip: ['execution'], precheck: ['quality'], handover: ['quality'] };
  const FORM_NAME = { survey: 'استمارة الكشف الموقعي', offer: 'استمارة العرض الفني والمالي', equip: 'استمارة قائمة تجهيز المشروع', precheck: 'استمارة فحص ما قبل التشغيل', handover: 'استمارة الاستلام النهائي والتدريب' };

  function eligible(e, stage) {
    const s = STAGES[stage]; if (!s || s.archived || !e) return false;
    if (isTop(e)) return true;
    if (s.perm && can(e, s.perm)) return true;
    return s.depts.some(d => inDept(e, d)) && (!s.mgr || isMgr(e));
  }
  function canAct(e, p) {
    if (!STAGES[p.stage] || STAGES[p.stage].archived) return false;
    if (isTop(e) || p.assignee === e.id) return true;
    return eligible(e, p.stage) && (!p.assignee || isMgr(e));
  }
  function canRoute(e) { return isTop(e) || (isMgr(e) && ['ops', 'eng', 'sales'].some(d => inDept(e, d))); }
  function canCreate(e) { return isTop(e) || inDept(e, 'sales'); }
  function involved(e, p) { return p.createdBy === e.id || p.assignee === e.id || (p.log || []).some(l => l.by === e.id || l.assignee === e.id); }
  function canSee(e, p) {
    if (STAGES[p.stage] && STAGES[p.stage].archived) return true; // الأرشيف متاح لجميع الموظفين
    return isMgr(e) || eligible(e, p.stage) || involved(e, p) || inDept(e, 'sales');
  }
  function canEditForm(e, p, key) {
    if (!FORM_STAGE[key]) return false;
    if (canRoute(e) && !(STAGES[p.stage] || {}).archived) return true;
    return FORM_STAGE[key].includes(p.stage) && canAct(e, p);
  }
  function stageOf(p) { return STAGES[p.stage] || { t: p.stage }; }
  function summary(p, e) {
    const s = stageOf(p);
    return {
      id: p.id, no: p.no, type: p.type, customer: p.customer, capacity: p.capacity || '', stage: p.stage, stageName: s.t, archived: !!s.archived,
      assignee: p.assignee || '', assigneeName: p.assigneeName || '', needDesign: p.needDesign, createdAt: p.createdAt, updatedAt: p.updatedAt,
      createdByName: p.createdByName, total: ((p.forms.offer || {}).data || {}).total || '', mine: !!e && canAct(e, p), execArchived: !!archiveOf(p)
    };
  }
  function full(p, e) {
    return Object.assign(summary(p, e), {
      notes: p.notes || '', forms: p.forms, files: p.files || [], log: p.log || [],
      can: {
        act: canAct(e, p), route: canRoute(e) || false,
        forms: Object.fromEntries(Object.keys(FORM_STAGE).map(k => [k, canEditForm(e, p, k)])),
        upload: canAct(e, p) || canRoute(e),
        dossier: canDossier(e, p), marketing: canMarketing(e)
      },
      execArchive: archiveMeta(p)
    });
  }
  function nextNo() {
    const y = new Date().getFullYear(), pre = y + '-';
    const n = db().projects.filter(p => String(p.no || '').startsWith(pre)).reduce((m, p) => Math.max(m, Number(String(p.no).slice(pre.length)) || 0), 0) + 1;
    return pre + String(n).padStart(3, '0');
  }
  function addLog(p, e, action, from, to, note, assignee) {
    p.log = p.log || [];
    p.log.push({ at: nowIso(), by: e.id, byName: e.name, byDept: DEPT_NAME[deptOf(e)] || e.department || '', action, from: from || '', to: to || '', note: note || '', assignee: assignee || '' });
  }
  function moveTo(p, e, to, action, note, assigneeId) {
    const from = p.stage;
    let as = assigneeId ? db().employees.find(x => x.id === assigneeId && active(x)) : null;
    if (as && !eligible(as, to)) as = null;
    p.stage = to; p.assignee = as ? as.id : ''; p.assigneeName = as ? as.name : ''; p.updatedAt = nowIso();
    addLog(p, e, action, from, to, note, p.assignee);
    const s = STAGES[to];
    const title = 'مشروع ' + p.no + ' — ' + (s ? s.t : to);
    const body = (p.customer.name || '') + ' · ' + (p.type || '') + (note ? ' · ' + note : '');
    if (s && !s.archived) notify(as ? [as] : staff().filter(x => x.id !== e.id && eligible(x, to) && !isTop(x)), title, body, e);
    else notify(db().employees.filter(x => active(x) && x.id !== e.id && involved(x, p)), title, body, e);
  }
  const clip = (v, n) => String(v == null ? '' : v).slice(0, n || 400);
  function cleanData(d, depth) {
    // بيانات الاستمارة: كائن/مصفوفة/نصوص فقط، بحجم محدود
    depth = depth || 0;
    if (depth > 4) return null;
    if (Array.isArray(d)) return d.slice(0, 80).map(x => cleanData(x, depth + 1));
    if (d && typeof d === 'object') { const o = {}; Object.keys(d).slice(0, 120).forEach(k => { o[clip(k, 40)] = cleanData(d[k], depth + 1); }); return o; }
    if (typeof d === 'boolean' || typeof d === 'number') return d;
    return clip(d, 3000);
  }

  /* --- الواجهة: معلومات الموظف --- */
  route('GET', '/api/mobile/office/me', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const o = orgOf(e);
    send(res, 200, Object.assign({ employee: mini(e), depts: DEPTS, stages: STAGES, flow: FLOW, types: TYPES, formNames: FORM_NAME },
      { canCreate: canCreate(e), canRoute: canRoute(e), myStages: Object.keys(STAGES).filter(k => eligible(e, k)) }, o));
  });
  route('GET', '/api/mobile/office/staff', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const st = url.searchParams.get('stage');
    send(res, 200, { staff: staff().filter(x => !st || eligible(x, st)).map(mini) });
  });

  /* --- المشاريع --- */
  route('GET', '/api/mobile/office/projects', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const scope = url.searchParams.get('scope') || 'active';
    if (scope === 'archive' && !canProjArc(e)) return send(res, 403, { error: 'forbidden', message: 'أرشيف المشاريع متاح للإدارة العليا وإدارة العمليات وإدارة المبيعات والتسويق والإدارة الهندسية' });
    const list = db().projects.filter(p => {
      const arch = !!stageOf(p).archived;
      if (scope === 'archive' && !arch) return false;
      if (scope === 'active' && arch) return false;
      return canSee(e, p);
    }).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    send(res, 200, { projects: list.map(p => summary(p, e)) });
  });
  route('POST', '/api/mobile/office/projects', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canCreate(e)) return send(res, 403, { error: 'forbidden', message: 'إضافة المشاريع من صلاحية قسم المبيعات' });
    const b = await readJson(req);
    const c = b.customer || {};
    if (!clip(c.name, 120).trim()) return send(res, 400, { error: 'missing', message: 'اكتب اسم الزبون' });
    if (!TYPES.includes(b.type)) return send(res, 400, { error: 'missing', message: 'اختر نوع المشروع' });
    const p = {
      id: uid('PR'), no: nextNo(), type: b.type,
      customer: { name: clip(c.name, 120).trim(), phone: clip(c.phone, 40), address: clip(c.address, 300), gps: clip(c.gps, 120) },
      capacity: clip(b.capacity, 80), notes: clip(b.notes, 2000), stage: 'sales', forms: {}, files: [], log: [],
      createdBy: e.id, createdByName: e.name, createdAt: nowIso(), updatedAt: nowIso()
    };
    db().projects.push(p);
    addLog(p, e, 'create', '', 'sales', 'إضافة المشروع من قسم المبيعات');
    moveTo(p, e, 'survey', 'to_survey', clip(b.note, 500), b.assignee);
    save();
    send(res, 200, { ok: true, project: full(p, e) });
  });
  function getP(req, res, url, id) {
    const e = auth(req, res, url); if (!e) return {};
    const p = db().projects.find(x => x.id === id);
    if (!p) { send(res, 404, { error: 'not_found', message: 'المشروع غير موجود' }); return {}; }
    if (!canSee(e, p)) { send(res, 403, { error: 'forbidden', message: 'لا يمكنك الاطلاع على هذا المشروع' }); return {}; }
    return { e, p };
  }
  route('GET', '/api/mobile/office/projects/:id', (req, res, url, prm) => {
    const { e, p } = getP(req, res, url, prm.id); if (!p) return;
    send(res, 200, { project: full(p, e) });
  });
  route('POST', '/api/mobile/office/projects/:id/info', async (req, res, url, prm) => {
    const { e, p } = getP(req, res, url, prm.id); if (!p) return;
    if (!(canRoute(e) || (p.createdBy === e.id && !stageOf(p).archived))) return send(res, 403, { error: 'forbidden', message: 'لا تملك صلاحية تعديل بيانات المشروع' });
    const b = await readJson(req), c = b.customer || {};
    if (TYPES.includes(b.type)) p.type = b.type;
    ['name', 'phone', 'address', 'gps'].forEach(k => { if (c[k] !== undefined) p.customer[k] = clip(c[k], k === 'address' ? 300 : 120); });
    if (b.capacity !== undefined) p.capacity = clip(b.capacity, 80);
    if (b.notes !== undefined) p.notes = clip(b.notes, 2000);
    p.updatedAt = nowIso(); addLog(p, e, 'edit_info', p.stage, p.stage, 'تعديل بيانات المشروع');
    save(); send(res, 200, { ok: true, project: full(p, e) });
  });
  route('POST', '/api/mobile/office/projects/:id/form', async (req, res, url, prm) => {
    const { e, p } = getP(req, res, url, prm.id); if (!p) return;
    const b = await readJson(req), key = String(b.key || '');
    if (!FORM_STAGE[key]) return send(res, 400, { error: 'bad_form' });
    if (!canEditForm(e, p, key)) return send(res, 403, { error: 'forbidden', message: 'لا يمكنك تعديل هذه الاستمارة في مرحلة المشروع الحالية' });
    p.forms[key] = { data: cleanData(b.data || {}), by: e.id, byName: e.name, at: nowIso() };
    p.updatedAt = nowIso(); addLog(p, e, 'form', p.stage, p.stage, 'حفظ ' + FORM_NAME[key]);
    save(); send(res, 200, { ok: true, project: full(p, e) });
  });
  // الإجراءات حسب المرحلة
  const ACTIONS = {
    survey_done: { from: 'survey', need: 'survey', to: b => (b.needDesign ? 'design' : 'pricing') },
    design_done: { from: 'design', to: () => 'pricing' },
    priced: { from: 'pricing', need: 'offer', to: () => 'approval' },
    back_design: { from: 'pricing', to: () => 'design', note: true },
    approve: { from: 'approval', to: () => 'execution' },
    reject: { from: 'approval', to: () => 'cancelled', note: true },
    reprice: { from: 'approval', to: () => 'pricing', note: true },
    exec_done: { from: 'execution', to: () => 'quality' },
    qa_pass: { from: 'quality', need: 'precheck', to: () => 'done' },
    qa_fail: { from: 'quality', to: () => 'opsreview', note: true },
    ops_return: { from: 'opsreview', to: () => 'execution' }
  };
  route('POST', '/api/mobile/office/projects/:id/action', async (req, res, url, prm) => {
    const { e, p } = getP(req, res, url, prm.id); if (!p) return;
    const b = await readJson(req), A = ACTIONS[b.action];
    if (!A || A.from !== p.stage) return send(res, 400, { error: 'bad_action', message: 'هذا الإجراء غير متاح في مرحلة المشروع الحالية — حدّث الصفحة' });
    if (!canAct(e, p)) return send(res, 403, { error: 'forbidden', message: 'المشروع ليس بانتظارك في هذه المرحلة' });
    const note = clip(b.note, 1000).trim();
    if (A.note && !note) return send(res, 400, { error: 'note', message: 'اكتب السبب في الملاحظات' });
    if (A.need && !p.forms[A.need]) return send(res, 400, { error: 'form', message: 'املأ ' + FORM_NAME[A.need] + ' واحفظها أولاً' });
    if (b.action === 'survey_done') p.needDesign = !!b.needDesign;
    if (b.action === 'priced') { const t = ((p.forms.offer || {}).data || {}).total; if (!String(t || '').trim()) return send(res, 400, { error: 'form', message: 'اكتب السعر الإجمالي في استمارة العرض' }); }
    if (b.action === 'exec_done') p.executedAt = p.executedAt || nowIso();
    if (b.action === 'qa_pass') { p.doneAt = nowIso(); archiveExec(p, e, note); }
    moveTo(p, e, A.to(b), b.action, note, b.assignee);
    save(); send(res, 200, { ok: true, project: full(p, e) });
  });
  // تعديل مسار المشروع (المخوّلون فقط)
  route('POST', '/api/mobile/office/projects/:id/route', async (req, res, url, prm) => {
    const { e, p } = getP(req, res, url, prm.id); if (!p) return;
    if (!canRoute(e)) return send(res, 403, { error: 'forbidden', message: 'تعديل مسار المشروع من صلاحية الإدارة العليا ومدراء العمليات والهندسية والمبيعات' });
    const b = await readJson(req), to = String(b.stage || ''), note = clip(b.note, 1000).trim();
    if (!STAGES[to]) return send(res, 400, { error: 'bad_stage' });
    if (!note) return send(res, 400, { error: 'note', message: 'اكتب سبب تعديل المسار' });
    if (to === 'design') p.needDesign = true;
    moveTo(p, e, to, 'reroute', note, b.assignee);
    save(); send(res, 200, { ok: true, project: full(p, e) });
  });
  route('POST', '/api/mobile/office/projects/:id/assign', async (req, res, url, prm) => {
    const { e, p } = getP(req, res, url, prm.id); if (!p) return;
    if (!(canRoute(e) || (isMgr(e) && eligible(e, p.stage)))) return send(res, 403, { error: 'forbidden', message: 'التكليف من صلاحية مدير القسم' });
    const b = await readJson(req);
    const as = db().employees.find(x => x.id === b.assignee && active(x));
    if (b.assignee && (!as || !eligible(as, p.stage))) return send(res, 400, { error: 'bad_assignee', message: 'الموظف لا يتبع القسم المسؤول عن هذه المرحلة' });
    p.assignee = as ? as.id : ''; p.assigneeName = as ? as.name : ''; p.updatedAt = nowIso();
    addLog(p, e, 'assign', p.stage, p.stage, as ? 'تكليف ' + as.name : 'إلغاء التكليف', p.assignee);
    if (as) notify([as], 'مشروع ' + p.no + ' — كُلّفت به', stageOf(p).t + ' · ' + (p.customer.name || ''), e);
    save(); send(res, 200, { ok: true, project: full(p, e) });
  });
  route('POST', '/api/mobile/office/projects/:id/comment', async (req, res, url, prm) => {
    const { e, p } = getP(req, res, url, prm.id); if (!p) return;
    const b = await readJson(req), note = clip(b.note, 1500).trim();
    if (!note) return send(res, 400, { error: 'note', message: 'اكتب الملاحظة' });
    addLog(p, e, 'comment', p.stage, p.stage, note); p.updatedAt = nowIso();
    save(); send(res, 200, { ok: true, project: full(p, e) });
  });
  route('POST', '/api/mobile/office/projects/:id/files', async (req, res, url, prm) => {
    const { e, p } = getP(req, res, url, prm.id); if (!p) return;
    if (!(canAct(e, p) || canRoute(e))) return send(res, 403, { error: 'forbidden', message: 'لا يمكنك إرفاق ملفات في هذه المرحلة' });
    let body; try { body = await readBody(req); } catch (_) { return send(res, 413, { error: 'too_large' }); }
    const mp = parseMultipart(body, req.headers['content-type']);
    if (!mp.files.length) return send(res, 400, { error: 'no_file', message: 'اختر ملفاً' });
    mp.files.slice(0, 20).forEach(f => {
      const s = storeFile(f, 'projects');
      (p.files = p.files || []).push({ id: uid('F'), path: s.path, name: clip(f.filename, 160), type: s.type, size: s.size, stage: p.stage, label: clip(mp.fields.label, 120), by: e.id, byName: e.name, at: nowIso() });
    });
    p.updatedAt = nowIso(); addLog(p, e, 'files', p.stage, p.stage, 'إرفاق ' + mp.files.length + ' ملف');
    save(); send(res, 200, { ok: true, project: full(p, e) });
  });
  function sendStored(req, res, rel) {
    const fp = path.normalize(path.join(MEDIA, rel));
    if (!inside(MEDIA, fp)) return send(res, 403, { error: 'forbidden' });
    return serveFile(req, res, fp, { untrusted: true });
  }
  route('GET', '/api/mobile/office/projects/:id/files/:fid', (req, res, url, prm) => {
    const { p } = getP(req, res, url, prm.id); if (!p) return;
    const f = (p.files || []).find(x => x.id === prm.fid); if (!f) return send(res, 404, { error: 'not_found' });
    return sendStored(req, res, f.path);
  });

  /* ---------------- أرشفة ملف التنفيذ بعد موافقة الجودة (2026-12-20) ----------------
     عند «موافقة الجودة» تُحفظ نسخة ثابتة من استمارات التنفيذ والمتابعة (قائمة التجهيز، فحص ما قبل التشغيل، الاستلام النهائي)
     ومرفقات مرحلتي التنفيذ والجودة، واستمارات/تقارير التنفيذ الميدانية من التطبيق (المهمة التي «رقم العقد» فيها = رقم المشروع).
     ثم يطّلع عليها موظفو إدارة المبيعات والتسويق ويصدّرون بياناتها لاستخدامها في التسويق. */
  const EXEC_FORMS = ['equip', 'precheck', 'handover'];
  const EXEC_STAGES = ['execution', 'quality', 'opsreview'];
  const FIELD_COLLS = { forms: 'formType', reports: 'reportType' };
  const copy = v => JSON.parse(JSON.stringify(v));
  function fieldExecFor(p) {
    const no = String(p.no || '').trim(); if (!no) return [];
    const tids = new Set((db().tasks || []).filter(t => String(t.contractNo || '').trim() === no).map(t => t.id));
    const out = [];
    Object.keys(FIELD_COLLS).forEach(c => (db()[c] || []).forEach(x => {
      if (x[FIELD_COLLS[c]] !== 'execution') return;
      if ((x.taskId && tids.has(x.taskId)) || String(x.projectNo || '').trim() === no) out.push({ coll: c, id: x.id });
    }));
    return out;
  }
  function archiveExec(p, e, note) {
    p.execArchive = {
      at: nowIso(), by: e.id, byName: e.name, byDept: DEPT_NAME[deptOf(e)] || e.department || '', note: note || '',
      forms: Object.fromEntries(EXEC_FORMS.filter(k => p.forms[k]).map(k => [k, copy(p.forms[k])])),
      files: (p.files || []).filter(f => EXEC_STAGES.includes(f.stage)).map(f => f.id),
      field: fieldExecFor(p)
    };
  }
  // المشاريع التي اعتُمدت قبل هذه الخاصية: يُبنى الملف من سجل موافقة الجودة دون تعديل البيانات المخزّنة
  function archiveOf(p) {
    if (p.stage !== 'done') return null;
    if (p.execArchive) return p.execArchive;
    const qa = (p.log || []).slice().reverse().find(l => l.action === 'qa_pass');
    if (!qa) return null;
    return { at: qa.at, by: qa.by, byName: qa.byName, byDept: qa.byDept || '', note: qa.note || '', legacy: true,
      forms: Object.fromEntries(EXEC_FORMS.filter(k => p.forms[k]).map(k => [k, p.forms[k]])),
      files: (p.files || []).filter(f => EXEC_STAGES.includes(f.stage)).map(f => f.id), field: fieldExecFor(p) };
  }
  function archiveMeta(p) { const a = archiveOf(p); return a ? { at: a.at, byName: a.byName, byDept: a.byDept, note: a.note, forms: Object.keys(a.forms), files: a.files.length, field: a.field.length } : null; }
  // ملف التنفيذ المؤرشف: المبيعات والتسويق، الإدارة العليا، العمليات والهندسية (التنفيذ والجودة)، والمشاركون في المشروع
  function canMarketing(e) { return !!e && (isTop(e) || inDept(e, 'sales')); }
  function canDossier(e, p) { return !!archiveOf(p) && (canMarketing(e) || inDept(e, 'ops') || inDept(e, 'eng') || involved(e, p)); }
  function fieldRec(ref) { const x = (db()[ref.coll] || []).find(r => r.id === ref.id); return x ? { ref, x } : null; }
  function dossierOf(p) {
    const a = archiveOf(p);
    const files = (p.files || []).filter(f => a.files.includes(f.id)).map(f => ({ id: f.id, name: f.name, label: f.label || '', type: f.type, stage: f.stage, stageName: stageOf({ stage: f.stage }).t, byName: f.byName, at: f.at }));
    const field = a.field.map(fieldRec).filter(Boolean).map(({ ref, x }) => ({
      coll: ref.coll, id: x.id, kind: ref.coll === 'forms' ? 'استمارة تنفيذ' : 'تقرير تنفيذ', title: x.title || x.kind || '', employeeName: x.employeeName || '',
      at: x.correctedTime || x.deviceTime || x.receivedAt, notes: x.notes || '', values: x.values || null, gps: x.gps || null,
      files: (x.files || []).map((f, i) => ({ i, name: (x.photoCats || {})[f.original] || f.original || ('ملف ' + (i + 1)), type: f.type }))
    }));
    return { approval: { at: a.at, byName: a.byName, byDept: a.byDept, note: a.note }, forms: a.forms, formNames: FORM_NAME, files, field };
  }
  route('GET', '/api/mobile/office/projects/:id/dossier', (req, res, url, prm) => {
    const { e, p } = getP(req, res, url, prm.id); if (!p) return;
    if (!archiveOf(p)) return send(res, 404, { error: 'not_archived', message: 'لم يُؤرشف ملف التنفيذ بعد — يُؤرشف بعد موافقة قسم الجودة' });
    if (!canDossier(e, p)) return send(res, 403, { error: 'forbidden', message: 'ملف التنفيذ المؤرشف لإدارة المبيعات والتسويق والإدارة العليا وأقسام التنفيذ والجودة' });
    send(res, 200, { project: full(p, e), dossier: dossierOf(p) });
  });
  route('GET', '/api/mobile/office/projects/:id/field/:coll/:rid/:i', (req, res, url, prm) => {
    const { e, p } = getP(req, res, url, prm.id); if (!p) return;
    const a = archiveOf(p);
    if (!a || !canDossier(e, p)) return send(res, 403, { error: 'forbidden' });
    if (!a.field.some(r => r.coll === prm.coll && r.id === prm.rid)) return send(res, 404, { error: 'not_found' });
    const x = (db()[prm.coll] || []).find(r => r.id === prm.rid), f = x && (x.files || [])[Number(prm.i)];
    if (!f || !f.path) return send(res, 404, { error: 'not_found' });
    return sendStored(req, res, f.path);
  });
  // بيانات المشاريع المنفّذة للتسويق (عرض + تصدير CSV)
  function equipText(p, a) { const rows = (((a.forms.equip || {}).data || {}).rows) || []; return rows.filter(r => r && (r.count || r.model)).map(r => [r.item, r.model, r.count ? '×' + r.count : ''].filter(Boolean).join(' ')).join(' | '); }
  function marketingRow(p) {
    const a = archiveOf(p), of = ((p.forms.offer || {}).data) || {}, ho = ((a.forms.handover || {}).data) || {};
    return {
      id: p.id, no: p.no, type: p.type, capacity: p.capacity || '', total: of.total || '',
      customer: { name: p.customer.name, phone: p.customer.phone || '', address: p.customer.address || '', gps: p.customer.gps || '' },
      createdAt: p.createdAt, executedAt: p.executedAt || '', handoverDate: ho.date || '', approvedAt: a.at, approvedBy: a.byName,
      equipment: equipText(p, a), forms: Object.keys(a.forms).map(k => FORM_NAME[k]), files: a.files.length, fieldRecords: a.field.length,
      photos: a.field.map(fieldRec).filter(Boolean).reduce((n, r) => n + (r.x.files || []).length, 0) + (p.files || []).filter(f => a.files.includes(f.id) && /^image\//.test(f.type || '')).length
    };
  }
  function csvCell(v) { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }
  route('GET', '/api/mobile/office/marketing/archive', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canMarketing(e)) return send(res, 403, { error: 'forbidden', message: 'بيانات المشاريع المؤرشفة للتسويق لإدارة المبيعات والتسويق والإدارة العليا' });
    const rows = db().projects.filter(p => archiveOf(p)).map(marketingRow).sort((x, y) => String(y.approvedAt).localeCompare(String(x.approvedAt)));
    if (url.searchParams.get('format') !== 'csv') return send(res, 200, { rows });
    const H = ['رقم المشروع', 'الزبون', 'الهاتف', 'العنوان', 'الموقع', 'نوع المشروع', 'السعة', 'السعر الإجمالي', 'تاريخ الإضافة', 'تاريخ التنفيذ', 'تاريخ الاستلام', 'تاريخ موافقة الجودة', 'وافق عليه', 'المعدات', 'الاستمارات', 'المرفقات', 'السجلات الميدانية', 'الصور'];
    const L = rows.map(r => [r.no, r.customer.name, r.customer.phone, r.customer.address, r.customer.gps, r.type, r.capacity, r.total, String(r.createdAt).slice(0, 10), String(r.executedAt).slice(0, 10), r.handoverDate, String(r.approvedAt).slice(0, 10), r.approvedBy, r.equipment, r.forms.join('، '), r.files, r.fieldRecords, r.photos]);
    const body = '\ufeff' + [H].concat(L).map(l => l.map(csvCell).join(',')).join('\r\n');
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="projects-archive-marketing.csv"', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    res.end(body);
  });

  // سجل الأرقام التسلسلية (من قوائم التجهيز + ضمانات العرض)
  function addYears(iso, y) { if (!iso || !y) return ''; const d = new Date(iso); if (isNaN(d)) return ''; d.setFullYear(d.getFullYear() + Math.floor(y)); const m = Math.round((y % 1) * 12); if (m) d.setMonth(d.getMonth() + m); return d.toISOString().slice(0, 10); }
  function serialRows() {
    const out = [];
    db().projects.forEach(p => {
      const eq = (p.forms.equip || {}).data, of = ((p.forms.offer || {}).data) || {};
      if (!eq || !Array.isArray(eq.rows)) return;
      const inst = String(((p.forms.handover || {}).data || {}).date || '').slice(0, 10) || String(p.executedAt || eq.outDate || '').slice(0, 10);
      eq.rows.forEach(r => {
        const sers = String(r.serial || '').split(/[\n,،;]+/).map(s => s.trim()).filter(Boolean);
        if (!sers.length) return;
        const m = String(r.item || '');
        const kind = /لوح/.test(m) ? 'panels' : /عاكس|انفرتر|إنفرتر/.test(m) ? 'inverter' : /بطاري/.test(m) ? 'batteries' : '';
        const model = kind ? ((of[kind] || {}).type || '') : (r.model || '');
        const years = kind ? Number(((of.warranty || {})[kind]) || 0) : 0;
        sers.forEach(s => out.push({ projectId: p.id, projectNo: p.no, customer: p.customer.name, device: m, model: r.model || model, serial: s, installDate: inst, warrantyEnd: addYears(inst, years) }));
      });
    });
    return out;
  }
  route('GET', '/api/mobile/office/serials', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!(isMgr(e) || ['ops', 'eng', 'pur', 'sales', 'fin'].some(d => inDept(e, d)))) return send(res, 403, { error: 'forbidden', message: 'سجل الأرقام التسلسلية لأقسام العمليات والهندسية والمشتريات والمبيعات والحسابات' });
    send(res, 200, { rows: serialRows() });
  });

  /* ---------------- التقارير الدورية (يومي / أسبوعي / شهري) ---------------- */
  const KINDS = { daily: 'التقرير اليومي للمهام والإنجازات', weekly: 'التقرير الأسبوعي', monthly: 'التقرير الشهري', period: 'التقرير المجمّع' };
  // التجميع التلقائي للأسبوعي والشهري لقسم المبيعات والتسويق فقط؛ بقية الأقسام تكتب اليومي والأسبوعي والشهري يدوياً (2026-12-02)
  const AUTO_DEPTS = ['sales'];
  const autoDept = e => !!e && AUTO_DEPTS.some(d => inDept(e, d));
  /* (2026-12-22) إدارة العمليات: لا تجميع تلقائي. الموظف يضغط «جمع التقارير» ويحدد الفترة، فتُدمج تقاريره اليومية في استمارة واحدة
     (النوع period والحالة pending) يراجعها ويعدّلها، ولا تصل إلى مدير القسم إلا عند «إرسال للاعتماد». */
  const CONFIRM_DEPTS = ['ops'];
  const confirmDept = e => !!e && !autoDept(e) && CONFIRM_DEPTS.some(d => inDept(e, d));
  function reviewers(r) {
    // يعتمد التقريرَ مديرُ قسم الموظف، وتقاريرُ المدراء تعتمدها الإدارة العليا
    const emp = db().employees.find(x => x.id === r.employeeId);
    const mgrRep = emp && isMgr(emp) && !isTop(emp);
    return staff().filter(x => x.id !== r.employeeId && (isTop(x) || (!mgrRep && isMgr(x) && inDept(x, r.dept))));
  }
  function canReview(e, r) { return e.id !== r.employeeId && reviewers(r).some(x => x.id === e.id); }
  function repView(r, e) { return Object.assign({}, r, { canEdit: r.employeeId === e.id && r.status !== 'approved' && (!r.auto || !!r.confirm), canReview: canReview(e, r) && r.status !== 'approved' && r.status !== 'pending', deptName: DEPT_NAME[r.dept] || r.unit || '' }); }
  route('GET', '/api/mobile/office/reports', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const scope = url.searchParams.get('scope') || 'mine';
    let list = db().workReports;
    if (scope === 'mine') list = list.filter(r => r.employeeId === e.id);
    else list = list.filter(r => r.employeeId !== e.id && r.status !== 'pending' && (isTop(e) || canReview(e, r)));
    const k = url.searchParams.get('kind'); if (k) list = list.filter(r => r.kind === k);
    list = list.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.at).localeCompare(String(a.at))).slice(0, 400);
    send(res, 200, { reports: list.map(r => repView(r, e)), kinds: KINDS });
  });
  route('POST', '/api/mobile/office/reports', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const b = await readJson(req);
    b.kind = KINDS[b.kind] ? b.kind : 'daily';
    if (b.kind !== 'daily' && autoDept(e)) return send(res, 400, { error: 'kind', message: 'تقارير قسم المبيعات والتسويق الأسبوعية والشهرية تُجمع تلقائياً من التقارير اليومية — لا تُكتب يدوياً' });
    if (b.kind !== 'daily' && !b.id && confirmDept(e)) return send(res, 400, { error: 'kind', message: 'تقارير إدارة العمليات تُجمع من التقارير اليومية بزر «جمع التقارير» في صفحة التقارير الدورية' });
    if (b.kind === 'period' && !b.id) return send(res, 400, { error: 'kind', message: 'التقرير المجمّع يُنشأ بزر «جمع التقارير»' });
    { const pre = b.id ? db().workReports.find(x => x.id === b.id) : null; if (pre && pre.confirm && pre.employeeId === e.id) { b.date = pre.date; b.dateTo = pre.dateTo; } }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.date || ''))) return send(res, 400, { error: 'date', message: 'اختر تاريخ التقرير' });
    if (b.kind !== 'daily' && (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.dateTo || '')) || b.dateTo < b.date)) return send(res, 400, { error: 'dateTo', message: 'اختر تاريخ نهاية الفترة (لا يسبق تاريخ البداية)' });
    let r = b.id ? db().workReports.find(x => x.id === b.id) : null;
    if (r && (r.employeeId !== e.id || r.status === 'approved' || (r.auto && !r.confirm) || r.kind !== b.kind)) return send(res, 403, { error: 'forbidden', message: 'لا يمكن تعديل تقرير معتمد أو مجمّع تلقائياً' });
    const big = !!(r && r.confirm);
    const tasks = (Array.isArray(b.tasks) ? b.tasks : []).slice(0, big ? 400 : 40).map(t => ({ task: clip(t.task, 300), status: clip(t.status, 20), pct: clip(t.pct, 8), notes: clip(t.notes, 2000), details: clip(t.details, 2000) })).filter(t => t.task.trim());
    if (!tasks.length && !String(b.summary || '').trim()) return send(res, 400, { error: 'empty', message: 'اكتب مهمة واحدة على الأقل' });
    const data = {
      kind: b.kind, date: b.date, dateTo: /^\d{4}-\d{2}-\d{2}$/.test(String(b.dateTo || '')) ? b.dateTo : '', day: clip(b.day, 20),
      tasks, support: (Array.isArray(b.support) ? b.support : []).slice(0, big ? 300 : 30).map(x => ({ info: clip(x.info, 1500), problem: clip(x.problem, 1500), solution: clip(x.solution, 1500) })).filter(x => (x.info + x.problem + x.solution).trim()),
      obstacles: clip(b.obstacles, big ? 6000 : 2000), plan: (Array.isArray(b.plan) ? b.plan : []).slice(0, 15).map(x => clip(x, 300)).filter(x => x.trim()),
      remarks: clip(b.remarks, 4000), summary: clip(b.summary, 4000), metrics: (Array.isArray(b.metrics) ? b.metrics : []).slice(0, 40).map(m => ({ name: clip(m.name, 120), value: clip(m.value, 120) })).filter(m => m.name.trim())
    };
    if (!r) {
      r = Object.assign({ id: uid('RP'), employeeId: e.id, employeeName: e.name, dept: (b.dept && DEPT_NAME[b.dept] && (isTop(e) || inDept(e, b.dept))) ? b.dept : deptOf(e), unit: e.department || '', jobTitle: e.jobTitle || '', files: [], createdAt: nowIso() }, data);
      db().workReports.push(r);
    } else {
      Object.assign(r, data);
      if (r.confirm) r.edited = true;
      // حفظ التعديلات دون إرسال: للتقرير المجمّع الذي لم يُرسل بعد
      if (b.draft && r.confirm && r.status === 'pending') { r.updatedAt = nowIso(); save(); return send(res, 200, { ok: true, report: repView(r, e) }); }
      if (r.confirm) r.confirmedAt = nowIso();
    }
    r.status = 'submitted'; r.at = nowIso(); r.review = null;
    notify(reviewers(r), KINDS[r.kind] + ' — ' + e.name, (r.dateTo ? r.date + ' – ' + r.dateTo : r.date) + ' · ' + tasks.length + ' مهام', e);
    save(); send(res, 200, { ok: true, report: repView(r, e) });
  });
  route('POST', '/api/mobile/office/reports/:id/review', async (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const r = db().workReports.find(x => x.id === prm.id); if (!r) return send(res, 404, { error: 'not_found' });
    if (!canReview(e, r)) return send(res, 403, { error: 'forbidden', message: 'يعتمد التقرير مدير قسم الموظف' });
    const b = await readJson(req), dec = b.decision === 'approve' ? 'approved' : b.decision === 'return' ? 'returned' : '';
    if (!dec) return send(res, 400, { error: 'decision' });
    const note = clip(b.note, 1000).trim();
    if (r.status === 'pending') return send(res, 400, { error: 'pending', message: 'التقرير بانتظار موافقة الموظف' });
    if (dec === 'returned' && r.auto && !r.confirm) return send(res, 400, { error: 'auto', message: 'التقرير المجمّع تلقائياً لا يُعاد — أعد التقرير اليومي المعني وسيُحدَّث التجميع تلقائياً' });
    if (dec === 'returned' && !note) return send(res, 400, { error: 'note', message: 'اكتب سبب الإعادة' });
    r.status = dec; r.review = { by: e.id, byName: e.name, at: nowIso(), note };
    const emp = db().employees.find(x => x.id === r.employeeId);
    notify([emp], (dec === 'approved' ? 'اعتُمد ' : 'أُعيد ') + KINDS[r.kind], r.date + (note ? ' · ' + note : ''), e);
    save(); send(res, 200, { ok: true, report: repView(r, e) });
  });
  function getR(req, res, url, id) {
    const e = auth(req, res, url); if (!e) return {};
    const r = db().workReports.find(x => x.id === id);
    if (!r) { send(res, 404, { error: 'not_found' }); return {}; }
    if (!(r.employeeId === e.id || isTop(e) || canReview(e, r))) { send(res, 403, { error: 'forbidden' }); return {}; }
    return { e, r };
  }
  route('POST', '/api/mobile/office/reports/:id/files', async (req, res, url, prm) => {
    const { e, r } = getR(req, res, url, prm.id); if (!r) return;
    if (r.employeeId !== e.id || r.status === 'approved' || (r.auto && !r.confirm)) return send(res, 403, { error: 'forbidden' });
    let body; try { body = await readBody(req); } catch (_) { return send(res, 413, { error: 'too_large' }); }
    const mp = parseMultipart(body, req.headers['content-type']);
    mp.files.slice(0, 20).forEach(f => { const s = storeFile(f, 'work-reports'); r.files.push({ id: uid('F'), path: s.path, name: clip(f.filename, 160), type: s.type, size: s.size, at: nowIso() }); });
    save(); send(res, 200, { ok: true, report: repView(r, e) });
  });
  route('GET', '/api/mobile/office/reports/:id/files/:fid', (req, res, url, prm) => {
    const { r } = getR(req, res, url, prm.id); if (!r) return;
    const f = (r.files || []).find(x => x.id === prm.fid); if (!f) return send(res, 404, { error: 'not_found' });
    return sendStored(req, res, f.path);
  });
  route('POST', '/api/mobile/office/reports/:id/delete', (req, res, url, prm) => {
    const { e, r } = getR(req, res, url, prm.id); if (!r) return;
    if (r.employeeId !== e.id || r.status === 'approved' || (r.auto && r.kind !== 'period')) return send(res, 403, { error: 'forbidden', message: 'لا يُحذف تقرير معتمد أو مجمّع تلقائياً' });
    db().workReports = db().workReports.filter(x => x.id !== r.id); save(); send(res, 200, { ok: true });
  });


  /* ---------- التجميع التلقائي (قسم المبيعات والتسويق فقط): الأسبوعي كل خميس 4 مساءً، والشهري آخر يوم في الشهر 4 مساءً (بتوقيت بغداد) ---------- */
  const TZ = 3 * 3600e3, AUTO_HOUR = 16;
  const ymd = d => d.toISOString().slice(0, 10);                      // d بتوقيت بغداد ممثّلاً بـ UTC
  const addD = (s, n) => ymd(new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5));
  const DAYN = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const dmyS = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '';
  function periodsDue(nowMs) {
    const b = new Date(nowMs + TZ), today = ymd(b), afterCut = b.getUTCHours() >= AUTO_HOUR;
    const out = [];
    // آخر 5 أسابيع: من الجمعة إلى الخميس
    let thu = addD(today, -((b.getUTCDay() - 4 + 7) % 7));
    if (thu === today && !afterCut) thu = addD(thu, -7);
    for (let i = 0; i < 5; i++) { const t = addD(thu, -7 * i); out.push({ kind: 'weekly', from: addD(t, -6), to: t }); }
    // آخر شهرين مكتملين (آخر يوم في الشهر الساعة 4 مساءً)
    let y = b.getUTCFullYear(), m = b.getUTCMonth();
    const lastOf = (yy, mm) => ymd(new Date(Date.UTC(yy, mm + 1, 0)));
    let end = lastOf(y, m);
    if (!(end === today && afterCut)) { m -= 1; if (m < 0) { m = 11; y -= 1; } end = lastOf(y, m); }
    for (let i = 0; i < 2; i++) { out.push({ kind: 'monthly', from: end.slice(0, 8) + '01', to: end }); m -= 1; if (m < 0) { m = 11; y -= 1; } end = lastOf(y, m); }
    return out;
  }
  function statsOf(tasks) {
    const c = s => tasks.filter(t => t.status === s).length;
    const ps = tasks.map(t => parseFloat(t.pct)).filter(x => !isNaN(x));
    return { total: tasks.length, done: c('منجزة'), prog: c('قيد التنفيذ'), post: c('مؤجلة'), avg: ps.length ? Math.round(ps.reduce((a, x) => a + x, 0) / ps.length) : '' };
  }
  function buildAuto(per, empId, dailies, weeklies) {
    dailies = dailies.slice().sort((a, b) => a.date.localeCompare(b.date));
    const last = dailies[dailies.length - 1] || {};
    const emp = db().employees.find(x => x.id === empId) || {};
    const tasks = [];
    const support = []; dailies.forEach(r => (r.support || []).forEach(x => support.push({ info: (DAYN[new Date(r.date + 'T00:00:00Z').getUTCDay()] + ' ' + dmyS(r.date)) + (x.info ? ' · ' + x.info : ''), problem: x.problem, solution: x.solution })));
    dailies.forEach(r => (r.tasks || []).forEach(t => tasks.push({ task: t.task, status: t.status, pct: t.pct, details: t.details || '', notes: (DAYN[new Date(r.date + 'T00:00:00Z').getUTCDay()] + ' ' + dmyS(r.date)) + (t.notes ? ' · ' + t.notes : '') })));
    const st = statsOf(tasks);
    const have = new Set(dailies.map(r => r.date)), missing = [];
    const lastDay = per.kind === 'period' ? [per.to, ymd(new Date(Date.now() + TZ))].sort()[0] : per.to; // لا تُحسب الأيام القادمة
    for (let d = per.from; d <= lastDay; d = addD(d, 1)) if (new Date(d + 'T00:00:00Z').getUTCDay() !== 5 && !have.has(d)) missing.push(d);
    const metrics = [
      { name: 'عدد التقارير اليومية', value: String(dailies.length) },
      per.kind === 'monthly' ? { name: 'عدد التقارير الأسبوعية', value: String(weeklies.length) } : null,
      { name: 'إجمالي المهام', value: String(st.total) },
      { name: 'المهام المنجزة', value: String(st.done) },
      { name: 'قيد التنفيذ', value: String(st.prog) },
      { name: 'المؤجلة', value: String(st.post) },
      st.avg !== '' ? { name: 'متوسط نسبة الإنجاز', value: st.avg + '%' } : null,
      { name: 'أيام عمل بلا تقرير يومي', value: String(missing.length) }
    ].filter(Boolean);
    const summary = (per.kind === 'period' ? 'جُمع من ' : 'تجميع تلقائي لـ ') + dailies.length + ' تقرير يومي' + (per.kind === 'monthly' ? ' و' + weeklies.length + ' تقرير أسبوعي' : '') + ' للفترة من ' + dmyS(per.from) + ' إلى ' + dmyS(per.to) + '.' +
      (missing.length ? '\nأيام عمل بلا تقرير يومي: ' + missing.map(dmyS).join('، ') : '') +
      (per.kind === 'monthly' && weeklies.length ? '\nالتقارير الأسبوعية: ' + weeklies.map(w => dmyS(w.date) + ' – ' + dmyS(w.dateTo)).join('، ') : '');
    const obstacles = dailies.filter(r => String(r.obstacles || '').trim()).map(r => dmyS(r.date) + ': ' + String(r.obstacles).trim()).join('\n');
    const files = []; dailies.forEach(r => (r.files || []).forEach(f => files.push(Object.assign({}, f, { name: dmyS(r.date) + ' — ' + f.name }))));
    return {
      kind: per.kind, date: per.from, dateTo: per.to, day: '', auto: true,
      employeeId: empId, employeeName: emp.name || last.employeeName || '', dept: last.dept || deptOf(emp), unit: emp.department || last.unit || '', jobTitle: emp.jobTitle || last.jobTitle || '',
      tasks: tasks.slice(0, 400), support: support.slice(0, 300), metrics, summary, obstacles: clip(obstacles, 6000), plan: (last.plan || []).slice(),
      files: files.slice(0, 200), sources: dailies.map(r => ({ id: r.id, kind: 'daily', date: r.date, status: r.status })).concat(weeklies.map(w => ({ id: w.id, kind: 'weekly', date: w.date, dateTo: w.dateTo, status: w.status })))
    };
  }
  const sig = r => (r.sources || []).map(x => x.id + ':' + (x.status || '')).join(',') + '|' + (r.tasks || []).length;
  function autoCompile(nowMs) {
    let changed = 0;
    const all = db().workReports;
    periodsDue(nowMs || Date.now()).forEach(per => {
      const dailies = all.filter(r => r.kind === 'daily' && r.date >= per.from && r.date <= per.to);
      // قسم المبيعات والتسويق فقط
      const emps = [...new Set(dailies.map(r => r.employeeId))].filter(id => { const em = db().employees.find(x => x.id === id); return em ? autoDept(em) : AUTO_DEPTS.includes((dailies.find(r => r.employeeId === id) || {}).dept); });
      emps.forEach(id => {
        const ds = dailies.filter(r => r.employeeId === id);
        const ws = per.kind === 'monthly' ? all.filter(r => r.kind === 'weekly' && r.auto && r.employeeId === id && r.dateTo >= per.from && r.dateTo <= per.to).sort((a, b) => a.date.localeCompare(b.date)) : [];
        const built = buildAuto(per, id, ds, ws);
        const ex = all.find(r => r.auto && r.kind === per.kind && r.employeeId === id && r.date === per.from && r.dateTo === per.to);
        if (!ex) {
          const r = Object.assign({ id: uid('RP'), createdAt: nowIso(), at: nowIso(), status: 'submitted', review: null }, built);
          all.push(r); changed++;
          notify(reviewers(r), KINDS[r.kind] + ' (تجميع تلقائي) — ' + r.employeeName, dmyS(r.date) + ' – ' + dmyS(r.dateTo) + ' · ' + ds.length + ' تقارير يومية', { name: 'التجميع التلقائي للتقارير' });
        } else if (!ex.confirm && ex.status !== 'approved' && sig(ex) !== sig(built)) {
          Object.assign(ex, built, { id: ex.id, updatedAt: nowIso() }); changed++;
        }
      });
    });
    if (changed) save();
    return changed;
  }
  // «جمع التقارير» لإدارة العمليات: الموظف يحدد الفترة، فتُدمج كل تقاريره اليومية فيها في استمارة واحدة
  route('POST', '/api/mobile/office/reports/collect', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!confirmDept(e)) return send(res, 403, { error: 'forbidden', message: 'جمع التقارير لمنتسبي إدارة العمليات' });
    const b = await readJson(req), from = String(b.from || ''), to = String(b.to || '');
    const okD = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T00:00:00Z')) && ymd(new Date(d + 'T00:00:00Z')) === d;
    if (!okD(from) || !okD(to)) return send(res, 400, { error: 'date', message: 'اختر تاريخ البداية وتاريخ النهاية' });
    if (to < from) return send(res, 400, { error: 'dateTo', message: 'تاريخ النهاية يسبق تاريخ البداية' });
    if (Date.parse(to) - Date.parse(from) > 366 * 864e5) return send(res, 400, { error: 'long', message: 'الفترة أطول من سنة. اختر فترة أقصر' });
    const all = db().workReports;
    const ex = all.find(r => r.kind === 'period' && r.employeeId === e.id && r.date === from && r.dateTo === to);
    // الفترة نفسها: لا نكرر الاستمارة ولا نكتب فوق ما عدّله الموظف أو أرسله
    if (ex && (ex.status !== 'pending' || ex.edited)) return send(res, 200, { ok: true, existing: true, report: repView(ex, e) });
    const ds = all.filter(r => r.kind === 'daily' && r.employeeId === e.id && r.date >= from && r.date <= to);
    if (!ds.length) return send(res, 400, { error: 'empty', message: 'لا توجد لك تقارير يومية في هذه الفترة' });
    if (ds.reduce((n, r) => n + (r.tasks || []).length, 0) > 400) return send(res, 400, { error: 'big', message: 'في هذه الفترة أكثر من 400 مهمة. اختر فترة أقصر' });
    const built = Object.assign(buildAuto({ kind: 'period', from, to }, e.id, ds, []), { confirm: true });
    let r = ex;
    if (r) Object.assign(r, built, { updatedAt: nowIso() });
    else { r = Object.assign({ id: uid('RP'), createdAt: nowIso(), at: nowIso(), status: 'pending', review: null }, built); all.push(r); }
    save(); send(res, 200, { ok: true, report: repView(r, e) });
  });
  // تشغيل التجميع فوراً (الإدارة العليا). وقت مفترض للاختبارات فقط (ALTAKA_TEST_CLOCK=1)
  route('POST', '/api/mobile/office/reports/compile', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!isTop(e)) return send(res, 403, { error: 'forbidden' });
    const b = await readJson(req).catch(() => ({}));
    const t = process.env.ALTAKA_TEST_CLOCK === '1' && b && b.now ? Date.parse(b.now) : NaN;
    send(res, 200, { ok: true, changed: autoCompile(isNaN(t) ? Date.now() : t) });
  });
  setTimeout(() => { try { autoCompile(); } catch (err) { console.error('[office] autoCompile', err); } }, 15000);
  setInterval(() => { try { autoCompile(); } catch (err) { console.error('[office] autoCompile', err); } }, 5 * 60e3);

  /* ---------------- تحليل SWOT (لموظفي المبيعات والتسويق) ---------------- */
  if (!Array.isArray(db().swot)) db().swot = [];
  function canSwot(e) { return !!e && (isTop(e) || inDept(e, 'sales')); }
  function canEditSwot(e, x) { return isTop(e) || x.by === e.id || (isMgr(e) && inDept(e, 'sales')); }
  const lines = (a, n) => (Array.isArray(a) ? a : String(a || '').split('\n')).map(x => clip(x, 400).trim()).filter(Boolean).slice(0, n || 40);
  route('GET', '/api/mobile/office/swot', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canSwot(e)) return send(res, 403, { error: 'forbidden', message: 'تحليل SWOT لموظفي إدارة المبيعات والتسويق' });
    send(res, 200, { items: db().swot.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).map(x => Object.assign({}, x, { canEdit: canEditSwot(e, x) })) });
  });
  route('POST', '/api/mobile/office/swot', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canSwot(e)) return send(res, 403, { error: 'forbidden', message: 'تحليل SWOT لموظفي إدارة المبيعات والتسويق' });
    const b = await readJson(req);
    if (!clip(b.title, 160).trim()) return send(res, 400, { error: 'title', message: 'اكتب عنوان التحليل' });
    let x = b.id ? db().swot.find(y => y.id === b.id) : null;
    if (b.id && !x) return send(res, 404, { error: 'not_found' });
    if (x && !canEditSwot(e, x)) return send(res, 403, { error: 'forbidden', message: 'يعدّل التحليلَ كاتبُه أو مدير المبيعات' });
    const d = { title: clip(b.title, 160).trim(), subject: clip(b.subject, 300), date: /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? b.date : nowIso().slice(0, 10),
      s: lines(b.s), w: lines(b.w), o: lines(b.o), t: lines(b.t),
      so: lines(b.so, 20), wo: lines(b.wo, 20), st: lines(b.st, 20), wt: lines(b.wt, 20), notes: clip(b.notes, 3000) };
    if (!x) { x = Object.assign({ id: uid('SW'), by: e.id, byName: e.name, createdAt: nowIso() }, d); db().swot.push(x); }
    else Object.assign(x, d, { ub: e.name });
    x.updatedAt = nowIso(); save(); send(res, 200, { ok: true, item: Object.assign({}, x, { canEdit: true }) });
  });
  route('POST', '/api/mobile/office/swot/:id/delete', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const x = db().swot.find(y => y.id === prm.id); if (!x) return send(res, 200, { ok: true });
    if (!canEditSwot(e, x)) return send(res, 403, { error: 'forbidden' });
    db().swot = db().swot.filter(y => y.id !== x.id); save(); send(res, 200, { ok: true });
  });

  /* ---------------- الحضور والانصراف ← «الموظفون الميدانيون»: تاريخ ووقت كل مسح لرمز الحضور (2026-12-26) ---------------- */
  route('GET', '/api/mobile/office/field-attendance', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canFieldAtt(e)) return send(res, 403, { error: 'forbidden', message: 'سجل حضور الموظفين الميدانيين للشؤون الإدارية' });
    const D = /^\d{4}-\d{2}-\d{2}$/, from = url.searchParams.get('from') || '', to = url.searchParams.get('to') || '';
    if (!D.test(from) || !D.test(to) || to < from) return send(res, 400, { error: 'date', message: 'اختر فترة صحيحة' });
    const emps = new Map(db().employees.map(x => [x.id, x]));
    const items = db().attScans.filter(x => x.status !== 'rejected').map(x => {
      const p = new Date(Date.parse(x.checkedAt || x.receivedAt) + 3 * 3600e3).toISOString(), em = emps.get(x.employeeId) || {}, g = x.gps || {};
      return { id: x.id, name: em.name || x.employeeName || '', unit: em.department || '', date: p.slice(0, 10), time: p.slice(11, 16), label: x.label || '', schedule: x.scheduleName || '', responsible: (emps.get(x.responsibleId) || {}).name || '',
        lat: g.lat != null ? g.lat : null, lng: g.lng != null ? g.lng : null, selfie: (x.files || []).some(f => f.field === 'selfie'), notes: ((x.files || []).some(f => f.field === 'selfie') ? [] : ['لم يُلتقط السيلفي']).concat(x.via === 'gallery' ? ['الرمز من صورة في المعرض'] : [], x.flags || []) };
    }).filter(x => x.date >= from && x.date <= to).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    send(res, 200, { items });
  });
  route('GET', '/api/mobile/office/field-attendance/:id/selfie', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canFieldAtt(e)) return send(res, 403, { error: 'forbidden' });
    const x = db().attScans.find(y => y.id === prm.id), f = x && (x.files || []).find(y => y.field === 'selfie');
    if (!f) return send(res, 404, { error: 'not_found' });
    return sendStored(req, res, f.path);
  });

  /* ---------------- الزيارات الميدانية (المبيعات والتسويق): جدول أرشفة يملؤه الموظفون (2026-12-22) ---------------- */
  if (!Array.isArray(db().visits)) db().visits = [];
  const NO_VISITS = { error: 'forbidden', message: 'الزيارات الميدانية لموظفي إدارة المبيعات والتسويق' };
  function canVisits(e) { return !!e && (isTop(e) || inDept(e, 'sales')); }
  function canEditVisit(e, x) { return isTop(e) || x.by === e.id || (isMgr(e) && inDept(e, 'sales')); }
  const visitView = (e, x) => ({ id: x.id, place: x.place, person: x.person, phone: x.phone, notes: x.notes, byName: x.byName, createdAt: x.createdAt, updatedAt: x.updatedAt, updatedBy: x.updatedBy || '', canEdit: canEditVisit(e, x) });
  route('GET', '/api/mobile/office/visits', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canVisits(e)) return send(res, 403, NO_VISITS);
    send(res, 200, { items: db().visits.slice().reverse().map(x => visitView(e, x)) }); // الأحدث أولاً
  });
  route('POST', '/api/mobile/office/visits', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canVisits(e)) return send(res, 403, NO_VISITS);
    const b = await readJson(req);
    const d = { place: clip(b.place, 200).trim(), person: clip(b.person, 200).trim(), phone: clip(b.phone, 100).trim(), notes: clip(b.notes, 3000).trim() };
    if (!d.place) return send(res, 400, { error: 'place', message: 'اكتب اسم الدائرة أو المركز' });
    let x = b.id ? db().visits.find(y => y.id === b.id) : null;
    if (b.id && !x) return send(res, 404, { error: 'not_found', message: 'الزيارة غير موجودة، ربما حذفها موظف آخر' });
    if (x && !canEditVisit(e, x)) return send(res, 403, { error: 'forbidden', message: 'يعدّل الزيارةَ من أدخلها أو مدير المبيعات' });
    if (!x) { x = Object.assign({ id: uid('VS'), by: e.id, byName: e.name, createdAt: nowIso() }, d); db().visits.push(x); }
    else Object.assign(x, d, { updatedBy: e.name });
    x.updatedAt = nowIso(); save(); send(res, 200, { ok: true, item: visitView(e, x) });
  });
  route('POST', '/api/mobile/office/visits/:id/delete', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canVisits(e)) return send(res, 403, NO_VISITS);
    const x = db().visits.find(y => y.id === prm.id); if (!x) return send(res, 200, { ok: true });
    if (!canEditVisit(e, x)) return send(res, 403, { error: 'forbidden', message: 'يحذف الزيارةَ من أدخلها أو مدير المبيعات' });
    // جدول أرشفة: المحذوف يُحفظ في visitsTrash مع اسم من حذفه
    (db().visitsTrash = db().visitsTrash || []).push(Object.assign({}, x, { deletedBy: e.name, deletedAt: nowIso() }));
    db().visits = db().visits.filter(y => y.id !== x.id); save(); send(res, 200, { ok: true });
  });

  /* ---------------- تسعير المشاريع (الإدارة المالية والحسابات): جداول مستوردة من Excel تُسعَّر وتُطبع بفورمة الشركة (2026-12-31) ---------------- */
  if (!Array.isArray(db().pricings)) db().pricings = [];
  const NO_PRICING = { error: 'forbidden', message: 'تسعير المشاريع لموظفي الإدارة المالية والحسابات' };
  const PR_ROLES = ['', 'qty', 'price', 'total'], PR_MAX = { tables: 20, cols: 30, rows: 2000 };
  function canPricing(e) { return !!e && (isTop(e) || inDept(e, 'fin')); }
  function canEditPricing(e, x) { return isTop(e) || x.by === e.id || (isMgr(e) && inDept(e, 'fin')); }
  function prNum(v) {
    let t = String(v == null ? '' : v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/[,٬\s]/g, '');
    const m = /-?\d[\d.]*|-?\.\d+/.exec(t); if (!m) return NaN;
    t = m[0]; if ((t.match(/\./g) || []).length > 1) t = t.replace(/\./g, '');
    return Number(t);
  }
  const prRound = n => Math.round((n + Number.EPSILON) * 100) / 100;
  // إجمالي السطر = الكمية × سعر الوحدة، وإن غاب أحدهما فالمبلغ المكتوب في عمود الإجمالي
  function prTableTotal(t) {
    const at = r => t.cols.findIndex(c => c.role === r), q = at('qty'), p = at('price'), s = at('total');
    return prRound(t.rows.reduce((sum, r) => {
      const a = q < 0 ? NaN : prNum(r[q]), b = p < 0 ? NaN : prNum(r[p]), v = isFinite(a) && isFinite(b) ? prRound(a * b) : s < 0 ? NaN : prNum(r[s]);
      return sum + (isFinite(v) ? v : 0);
    }, 0));
  }
  function prTables(a) {
    return (Array.isArray(a) ? a : []).slice(0, PR_MAX.tables).map(t => {
      const used = {};
      const cols = (Array.isArray(t && t.cols) ? t.cols : []).slice(0, PR_MAX.cols).map(c => { let r = PR_ROLES.includes(c && c.role) ? c.role : ''; if (r && used[r]) r = ''; used[r] = 1; return { t: clip(c && c.t, 120).trim(), role: r }; });
      const rows = (Array.isArray(t && t.rows) ? t.rows : []).slice(0, PR_MAX.rows).map(r => cols.map((c, i) => clip(Array.isArray(r) ? r[i] : '', 2000).trim())).filter(r => r.some(Boolean));
      return { title: clip(t && t.title, 200).trim(), cols, rows };
    }).filter(t => t.cols.length);
  }
  function prSum(x) { x.sum = prRound(x.tables.reduce((n, t) => n + prTableTotal(t), 0)); x.net = prRound(x.sum - (prNum(x.discount) || 0)); }
  const prRow = (e, x) => ({ id: x.id, no: x.no, date: x.date, project: x.project, customer: x.customer, currency: x.currency, sum: x.sum, net: x.net, byName: x.byName, createdAt: x.createdAt, updatedAt: x.updatedAt, updatedBy: x.updatedBy || '', canEdit: canEditPricing(e, x) });
  const prFull = (e, x) => Object.assign({}, x, { by: undefined, canEdit: canEditPricing(e, x) });
  function prNo() {
    const pre = 'PQ-' + new Date(Date.now() + 3 * 3600e3).getUTCFullYear() + '-';
    return pre + String(db().pricings.concat(db().pricingsTrash || []).filter(x => String(x.no).startsWith(pre)).reduce((m, x) => Math.max(m, Number(String(x.no).slice(pre.length)) || 0), 0) + 1).padStart(3, '0');
  }
  route('GET', '/api/mobile/office/pricing', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canPricing(e)) return send(res, 403, NO_PRICING);
    send(res, 200, { items: db().pricings.slice().reverse().map(x => prRow(e, x)) });
  });
  route('GET', '/api/mobile/office/pricing/:id', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canPricing(e)) return send(res, 403, NO_PRICING);
    const x = db().pricings.find(y => y.id === prm.id); if (!x) return send(res, 404, { error: 'not_found', message: 'التسعيرة غير موجودة، ربما حُذفت' });
    send(res, 200, { item: prFull(e, x) });
  });
  route('POST', '/api/mobile/office/pricing', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canPricing(e)) return send(res, 403, NO_PRICING);
    const b = await readJson(req);
    const big = (Array.isArray(b.tables) ? b.tables : []).find(t => t && ((t.rows || []).length > PR_MAX.rows || (t.cols || []).length > PR_MAX.cols));
    if (big || (b.tables || []).length > PR_MAX.tables) return send(res, 400, { error: 'too_big', message: 'الحد الأعلى ' + PR_MAX.tables + ' جدولاً، وفي الجدول ' + PR_MAX.rows + ' سطر و' + PR_MAX.cols + ' عموداً' });
    const d = { date: /^\d{4}-\d\d-\d\d$/.test(b.date) ? b.date : nowIso().slice(0, 10), currency: b.currency === 'USD' ? 'USD' : 'IQD', tables: prTables(b.tables) };
    [['project', 200], ['customer', 200], ['phone', 100], ['address', 300], ['projNo', 60], ['validDays', 10], ['discount', 40], ['terms', 6000]].forEach(k => { d[k[0]] = clip(b[k[0]], k[1]).trim(); });
    if (!d.project) return send(res, 400, { error: 'project', message: 'اكتب اسم المشروع' });
    let x = b.id ? db().pricings.find(y => y.id === b.id) : null;
    if (b.id && !x) return send(res, 404, { error: 'not_found', message: 'التسعيرة غير موجودة، ربما حُذفت' });
    if (x && !canEditPricing(e, x)) return send(res, 403, { error: 'forbidden', message: 'يعدّل التسعيرةَ من أعدّها أو مدير الإدارة المالية' });
    if (x && b.rev !== x.rev) return send(res, 409, { error: 'changed', message: 'عدّل ' + (x.updatedBy || x.byName) + ' هذه التسعيرة قبل حفظك — أعد فتحها ثم عدّل' });
    if (!x) { x = Object.assign({ id: uid('PQ'), no: prNo(), by: e.id, byName: e.name, createdAt: nowIso(), rev: 0 }, d); db().pricings.push(x); }
    else Object.assign(x, d, { updatedBy: e.name });
    x.rev++; prSum(x); x.updatedAt = nowIso(); save(); send(res, 200, { ok: true, item: prFull(e, x) });
  });
  route('POST', '/api/mobile/office/pricing/:id/delete', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canPricing(e)) return send(res, 403, NO_PRICING);
    const x = db().pricings.find(y => y.id === prm.id); if (!x) return send(res, 200, { ok: true });
    if (!canEditPricing(e, x)) return send(res, 403, { error: 'forbidden', message: 'يحذف التسعيرةَ من أعدّها أو مدير الإدارة المالية' });
    (db().pricingsTrash = db().pricingsTrash || []).push(Object.assign({}, x, { deletedBy: e.name, deletedAt: nowIso() }));
    db().pricings = db().pricings.filter(y => y !== x); save(); send(res, 200, { ok: true });
  });

  /* ---------------- محاضر الاجتماعات: يكتبها موظفو القسم ويعتمدها مدير القسم ---------------- */
  if (!Array.isArray(db().minutes)) db().minutes = [];
  function minReviewers(m) {
    const emp = db().employees.find(x => x.id === m.employeeId);
    const mgrRep = emp && isMgr(emp) && !isTop(emp);
    return staff().filter(x => x.id !== m.employeeId && (isTop(x) || (!mgrRep && isMgr(x) && inDept(x, m.dept))));
  }
  function canReviewMin(e, m) { return e.id !== m.employeeId && m.status === 'submitted' && minReviewers(m).some(x => x.id === e.id); }
  function canSeeMin(e, m) { return m.employeeId === e.id || isTop(e) || (inDept(e, m.dept) && (m.status === 'approved' || isMgr(e))); }
  function minView(m, e) { return Object.assign({}, m, { deptName: DEPT_NAME[m.dept] || m.unit || '', canEdit: m.employeeId === e.id && m.status !== 'approved', canReview: canReviewMin(e, m) }); }
  function nextMinNo(dept) {
    const y = new Date().getFullYear();
    return db().minutes.filter(m => m.dept === dept && String(m.date || '').startsWith(String(y))).reduce((a, m) => Math.max(a, Number(m.no) || 0), 0) + 1;
  }
  route('GET', '/api/mobile/office/minutes', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const scope = url.searchParams.get('scope') || 'dept';
    let list = db().minutes.filter(m => canSeeMin(e, m));
    if (scope === 'mine') list = list.filter(m => m.employeeId === e.id);
    if (scope === 'review') list = list.filter(m => canReviewMin(e, m));
    list = list.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.at).localeCompare(String(a.at))).slice(0, 400);
    send(res, 200, { minutes: list.map(m => minView(m, e)), pending: db().minutes.filter(m => canReviewMin(e, m)).length, myDept: deptOf(e), myDeptName: DEPT_NAME[deptOf(e)] || '' });
  });
  route('POST', '/api/mobile/office/minutes', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const dept = deptOf(e) && deptOf(e) !== 'top' ? deptOf(e) : (isTop(e) ? 'top' : '');
    if (!dept) return send(res, 403, { error: 'forbidden', message: 'لم تُحدَّد إدارتك في منظومة ERP — راجع مدير النظام' });
    const b = await readJson(req);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.date || ''))) return send(res, 400, { error: 'date', message: 'اختر تاريخ الاجتماع' });
    if (!clip(b.subject, 400).trim()) return send(res, 400, { error: 'subject', message: 'اكتب موضوع الاجتماع' });
    let m = b.id ? db().minutes.find(x => x.id === b.id) : null;
    if (b.id && !m) return send(res, 404, { error: 'not_found' });
    if (m && (m.employeeId !== e.id || m.status === 'approved')) return send(res, 403, { error: 'forbidden', message: 'لا يُعدَّل محضر معتمد' });
    const d = { date: b.date, timeFrom: clip(b.timeFrom, 8), timeTo: clip(b.timeTo, 8), place: clip(b.place, 160), chair: clip(b.chair, 200), secretary: clip(b.secretary, 120),
      attendees: lines(b.attendees, 60), subject: clip(b.subject, 400).trim(), topics: lines(b.topics, 40),
      decisions: (Array.isArray(b.decisions) ? b.decisions : []).slice(0, 40).map(x => ({ text: clip(x.text, 600).trim(), owner: clip(x.owner, 120), due: clip(x.due, 20) })).filter(x => x.text),
      notes: clip(b.notes, 3000) };
    if (!m) { m = Object.assign({ id: uid('MN'), no: nextMinNo(dept), dept, unit: e.department || '', employeeId: e.id, employeeName: e.name, files: [], createdAt: nowIso() }, d); db().minutes.push(m); }
    else Object.assign(m, d);
    m.status = 'submitted'; m.review = null; m.at = nowIso();
    notify(minReviewers(m), 'محضر اجتماع ' + m.no + ' — ' + (DEPT_NAME[dept] || ''), m.subject + ' · ' + e.name, e);
    save(); send(res, 200, { ok: true, minute: minView(m, e) });
  });
  route('POST', '/api/mobile/office/minutes/:id/review', async (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const m = db().minutes.find(x => x.id === prm.id); if (!m) return send(res, 404, { error: 'not_found' });
    if (!canReviewMin(e, m)) return send(res, 403, { error: 'forbidden', message: 'يعتمد المحضرَ مديرُ القسم' });
    const b = await readJson(req), dec = b.decision === 'approve' ? 'approved' : b.decision === 'return' ? 'returned' : '';
    if (!dec) return send(res, 400, { error: 'decision' });
    const note = clip(b.note, 1000).trim();
    if (dec === 'returned' && !note) return send(res, 400, { error: 'note', message: 'اكتب سبب الإعادة' });
    m.status = dec; m.review = { by: e.id, byName: e.name, at: nowIso(), note };
    notify([db().employees.find(x => x.id === m.employeeId)], (dec === 'approved' ? 'اعتُمد محضر الاجتماع ' : 'أُعيد محضر الاجتماع ') + m.no, m.subject + (note ? ' · ' + note : ''), e);
    save(); send(res, 200, { ok: true, minute: minView(m, e) });
  });
  route('POST', '/api/mobile/office/minutes/:id/delete', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const m = db().minutes.find(x => x.id === prm.id); if (!m) return send(res, 200, { ok: true });
    if (m.employeeId !== e.id || m.status === 'approved') return send(res, 403, { error: 'forbidden', message: 'لا يُحذف محضر معتمد' });
    db().minutes = db().minutes.filter(x => x.id !== m.id); save(); send(res, 200, { ok: true });
  });
  route('POST', '/api/mobile/office/minutes/:id/files', async (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const m = db().minutes.find(x => x.id === prm.id); if (!m) return send(res, 404, { error: 'not_found' });
    if (m.employeeId !== e.id || m.status === 'approved') return send(res, 403, { error: 'forbidden' });
    let body; try { body = await readBody(req); } catch (_) { return send(res, 413, { error: 'too_large' }); }
    const mp = parseMultipart(body, req.headers['content-type']);
    mp.files.slice(0, 20).forEach(f => { const s = storeFile(f, 'minutes'); m.files.push({ id: uid('F'), path: s.path, name: clip(f.filename, 160), type: s.type, size: s.size, at: nowIso() }); });
    save(); send(res, 200, { ok: true, minute: minView(m, e) });
  });
  route('GET', '/api/mobile/office/minutes/:id/files/:fid', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const m = db().minutes.find(x => x.id === prm.id); if (!m || !canSeeMin(e, m)) return send(res, 404, { error: 'not_found' });
    const f = (m.files || []).find(x => x.id === prm.fid); if (!f) return send(res, 404, { error: 'not_found' });
    return sendStored(req, res, f.path);
  });


  /* ---------------- إدارة الشؤون القانونية: مهام وتكليفات (2026-12-08) ----------------
     الإدارة العليا تُرسل التكليف: القسم (أعمال شهرية / سنوية)، درجة الأولوية، موضوع التكليف، الجهة أو الطرف المعني، الإجراء المتخذ، الموظف (المحامي).
     المحامي له الصلاحيات نفسها، ويضيف: سبب التأخير، تاريخ المتابعة، حالة العمل، الملاحظات، نواقص العمل. */
  route('GET', '/api/mobile/office/notices', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canNotice(e)) return send(res, 403, { error: 'forbidden', message: 'إرسال التبليغات للمخوَّلين فقط' });
    const list = db().notifications.filter(n => n.source === 'notice' && (canNoticeAdmin(e) || n.sentBy === e.id)).slice(-200).reverse().map(n => noticeView(n, e));
    const people = staff().map(x => ({ id: x.id, name: x.name, dept: deptOf(x), depts: deptsOf(x), unit: x.department || '', jobTitle: x.jobTitle || '' })).sort((a, b) => String(a.name).localeCompare(b.name, 'ar'));
    const depts = Object.keys(DEPT_NAME).filter(k => people.some(p => p.depts.includes(k))).map(k => ({ k, t: DEPT_NAME[k] }));
    send(res, 200, { notices: list, people, depts, admin: canNoticeAdmin(e), senders: canNoticeAdmin(e) ? noticeSenders() : undefined });
  });
  route('POST', '/api/mobile/office/notices', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canNotice(e)) return send(res, 403, { error: 'forbidden', message: 'إرسال التبليغات للمخوَّلين فقط' });
    const b = await readJson(req);
    const title = clip(b.title, 160).trim(), body = clip(b.body, 4000).trim();
    if (!title) return send(res, 400, { error: 'title', message: 'اكتب عنوان التبليغ' });
    const mode = ['all', 'depts', 'people'].includes(b.mode) ? b.mode : 'all';
    let codes = [], target = 'كل الموظفين';
    if (mode === 'depts') {
      const ds = (Array.isArray(b.depts) ? b.depts : []).filter(k => DEPT_NAME[k]);
      if (!ds.length) return send(res, 400, { error: 'depts', message: 'اختر إدارة واحدة على الأقل' });
      codes = staff().filter(x => ds.some(k => inDept(x, k))).map(x => String(x.code)); target = ds.map(k => DEPT_NAME[k]).join('، ');
    } else if (mode === 'people') {
      const ids = new Set(Array.isArray(b.ids) ? b.ids : []);
      const ps = staff().filter(x => ids.has(x.id));
      if (!ps.length) return send(res, 400, { error: 'people', message: 'اختر موظفاً واحداً على الأقل' });
      codes = ps.map(x => String(x.code)); target = ps.length <= 4 ? ps.map(x => x.name).join('، ') : ps.length + ' موظفين';
    }
    codes = [...new Set(codes.filter(c => c && c !== 'undefined'))];
    if (mode !== 'all' && !codes.length) return send(res, 400, { error: 'empty', message: 'لا يوجد موظفون بهذا الاختيار' });
    const n = { id: uid('N'), title, body, from: e.name, fromUnit: DEPT_NAME[deptOf(e)] || e.department || '', priority: b.priority === 'high' ? 'high' : 'normal',
      audience: mode === 'all' ? 'all' : 'codes', codes: mode === 'all' ? [] : codes, target, createdAt: nowIso(), active: true, reads: {}, source: 'notice', sentBy: e.id };
    db().notifications.push(n);
    if (db().notifications.length > 3000) db().notifications = db().notifications.slice(-3000);
    save(); send(res, 200, { ok: true, notice: noticeView(n, e) });
  });
  route('POST', '/api/mobile/office/notices/:id/stop', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const n = db().notifications.find(x => x.id === prm.id && x.source === 'notice');
    if (!n || !(canNoticeAdmin(e) || n.sentBy === e.id)) return send(res, 404, { error: 'not_found', message: 'التبليغ غير موجود' });
    n.active = false; n.updatedAt = nowIso(); save(); send(res, 200, { ok: true });
  });
  route('POST', '/api/mobile/office/notices/senders', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canNoticeAdmin(e)) return send(res, 403, { error: 'forbidden', message: 'للإدارة العليا ومدير النظام فقط' });
    const b = await readJson(req);
    db().noticeSenders = [...new Set((Array.isArray(b.senders) ? b.senders : []).map(x => String(x || '').trim().toLowerCase()).filter(Boolean))].slice(0, 50);
    save(); send(res, 200, { ok: true, senders: db().noticeSenders });
  });

  if (!Array.isArray(db().legalTasks)) db().legalTasks = [];
  const LEG_PRI = ['عادي', 'مهم', 'عاجل', 'عاجل جداً'];
  const LEG_ST = ['جديد', 'قيد التنفيذ', 'بانتظار طرف آخر', 'متأخر', 'مكتمل', 'معلّق'];
  function canLegal(e) { return !!e && (isTop(e) || inDept(e, 'leg')); }
  function lawyers() { return staff().filter(x => inDept(x, 'leg')); }
  function legView(t, e) { return Object.assign({}, t, { canEdit: canLegal(e), canDelete: isTop(e) || t.createdBy === e.id, mine: t.assigneeId === e.id }); }
  function nextLegNo() { const y = new Date().getFullYear(); const n = db().legalTasks.filter(t => String(t.no || '').startsWith('LEG-' + y)).length + 1; return 'LEG-' + y + '-' + String(n).padStart(4, '0'); }
  route('GET', '/api/mobile/office/legal', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canLegal(e)) return send(res, 403, { error: 'forbidden', message: 'مهام الشؤون القانونية للإدارة العليا وموظفي إدارة الشؤون القانونية' });
    const sec = url.searchParams.get('section');
    let list = db().legalTasks.filter(t => !sec || t.section === sec);
    list = list.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    send(res, 200, { tasks: list.map(t => legView(t, e)), lawyers: lawyers().map(x => ({ id: x.id, name: x.name })), priorities: LEG_PRI, statuses: LEG_ST, isTop: isTop(e) });
  });
  route('POST', '/api/mobile/office/legal', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canLegal(e)) return send(res, 403, { error: 'forbidden', message: 'ليست لديك صلاحية على مهام الشؤون القانونية' });
    const b = await readJson(req);
    let t = b.id ? db().legalTasks.find(x => x.id === b.id) : null;
    if (b.id && !t) return send(res, 404, { error: 'not_found' });
    const subject = clip(b.subject, 400).trim();
    if (!subject) return send(res, 400, { error: 'subject', message: 'اكتب موضوع التكليف' });
    const section = b.section === 'annual' ? 'annual' : 'monthly';
    const asg = b.assigneeId ? db().employees.find(x => x.id === b.assigneeId) : null;
    const d = { section, priority: LEG_PRI.includes(b.priority) ? b.priority : 'عادي', subject, party: clip(b.party, 300), action: clip(b.action, 3000),
      assigneeId: asg ? asg.id : '', assigneeName: asg ? asg.name : '', dueDate: clip(b.dueDate, 10),
      delayReason: clip(b.delayReason, 2000), followDate: clip(b.followDate, 10), status: LEG_ST.includes(b.status) ? b.status : 'جديد', notes: clip(b.notes, 3000), missing: clip(b.missing, 2000) };
    const before = t ? { assigneeId: t.assigneeId, status: t.status } : null;
    if (!t) { t = Object.assign({ id: uid('LG'), no: nextLegNo(), createdBy: e.id, createdByName: e.name, createdAt: nowIso(), files: [], history: [] }, d); db().legalTasks.push(t); t.history.push({ at: nowIso(), by: e.name, action: 'إنشاء التكليف' }); }
    else { Object.assign(t, d); t.history = (t.history || []).concat([{ at: nowIso(), by: e.name, action: before.status !== t.status ? 'تغيير الحالة إلى «' + t.status + '»' : 'تحديث' }]).slice(-100); }
    t.updatedAt = nowIso(); t.updatedBy = e.name;
    if (asg && (!before || before.assigneeId !== asg.id) && asg.id !== e.id) notify([asg], 'تكليف قانوني ' + t.no + ' (' + t.priority + ')', t.subject + (t.party ? ' · ' + t.party : ''), e);
    if (before && before.status !== t.status && t.createdBy !== e.id) notify([db().employees.find(x => x.id === t.createdBy)].filter(Boolean), 'تحديث التكليف ' + t.no + ': ' + t.status, t.subject, e);
    save(); send(res, 200, { ok: true, task: legView(t, e) });
  });
  route('POST', '/api/mobile/office/legal/:id/delete', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const t = db().legalTasks.find(x => x.id === prm.id); if (!t) return send(res, 200, { ok: true });
    if (!(isTop(e) || t.createdBy === e.id)) return send(res, 403, { error: 'forbidden', message: 'يحذف التكليفَ منشئُه أو الإدارة العليا' });
    db().legalTasks = db().legalTasks.filter(x => x.id !== t.id); save(); send(res, 200, { ok: true });
  });
  route('POST', '/api/mobile/office/legal/:id/files', async (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const t = db().legalTasks.find(x => x.id === prm.id); if (!t) return send(res, 404, { error: 'not_found' });
    if (!canLegal(e)) return send(res, 403, { error: 'forbidden' });
    let body; try { body = await readBody(req); } catch (_) { return send(res, 413, { error: 'too_large' }); }
    const mp = parseMultipart(body, req.headers['content-type']);
    mp.files.slice(0, 20).forEach(f => { const st = storeFile(f, 'legal'); (t.files = t.files || []).push({ id: uid('F'), path: st.path, name: clip(f.filename, 160), type: st.type, size: st.size, by: e.name, at: nowIso() }); });
    save(); send(res, 200, { ok: true, task: legView(t, e) });
  });
  route('GET', '/api/mobile/office/legal/:id/files/:fid', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const t = db().legalTasks.find(x => x.id === prm.id); if (!t || !canLegal(e)) return send(res, 404, { error: 'not_found' });
    const f = (t.files || []).find(x => x.id === prm.fid); if (!f) return send(res, 404, { error: 'not_found' });
    return sendStored(req, res, f.path);
  });

  /* ---------------- تقرير التسويق الشهري (لقسم المبيعات والتسويق) ---------------- */
  if (!Array.isArray(db().marketing)) db().marketing = [];
  function canMkt(e) { return !!e && (isTop(e) || inDept(e, 'sales')); }
  function mktReviewers(x) {
    const emp = db().employees.find(y => y.id === x.employeeId);
    const mgrRep = emp && isMgr(emp) && !isTop(emp);
    return staff().filter(y => y.id !== x.employeeId && (isTop(y) || (!mgrRep && isMgr(y) && inDept(y, 'sales'))));
  }
  function canReviewMkt(e, x) { return e.id !== x.employeeId && x.status === 'submitted' && mktReviewers(x).some(y => y.id === e.id); }
  function canSeeMkt(e, x) { return x.employeeId === e.id || isTop(e) || (inDept(e, 'sales') && (x.status === 'approved' || isMgr(e))); }
  function mktView(x, e) { return Object.assign({}, x, { canEdit: x.employeeId === e.id && x.status !== 'approved', canReview: canReviewMkt(e, x) }); }
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[,،\s]/g, '')); return isNaN(n) ? '' : n; };
  function mktProjectStats(month) {
    const inM = s => String(s || '').slice(0, 7) === month;
    const ps = db().projects || [];
    const byType = {};
    ps.filter(p => inM(p.createdAt)).forEach(p => { byType[p.type || 'غير محدد'] = (byType[p.type || 'غير محدد'] || 0) + 1; });
    let approved = 0, rejected = 0, done = 0;
    ps.forEach(p => (p.log || []).forEach(l => { if (!inM(l.at)) return; if (l.from === 'approval' && l.to === 'execution') approved++; if (l.from === 'approval' && l.to === 'cancelled') rejected++; if (l.to === 'done') done++; }));
    return { newProjects: ps.filter(p => inM(p.createdAt)).length, byType, approved, rejected, done };
  }
  route('GET', '/api/mobile/office/marketing', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canMkt(e)) return send(res, 403, { error: 'forbidden', message: 'تقرير التسويق الشهري لقسم المبيعات والتسويق' });
    const scope = url.searchParams.get('scope') || 'all';
    let list = db().marketing.filter(x => canSeeMkt(e, x));
    if (scope === 'mine') list = list.filter(x => x.employeeId === e.id);
    if (scope === 'review') list = list.filter(x => canReviewMkt(e, x));
    list = list.slice().sort((a, b) => String(b.month).localeCompare(String(a.month)) || String(b.at).localeCompare(String(a.at))).slice(0, 300);
    send(res, 200, { items: list.map(x => mktView(x, e)), pending: db().marketing.filter(x => canReviewMkt(e, x)).length });
  });
  route('GET', '/api/mobile/office/marketing/stats', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canMkt(e)) return send(res, 403, { error: 'forbidden' });
    const m = String(url.searchParams.get('month') || ''); if (!/^\d{4}-\d{2}$/.test(m)) return send(res, 400, { error: 'month' });
    send(res, 200, mktProjectStats(m));
  });
  route('POST', '/api/mobile/office/marketing', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canMkt(e)) return send(res, 403, { error: 'forbidden', message: 'تقرير التسويق الشهري لقسم المبيعات والتسويق' });
    const b = await readJson(req);
    if (!/^\d{4}-\d{2}$/.test(String(b.month || ''))) return send(res, 400, { error: 'month', message: 'اختر شهر التقرير' });
    let x = b.id ? db().marketing.find(y => y.id === b.id) : null;
    if (b.id && !x) return send(res, 404, { error: 'not_found' });
    if (x && (x.employeeId !== e.id || x.status === 'approved')) return send(res, 403, { error: 'forbidden', message: 'لا يُعدَّل تقرير معتمد' });
    const rows = (a, keys, n) => (Array.isArray(a) ? a : []).slice(0, n || 30).map(r => Object.fromEntries(keys.map(k => [k, clip((r || {})[k], 300).trim()]))).filter(r => r[keys[0]]);
    const f = b.funnel || {};
    const d = {
      month: b.month,
      campaigns: rows(b.campaigns, ['name', 'channel', 'period', 'budget', 'spent', 'leads', 'result'], 30),
      social: rows(b.social, ['platform', 'followers', 'newFollowers', 'posts', 'reach', 'engagement', 'messages'], 15),
      funnel: Object.fromEntries(['leads', 'calls', 'visits', 'quotes', 'deals', 'salesValue', 'newCustomers'].map(k => [k, clip(f[k], 40).trim()])),
      events: lines(b.events, 20), achievements: clip(b.achievements, 4000), competitors: clip(b.competitors, 3000),
      challenges: clip(b.challenges, 3000), nextPlan: lines(b.nextPlan, 20), nextBudget: clip(b.nextBudget, 200), notes: clip(b.notes, 2000)
    };
    if (!x) { x = Object.assign({ id: uid('MK'), employeeId: e.id, employeeName: e.name, unit: e.department || '', files: [], createdAt: nowIso() }, d); db().marketing.push(x); }
    else Object.assign(x, d);
    const spent = x.campaigns.reduce((a, c) => a + (Number(num(c.spent)) || 0), 0);
    x.totals = { campaigns: x.campaigns.length, spent, leads: x.campaigns.reduce((a, c) => a + (Number(num(c.leads)) || 0), 0) };
    x.status = 'submitted'; x.review = null; x.at = nowIso();
    notify(mktReviewers(x), 'تقرير التسويق الشهري ' + x.month + ' — ' + e.name, x.campaigns.length + ' حملات', e);
    save(); send(res, 200, { ok: true, item: mktView(x, e) });
  });
  route('POST', '/api/mobile/office/marketing/:id/review', async (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const x = db().marketing.find(y => y.id === prm.id); if (!x) return send(res, 404, { error: 'not_found' });
    if (!canReviewMkt(e, x)) return send(res, 403, { error: 'forbidden', message: 'يعتمد التقريرَ مديرُ المبيعات والتسويق' });
    const b = await readJson(req), dec = b.decision === 'approve' ? 'approved' : b.decision === 'return' ? 'returned' : '';
    if (!dec) return send(res, 400, { error: 'decision' });
    const note = clip(b.note, 1000).trim();
    if (dec === 'returned' && !note) return send(res, 400, { error: 'note', message: 'اكتب سبب الإعادة' });
    x.status = dec; x.review = { by: e.id, byName: e.name, at: nowIso(), note };
    notify([db().employees.find(y => y.id === x.employeeId)], (dec === 'approved' ? 'اعتُمد' : 'أُعيد') + ' تقرير التسويق الشهري ' + x.month, note, e);
    save(); send(res, 200, { ok: true, item: mktView(x, e) });
  });
  route('POST', '/api/mobile/office/marketing/:id/delete', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const x = db().marketing.find(y => y.id === prm.id); if (!x) return send(res, 200, { ok: true });
    if (x.employeeId !== e.id || x.status === 'approved') return send(res, 403, { error: 'forbidden', message: 'لا يُحذف تقرير معتمد' });
    db().marketing = db().marketing.filter(y => y.id !== x.id); save(); send(res, 200, { ok: true });
  });
  route('POST', '/api/mobile/office/marketing/:id/files', async (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const x = db().marketing.find(y => y.id === prm.id); if (!x) return send(res, 404, { error: 'not_found' });
    if (x.employeeId !== e.id || x.status === 'approved') return send(res, 403, { error: 'forbidden' });
    let body; try { body = await readBody(req); } catch (_) { return send(res, 413, { error: 'too_large' }); }
    const mp = parseMultipart(body, req.headers['content-type']);
    mp.files.slice(0, 20).forEach(f => { const s = storeFile(f, 'marketing'); x.files.push({ id: uid('F'), path: s.path, name: clip(f.filename, 160), type: s.type, size: s.size, at: nowIso() }); });
    save(); send(res, 200, { ok: true, item: mktView(x, e) });
  });
  route('GET', '/api/mobile/office/marketing/:id/files/:fid', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const x = db().marketing.find(y => y.id === prm.id); if (!x || !canSeeMkt(e, x)) return send(res, 404, { error: 'not_found' });
    const f = (x.files || []).find(y => y.id === prm.fid); if (!f) return send(res, 404, { error: 'not_found' });
    return sendStored(req, res, f.path);
  });


  /* ---------------- الكتب الرسمية: التوقيع والختم الإلكتروني، ونسخ الكتاب إلى الأقسام (طلب 2026-11-30) ----------------
     - لكل موظف توقيع إلكتروني (صورة يرسمها أو يرفعها مرة واحدة)، ويوقّع به الكتاب؛ يُحفظ مع التوقيع رمز تحقق ونسخة من الصورة.
     - ختم الشركة: صورة يرفعها مدير النظام/الإدارة العليا/مدير الشؤون الإدارية، وإلا يُرسم ختم افتراضي في الطباعة.
     - «نسخة منه إلى»: تُختار الأقسام من الهيكل، وعند صدور الكتاب تصل نسخة إلى كل قسم مذكور (إشعار + «الكتب الواردة للقسم»). */
  if (!db().esign || typeof db().esign !== 'object') db().esign = {};
  ['sigs', 'letters', 'dstamps'].forEach(k => { if (!db().esign[k] || typeof db().esign[k] !== 'object') db().esign[k] = {}; });
  if (!Array.isArray(db().letterCopies)) db().letterCopies = [];
  const ES = () => db().esign;
  const nodeCrypto = require('crypto');
  const IMG_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  const okImg = v => typeof v === 'string' && v.length <= 300000 && IMG_RE.test(v);
  function canStampAdmin(e) { return !!e && (isTop(e) || isSysAdmin(e) || (isMgr(e) && inDept(e, 'adm'))); }
  const normName = v => String(v || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^(م|د|أ|ا|السيد|المهندس|الدكتور)\.?\s+/, '').replace(/\s+/g, ' ').trim();
  function letterView(id) {
    const L = ES().letters[id] || { signs: [] };
    return { signs: (L.signs || []).map(x => Object.assign({}, x)), stamp: (ES().stamp || {}).img || null,
      copies: db().letterCopies.filter(c => c.letterId === id).map(c => ({ unitName: c.unitName, sentAt: c.sentAt, recipients: c.recipients || 0, byName: c.byName })),
      archivedAt: L.archivedAt || '', archivedBy: L.archivedBy || '', archiveHow: L.archiveHow || '', archiveError: L.archiveError || '' };
  }
  route('GET', '/api/mobile/office/esign/me', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const g = ES().sigs[e.id] || {};
    const dk = deptOf(e), ds = ES().dstamps[dk] || {};
    send(res, 200, { sig: g.img || null, sigAt: g.at || '', auto: g.auto !== false, stamp: (ES().stamp || {}).img || null, stampAt: (ES().stamp || {}).at || '', canStamp: canStampAdmin(e), name: e.name, title: e.jobTitle || '',
      isMgr: isMgr(e), isTop: isTop(e), dept: dk, deptName: DEPT_NAME[dk] || '', dstamp: ds.img || null, dstampAt: ds.at || '',
      dstamps: isTop(e) ? Object.keys(ES().dstamps).reduce((o, k) => { o[k] = { name: DEPT_NAME[k] || k, at: ES().dstamps[k].at, by: ES().dstamps[k].by }; return o; }, {}) : undefined });
  });
  route('POST', '/api/mobile/office/esign/me', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    let b; try { b = await readJson(req); } catch (_) { return send(res, 413, { error: 'too_large', message: 'الصورة كبيرة جداً' }); }
    const g = ES().sigs[e.id] = ES().sigs[e.id] || {};
    if ('img' in b) {
      if (b.img === null) { delete g.img; g.at = nowIso(); }
      else if (!okImg(b.img)) return send(res, 400, { error: 'img', message: 'صورة التوقيع غير صالحة أو كبيرة جداً' });
      else { g.img = b.img; g.at = nowIso(); }
    }
    if ('auto' in b) g.auto = b.auto !== false;
    g.name = e.name; save(); send(res, 200, { ok: true });
  });
  route('POST', '/api/mobile/office/esign/stamp', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canStampAdmin(e)) return send(res, 403, { error: 'forbidden', message: 'ختم الشركة يغيّره مدير النظام أو الإدارة العليا أو مدير الشؤون الإدارية' });
    let b; try { b = await readJson(req); } catch (_) { return send(res, 413, { error: 'too_large', message: 'الصورة كبيرة جداً' }); }
    if (b.img === null) ES().stamp = null;
    else if (!okImg(b.img)) return send(res, 400, { error: 'img', message: 'صورة الختم غير صالحة أو كبيرة جداً' });
    else ES().stamp = { img: b.img, at: nowIso(), by: e.name };
    save(); send(res, 200, { ok: true });
  });
  // ختم الإدارة: لكل إدارة ختم إلكتروني يرفعه مديرها (أو الإدارة العليا لأي إدارة)، ويُطبع مع توقيع المدير على الكتاب بعد اعتماده
  route('POST', '/api/mobile/office/esign/dstamp', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    let b; try { b = await readJson(req); } catch (_) { return send(res, 413, { error: 'too_large', message: 'الصورة كبيرة جداً' }); }
    const dk = (b.dept && DEPT_NAME[b.dept] && (isTop(e) || deptsOf(e).includes(b.dept))) ? b.dept : deptOf(e);
    if (!isMgr(e) || !(isTop(e) || deptsOf(e).includes(dk))) return send(res, 403, { error: 'forbidden', message: 'ختم الإدارة يرفعه مدير الإدارة' });
    if (b.img === null) delete ES().dstamps[dk];
    else if (!okImg(b.img)) return send(res, 400, { error: 'img', message: 'صورة الختم غير صالحة أو كبيرة جداً' });
    else ES().dstamps[dk] = { img: b.img, at: nowIso(), by: e.name };
    save(); send(res, 200, { ok: true, dept: dk });
  });
  route('GET', '/api/mobile/office/esign/letters/:id', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const LL = ES().letters[prm.id] || {};
    send(res, 200, Object.assign(letterView(prm.id), { mine: !!(LL.signs || []).find(x => x.empId === e.id), optedOut: !!(LL.optOut || {})[e.id] }));
  });
  route('POST', '/api/mobile/office/esign/letters/:id/sign', async (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const g = ES().sigs[e.id] || {};
    if (!g.img) return send(res, 400, { error: 'nosig', message: 'احفظ توقيعك الإلكتروني أولاً' });
    const b = await readJson(req), id = clip(prm.id, 80);
    const L = ES().letters[id] = ES().letters[id] || { signs: [] };
    const at = nowIso(), number = clip(b.number, 60), subject = clip(b.subject, 300), date = clip(b.date, 20);
    const code = nodeCrypto.createHash('sha256').update([id, number, subject, date, e.id, at].join('|')).digest('hex').slice(0, 10).toUpperCase();
    const prev = (L.signs || []).find(x => x.empId === e.id) || {};
    const sg = { empId: e.id, name: e.name, title: clip(b.title, 120) || e.jobTitle || '', at, img: g.img, code, number, subject, auto: !!b.auto };
    // توقيع المدير مع ختم إدارته (بعد الاعتماد)؛ إعادة التوقيع التلقائية تُبقي الختم إن كان موجوداً
    const wantStamp = 'stamp' in b ? !!b.stamp : !!prev.stampKey;
    if (wantStamp && isMgr(e)) {
      const dk = (b.dept && DEPT_NAME[b.dept] && (isTop(e) || deptsOf(e).includes(b.dept))) ? b.dept : (prev.stampKey || deptOf(e));
      Object.assign(sg, { stampKey: dk, stampDept: DEPT_NAME[dk] || '', stampImg: (ES().dstamps[dk] || {}).img || null, mgr: true });
    }
    L.signs = (L.signs || []).filter(x => x.empId !== e.id).concat([sg]);
    if (L.optOut) delete L.optOut[e.id];
    L.updatedAt = at; save();
    send(res, 200, Object.assign(letterView(id), { mine: true }));
  });
  route('POST', '/api/mobile/office/esign/letters/:id/unsign', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const L = ES().letters[prm.id] = ES().letters[prm.id] || { signs: [] };
    L.signs = (L.signs || []).filter(x => x.empId !== e.id); (L.optOut = L.optOut || {})[e.id] = true; save();
    send(res, 200, Object.assign(letterView(prm.id), { mine: false, optedOut: true }));
  });

  // أرشفة الكتاب المعتمد: حجز (حتى لا يؤرشفه جهازان معاً) ثم تسجيل الإتمام
  route('POST', '/api/mobile/office/esign/letters/:id/archive-claim', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const L = ES().letters[prm.id] = ES().letters[prm.id] || { signs: [] };
    if (L.archivedAt) return send(res, 200, { ok: false, done: true, archivedAt: L.archivedAt });
    if (L.archiveClaim && Date.now() - Date.parse(L.archiveClaim.at) < 3 * 60e3 && L.archiveClaim.by !== e.id) return send(res, 200, { ok: false, busy: true });
    L.archiveClaim = { by: e.id, at: nowIso() }; save(); send(res, 200, { ok: true });
  });
  route('POST', '/api/mobile/office/esign/letters/:id/archived', async (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const b = await readJson(req), L = ES().letters[prm.id] = ES().letters[prm.id] || { signs: [] };
    if (b.failed) { delete L.archiveClaim; L.archiveError = clip(b.failed, 300); save(); return send(res, 200, { ok: true }); }
    L.archivedAt = nowIso(); L.archivedBy = e.name; L.archiveHow = clip(b.how, 40); L.archiveNumber = clip(b.number, 60); delete L.archiveClaim; delete L.archiveError;
    save(); send(res, 200, { ok: true, archivedAt: L.archivedAt });
  });
  // تحويل الكتاب (HTML على ورق الشركة) إلى PDF بمتصفح Edge/Chrome الموجود على الحاسبة الأم
  const BROWSERS = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'];
  const PDF_CSP = local => "default-src 'none'; script-src 'none'; object-src 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; form-action 'none'; " +
    "img-src data: blob: " + local + " https:; style-src 'unsafe-inline' " + local + " https:; font-src data: " + local + " https:";
  // كل طلب يشغّل متصفحاً كاملاً (~200MB): حدّ أقصى للتحويلات المتزامنة حتى لا تُستنزف ذاكرة الحاسبة الأم
  const PDF_MAX = 3; let pdfBusy = 0;
  route('POST', '/api/mobile/office/esign/pdf', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const b = await readJson(req); let html = String(b.html || '');
    if (!html || html.length > 8e6) return send(res, 400, { error: 'html' });
    if (pdfBusy >= PDF_MAX) return send(res, 503, { error: 'busy', message: 'الخادم يُنشئ ملفات PDF أخرى الآن — حاول بعد لحظات' }, { 'Retry-After': '5' });
    const exe = BROWSERS.find(x => { try { return fs.existsSync(x); } catch (_) { return false; } });
    if (!exe) return send(res, 501, { error: 'no_browser', message: 'لا يوجد متصفح على الخادم لإنشاء PDF' });
    const local = 'http://127.0.0.1:' + (req.socket.localPort || 8780);
    html = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<base href="[^"]*">/i, '<base href="' + local + '/">').replace(/https?:\/\/[^/"'\s)]+\/(ext|app)\//g, local + '/$1/')
      .replace('</head>', '<style>.toolbar{display:none!important}body{background:#fff!important}.sheet{box-shadow:none!important;margin:0 auto!important}</style></head>');
    // الصفحة تُفتح من file:// على الحاسبة الأم: يُمنع أي إطار أو كائن أو سكربت أو رابط file:// حتى لا تُقرأ ملفات الخادم
    // (سياسة CSP أولاً في المستند فتنطبق على كل ما بعدها، مع حذف الوسوم الخطرة احتياطاً)
    html = html.replace(/<\s*\/?\s*(iframe|frame|frameset|object|embed|applet|portal|meta|link\b[^>]*\brel\s*=\s*["']?import)[^>]*>/gi, '').replace(/<!doctype[^>]*>/i, '');
    html = '<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + PDF_CSP(local) + '">' + html;
    const os = require('os'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ne-pdf-')), hf = path.join(dir, 'l.html'), pf = path.join(dir, 'l.pdf');
    fs.writeFileSync(hf, html, 'utf8');
    const cp = require('child_process');
    const args = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-pdf-header-footer', '--run-all-compositor-stages-before-draw', '--virtual-time-budget=4000', '--user-data-dir=' + path.join(dir, 'p'), '--print-to-pdf=' + pf, 'file:///' + hf.replace(/\\/g, '/')];
    if (process.platform !== 'win32') args.unshift('--no-sandbox');
    pdfBusy++;
    cp.execFile(exe, args, { timeout: 45000, windowsHide: true }, () => {
      pdfBusy--;
      let buf = null; try { buf = fs.readFileSync(pf); } catch (_) {}
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
      if (!buf || buf.length < 500) return send(res, 500, { error: 'pdf_failed', message: 'تعذّر إنشاء PDF' });
      res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': buf.length, 'Cache-Control': 'no-store' }); res.end(buf);
    });
  });
  // التحقق العام من توقيع (برمزه)
  route('GET', '/api/mobile/office/esign/verify', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const c = String(url.searchParams.get('code') || '').trim().toUpperCase(); let hit = null;
    Object.entries(ES().letters).forEach(([id, L]) => (L.signs || []).forEach(x => { if (x.code === c) hit = { letterId: id, name: x.name, title: x.title, at: x.at, number: x.number, subject: x.subject }; }));
    send(res, hit ? 200 : 404, hit || { error: 'not_found', message: 'رمز التوقيع غير موجود' });
  });
  /* ===== تنسيق نص الكتاب الرسمي (2026-12-16): يُحفظ HTML منقّح مربوطاً ببصمة النص العادي المحفوظ في ERP ===== */
  if (!db().richBodies || typeof db().richBodies !== 'object') db().richBodies = {};
  const richNorm = s => String(s || '').replace(/\r/g, '').replace(/ /g, ' ').split('\n').map(x => x.replace(/\s+$/, '')).join('\n').replace(/^\n+|\n+$/g, '');
  function richHash(s) {
    s = richNorm(s); let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return ('00000000' + (h2 >>> 0).toString(16)).slice(-8) + ('00000000' + (h1 >>> 0).toString(16)).slice(-8);
  }
  route('POST', '/api/mobile/office/esign/rich', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    let b; try { b = await readJson(req); } catch (_) { return send(res, 413, { error: 'too_large' }); }
    const text = richNorm(String(b.text || '').slice(0, 60000)); let html = String(b.html || '');
    if (!text || html.length > 300000) return send(res, 400, { error: 'bad_request' });
    const h = richHash(text); if (String(b.hash || '') !== h) return send(res, 400, { error: 'hash' });
    // تنقية بقائمة سماح (sanitize.js) بدل حذف الأنماط الخطرة بالتعابير النمطية (كان يمكن تجاوزه مثل <svg/onload=…>)
    html = sanitizeRich(html);
    db().richBodies[h] = { text, html, at: nowIso(), by: e.name };
    const keys = Object.keys(db().richBodies); if (keys.length > 5000) keys.sort((a, c) => String(db().richBodies[a].at).localeCompare(String(db().richBodies[c].at))).slice(0, keys.length - 5000).forEach(k => delete db().richBodies[k]);
    save(); send(res, 200, { ok: true, hash: h });
  });
  route('GET', '/api/mobile/office/esign/rich/:hash', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const r = db().richBodies[String(prm.hash || '')]; if (!r) return send(res, 404, { error: 'not_found' });
    send(res, 200, { text: r.text, html: sanitizeRich(r.html) });
  });
  /* ===== التحقق العام من الكتب الصادرة برمز QR — 2026-12-16 =====
     الرمز المطبوع على الكتاب يحمل رابط /app/tools/verify.html?n=<العدد>&c=<رمز التحقق>.
     - التسجيل: عند طباعة كتاب صادر يرسل الجسر رقمه ورمزه مع رمز دخول الموظف في ERP (X-ERP-Auth)،
       فتتحقق البوابة بنفسها من ERP (/api/correspondence/verify) وتحفظ نتيجة ERP فقط (لا تُحفظ رموز الدخول).
     - الصفحة العامة: تطابق الرقم والرمز وتعرض الحالة والعدد والتاريخ والموضوع والإدارة ومن اعتمده، بلا نص الكتاب ولا مرفقاته. */
  if (!db().letterReg || typeof db().letterReg !== 'object') db().letterReg = {};
  const http = require('http');
  function erpVerify(port, token, q) {
    return new Promise(resolve => {
      const r = http.request({ host: '127.0.0.1', port, method: 'GET', path: '/api/correspondence/verify?q=' + encodeURIComponent(q), headers: { Accept: 'application/json', Authorization: 'Bearer ' + token }, timeout: 20000 }, rs => {
        const ch = []; rs.on('data', c => ch.push(c)); rs.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(ch).toString('utf8')); } catch (_) {} resolve({ status: rs.statusCode, json: j }); });
      });
      r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', () => resolve({ status: 0, json: null })); r.end();
    });
  }
  route('POST', '/api/mobile/office/esign/letter-reg', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const b = await readJson(req), number = clip(b.number, 60).trim(), code = clip(b.code, 40).trim();
    const token = String(req.headers['x-erp-auth'] || '').trim();
    if (!number || !code || !token || token.length > 4000) return send(res, 400, { error: 'bad_request' });
    const v = await erpVerify(req.socket.localPort || 8780, token, number + ' ' + code);
    const j = v.json || {};
    if (v.status !== 200 || !/^(valid|cancelled)$/.test(String(j.outcome || ''))) return send(res, 200, { ok: false, outcome: j.outcome || ('erp_' + v.status) });
    const key = number.toUpperCase();
    db().letterReg[key] = { number: clip(j.number || number, 60), code: code.toUpperCase(), outcome: j.outcome, subject: clip(j.subject, 300), dept: clip(j.dept, 160),
      date: clip(j.date, 20), issuedBy: clip(j.issuedBy, 160), issuedAt: clip(j.issuedAt, 40), cancelReason: clip(j.cancelReason, 300), regAt: nowIso(), regBy: e.name };
    save(); send(res, 200, { ok: true, outcome: j.outcome });
  });
  const vHits = new Map();
  route('GET', '/api/mobile/office/verify-letter', (req, res, url) => {
    const ip = String(req.headers['cf-connecting-ip'] || req.socket.remoteAddress || ''), now = Date.now();
    const h = (vHits.get(ip) || []).filter(t => now - t < 60e3); h.push(now); vHits.set(ip, h);
    if (vHits.size > 5000) vHits.clear();
    if (h.length > 30) return send(res, 429, { outcome: 'busy', message: 'محاولات كثيرة، حاول بعد دقيقة' });
    const n = String(url.searchParams.get('n') || '').trim().toUpperCase().slice(0, 60), c = String(url.searchParams.get('c') || '').trim().toUpperCase().slice(0, 40);
    if (!n) return send(res, 400, { outcome: 'bad_request' });
    const r = db().letterReg[n];
    if (!r) return send(res, 200, { outcome: 'not_found', number: n });
    if (!c || c.replace(/[\s-]/g, '') !== String(r.code).replace(/[\s-]/g, '')) return send(res, 200, { outcome: 'mismatch', number: r.number });
    send(res, 200, { outcome: r.outcome, number: r.number, date: r.date, subject: r.subject, dept: r.dept, issuedBy: r.issuedBy, issuedAt: r.issuedAt, cancelReason: r.cancelReason || '', pdf: !!(r.outcome === 'valid' && letterPdf(n)) });
  });
  /* تحميل النسخة الرسمية PDF من صفحة التحقق (2026-12-16): بلا دخول، لكن فقط لمن يحمل العدد ورمز التحقق المطبوعين على الكتاب،
     وللكتب السارية (غير الملغاة)، ومن النسخة المؤرشفة في البوابة (الأرشيف العام) */
  function letterPdf(n) {
    const it = db().arc && db().arc.items && db().arc.items['L:' + n]; if (!it) return null;
    const f = (it.files || []).find(x => x.src === 'arc' && x.path && /\.pdf$/i.test(x.path)); if (!f) return null;
    const fp = path.normalize(path.join(MEDIA, f.path)); if (!inside(MEDIA, fp)) return null;
    try { return fs.statSync(fp).isFile() ? fp : null; } catch (_) { return null; }
  }
  route('GET', '/api/mobile/office/verify-letter-pdf', (req, res, url) => {
    const ip = String(req.headers['cf-connecting-ip'] || req.socket.remoteAddress || ''), now = Date.now();
    const h = (vHits.get(ip) || []).filter(t => now - t < 60e3); h.push(now); vHits.set(ip, h);
    if (h.length > 30) return send(res, 429, { error: 'busy', message: 'محاولات كثيرة، حاول بعد دقيقة' });
    const n = String(url.searchParams.get('n') || '').trim().toUpperCase().slice(0, 60), c = String(url.searchParams.get('c') || '').trim().toUpperCase().slice(0, 40);
    const r = n && db().letterReg[n];
    if (!r || !c || c.replace(/[\s-]/g, '') !== String(r.code).replace(/[\s-]/g, '') || r.outcome !== 'valid') return send(res, 404, { error: 'not_found', message: 'لا توجد نسخة متاحة لهذا الكتاب' });
    const fp = letterPdf(n); if (!fp) return send(res, 404, { error: 'not_found', message: 'النسخة الرسمية PDF غير متوفرة بعد لهذا الكتاب' });
    const st = fs.statSync(fp), nm = 'كتاب ' + String(r.number).replace(/[\\/:*?"<>|\r\n]/g, '-') + '.pdf';
    res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': st.size, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex',
      'Content-Disposition': "attachment; filename=\"letter.pdf\"; filename*=UTF-8''" + encodeURIComponent(nm), 'X-Content-Type-Options': 'nosniff' });
    pipeFile(fp, res);
  });
  // خط Dubai لصفحة التحقق العامة، من خطوط ويندوز المثبّتة على الحاسبة الأم
  const PUB_FONTS = { regular: 'DUBAI-REGULAR.TTF', medium: 'DUBAI-MEDIUM.TTF', bold: 'DUBAI-BOLD.TTF' };
  route('GET', '/api/mobile/office/pub-font/:w', (req, res, url, prm) => {
    const f = PUB_FONTS[String(prm.w || '').toLowerCase()]; if (!f) return send(res, 404, {});
    const fp = path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts', f);
    fs.stat(fp, (err, st) => {
      if (err || !st.isFile()) return send(res, 404, {});
      res.writeHead(200, { 'Content-Type': 'font/ttf', 'Content-Length': st.size, 'Cache-Control': 'public, max-age=604800', 'Access-Control-Allow-Origin': '*' });
      pipeFile(fp, res);
    });
  });
  // توزيع نسخ الكتاب المعتمد على الأقسام المذكورة في «نسخة منه إلى»
  route('POST', '/api/mobile/office/esign/letters/:id/distribute', async (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const b = await readJson(req), L = b.letter || {};
    if (L.status !== 'issued' || !L.number) return send(res, 400, { error: 'not_issued', message: 'تُرسل النسخ بعد اعتماد الكتاب وصدور رقمه' });
    const snap = { id: clip(prm.id, 80), number: clip(L.number, 60), date: clip(L.date, 20), subject: clip(L.subject, 400), body: clip(L.body, 20000), type: clip(L.type, 80),
      direction: clip(L.direction, 12), toParty: clip(L.toParty, 600), fromParty: clip(L.fromParty, 600), cc: clip(L.cc, 3000), signName: clip(L.signName, 160), signTitle: clip(L.signTitle, 160),
      refNumber: clip(L.refNumber, 60), refDate: clip(L.refDate, 20), verifyCode: clip(L.verifyCode, 40), status: 'issued', deptCode: clip(L.deptCode, 10) };
    const sent = [], already = [];
    (Array.isArray(b.units) ? b.units : []).slice(0, 40).forEach(u => {
      const name = clip(u && u.name, 160).trim(); if (!name) return;
      const codes = (Array.isArray(u.codes) ? u.codes : []).map(c => clip(c, 40).toUpperCase()).filter(Boolean).slice(0, 80);
      const names = [name].concat(Array.isArray(u.names) ? u.names : []).map(x => clip(x, 160).trim()).filter(Boolean).slice(0, 80);
      if (db().letterCopies.some(c => c.letterId === snap.id && c.unitName === name)) { already.push(name); return; }
      const rec = staff().filter(x => x.id !== e.id && ((x.deptCodes || []).some(c => codes.includes(String(c).toUpperCase())) || names.includes(String(x.department || '').trim())));
      db().letterCopies.push({ id: uid('LC'), letterId: snap.id, number: snap.number, date: snap.date, subject: snap.subject, unitName: name, codes, names, recipients: rec.length,
        deptName: clip(b.deptName, 160), by: e.id, byName: e.name, sentAt: nowIso(), snapshot: snap, reads: {} });
      notify(rec, 'نسخة كتاب رسمي إلى ' + name, snap.number + ' — ' + snap.subject, e);
      sent.push(name);
    });
    if (db().letterCopies.length > 5000) db().letterCopies = db().letterCopies.slice(-5000);
    save(); send(res, 200, { ok: true, sent, already });
  });
  function canSeeCopy(e, c) {
    if (isTop(e) || c.by === e.id) return true;
    const mine = (e.deptCodes || []).map(x => String(x).toUpperCase());
    return (c.codes || []).some(x => mine.includes(x)) || (c.names || [c.unitName]).includes(String(e.department || '').trim());
  }
  route('GET', '/api/mobile/office/esign/inbox', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const list = db().letterCopies.filter(c => canSeeCopy(e, c)).slice().sort((a, b) => String(b.sentAt).localeCompare(String(a.sentAt))).slice(0, 300);
    send(res, 200, { items: list.map(c => Object.assign({}, c, { read: !!(c.reads || {})[e.id], signs: letterView(c.letterId).signs.map(x => ({ name: x.name, title: x.title, at: x.at, code: x.code })) })), unread: list.filter(c => !(c.reads || {})[e.id]).length });
  });
  route('POST', '/api/mobile/office/esign/inbox/:id/read', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const c = db().letterCopies.find(x => x.id === prm.id); if (!c || !canSeeCopy(e, c)) return send(res, 404, { error: 'not_found' });
    (c.reads = c.reads || {})[e.id] = nowIso(); save(); send(res, 200, { ok: true });
  });


  /* ---------------- وحدات تنظيمية إضافية للمستخدم (2026-12-06) ---------------- */
  if (!db().extraUnits || typeof db().extraUnits !== 'object' || Array.isArray(db().extraUnits)) db().extraUnits = {};
  route('GET', '/api/mobile/office/users/units', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const un = String(url.searchParams.get('user') || '').toLowerCase();
    if (un) return send(res, 200, { user: un, units: db().extraUnits[un] || [] });
    send(res, 200, { all: db().extraUnits });
  });
  route('POST', '/api/mobile/office/users/units', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!(isSysAdmin(e) || isTop(e))) return send(res, 403, { error: 'forbidden', message: 'تعديل وحدات المستخدم لمدير النظام والإدارة العليا فقط' });
    const b = await readJson(req), un = clip(b.userName, 120).trim().toLowerCase();
    if (!un) return send(res, 400, { error: 'bad' });
    const list = (Array.isArray(b.units) ? b.units : []).slice(0, 20).map(u => ({ unitId: clip(u.unitId, 80), code: clip(u.code, 40), nameAr: clip(u.nameAr, 160), manager: !!u.manager })).filter(u => u.unitId);
    if (list.length) db().extraUnits[un] = list; else delete db().extraUnits[un];
    save(); send(res, 200, { ok: true, units: list });
  });

  /* ---------------- مسودات استمارات ERP (2026-12-06): حفظ الاستمارة قبل إرسالها للاعتماد ---------------- */
  if (!Array.isArray(db().formDrafts)) db().formDrafts = [];
  const draftView = x => ({ id: x.id, formId: x.formId, code: x.code, title: x.title, data: x.data, createdAt: x.createdAt, updatedAt: x.updatedAt });
  route('GET', '/api/mobile/office/formdrafts', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    send(res, 200, { drafts: db().formDrafts.filter(x => x.employeeId === e.id).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).map(draftView) });
  });
  route('POST', '/api/mobile/office/formdrafts', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const b = await readJson(req);
    const data = b.data && typeof b.data === 'object' ? b.data : {};
    if (JSON.stringify(data).length > 400000) return send(res, 413, { error: 'too_large', message: 'المسودة كبيرة جداً' });
    const formId = clip(b.formId, 80); if (!formId) return send(res, 400, { error: 'bad' });
    let x = b.id ? db().formDrafts.find(y => y.id === b.id && y.employeeId === e.id) : null;
    if (!x) {
      if (db().formDrafts.filter(y => y.employeeId === e.id).length >= 100) return send(res, 400, { error: 'limit', message: 'لديك 100 مسودة — احذف بعضها أولاً' });
      x = { id: uid('DR'), employeeId: e.id, employeeName: e.name, createdAt: nowIso() };
      db().formDrafts.push(x);
    }
    Object.assign(x, { formId, code: clip(b.code, 40), title: clip(b.title, 200), data, updatedAt: nowIso() });
    save(); send(res, 200, { ok: true, draft: draftView(x) });
  });
  route('POST', '/api/mobile/office/formdrafts/:id/delete', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const n = db().formDrafts.length;
    db().formDrafts = db().formDrafts.filter(y => !(y.id === prm.id && y.employeeId === e.id));
    if (db().formDrafts.length !== n) save();
    send(res, 200, { ok: true });
  });

  /* ---------------- مرفقات استمارات ERP (صور وفيديو) — 2026-12-06 ----------------
     حقل «مرفقات» في منشئ الاستمارات: تُرفع الملفات هنا (حد البوابة 300MB للطلب) ويُحفظ في الطلب رقم كل ملف */
  if (!Array.isArray(db().formFiles)) db().formFiles = [];
  route('POST', '/api/mobile/office/formfiles', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    let body; try { body = await readBody(req); } catch (_) { return send(res, 413, { error: 'too_large', message: 'حجم الملفات كبير جداً (الحد 300MB في المرة الواحدة)' }); }
    const mp = parseMultipart(body, req.headers['content-type']);
    if (!mp.files.length) return send(res, 400, { error: 'no_file', message: 'اختر ملفاً' });
    const out = mp.files.slice(0, 20).map(f => {
      const s = storeFile(f, 'forms');
      const x = { id: uid('FF'), path: s.path, name: clip(f.filename, 160), type: s.type, size: s.size, form: clip(mp.fields.form, 80), by: e.id, byName: e.name, at: nowIso() };
      db().formFiles.push(x);
      return { id: x.id, name: x.name, type: x.type, size: x.size };
    });
    save(); send(res, 200, { ok: true, files: out });
  });
  route('GET', '/api/mobile/office/formfiles/:id', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const f = db().formFiles.find(x => x.id === prm.id); if (!f) return send(res, 404, { error: 'not_found' });
    return sendStored(req, res, f.path);
  });

  /* ===== الأرشيف العام للشركة — 2026-12-16 =====
     كل ما اعتُمد من أي إدارة يُحفظ هنا ويستطيع أي موظف معاينته وتنزيله:
     · الاستمارات والطلبات والأوامر المعتمدة من ERP (مع مرفقاتها المرفوعة إلى البوابة)
     · الكتب الصادرة: النسخة الرسمية PDF (تُرفع عند أرشفة الكتاب بعد اعتماده)
     الاستثناءات (بقرار المستخدم 2026-12-16):
     · الرواتب والأمور المالية الشخصية ← صاحبها + الإدارة المالية + الإدارة العليا
     · طلبات الموظفين الشخصية (إجازة، تغيّب، …) ← صاحبها + إدارته + الشؤون الإدارية + الإدارة العليا
     · الشؤون القانونية ← الإدارة القانونية + الإدارة العليا
     البيانات تُقرأ من ERP بالبوابة نفسها برمز دخول الموظف (X-ERP-Auth)، ولا تُحفظ رموز الدخول. */
  if (!db().arc || typeof db().arc !== 'object') db().arc = {};
  if (!db().arc.items || typeof db().arc.items !== 'object') db().arc.items = {};
  if (!db().arc.syncAt || typeof db().arc.syncAt !== 'object') db().arc.syncAt = {};
  const ARC = () => db().arc;
  const PAY_RE = /راتب|رواتب|سلف|خصم|مكافأ|مكافا|استحقاق|مستحقات|أجور|اجور|مخصصات/;
  const PERS_RE = /إجاز|اجاز|تغي[ّ]?ب|غياب|مغادرة|إذن مغادرة|زمنية|استقال|عقوب|إنذار|انذار|مخالف|تأديب|تاديب|تظلم|شكوى|ترقية|حركة عمل|شخصي|طبي|مرضي|تأخير|تاخير|إنهاء خدمة|انهاء خدمة/;
  function erpGetJson(port, token, pth, extra) {
    return new Promise(resolve => {
      const r = http.request({ host: '127.0.0.1', port, method: 'GET', path: pth, headers: Object.assign({ Accept: 'application/json', Authorization: 'Bearer ' + token }, extra || {}), timeout: 60000 }, rs => {
        const ch = []; rs.on('data', c => ch.push(c)); rs.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(ch).toString('utf8')); } catch (_) {} resolve({ status: rs.statusCode, json: j }); });
      });
      r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', () => resolve({ status: 0, json: null })); r.end();
    });
  }
  const normA = v => String(v || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
  function deptKeyOfName(n) { const s = String(n || ''); for (const [k, re] of DEPT_RE) if (re.test(s)) return k; return ''; }
  // الحماية: من يرى العنصر
  /* (2026-12-20) أُغلق الأرشيف العام: الإدارة العليا ومدير النظام يرون كل الملفات، ومدير كل إدارة يرى ملفات إدارته فقط،
     وبقية الموظفين لا يرون شيئاً. الملفات صارت تُعرض داخل «أرشيف المشاريع» في المكتب. */
  function arcVisible(e, it) {
    if (!e || !it) return false;
    if (isTop(e) || isSysAdmin(e)) return true;
    if (!isMgr(e) || !inDept(e, it.deptKey)) return false;
    if (!it.vis) return true;
    const v = it.vis;
    if ((v.depts || []).some(k => inDept(e, k))) return true;
    if (v.ownerCode && String(e.code || '') === String(v.ownerCode)) return true;
    if (v.ownerUser && String(e.erpUser || '').toLowerCase() === String(v.ownerUser).toLowerCase()) return true;
    if (v.ownerName && normA(e.name) === normA(v.ownerName)) return true;
    return false;
  }
  function visFor(deptKey, title, owner) {
    if (deptKey === 'leg') return { kind: 'leg', depts: ['leg'] };
    if (PAY_RE.test(title)) return Object.assign({ kind: 'pay', depts: ['fin'] }, owner);
    if (PERS_RE.test(title)) return Object.assign({ kind: 'pers', depts: [...new Set(['adm', owner.ownerDept].filter(Boolean))] }, owner);
    return null;
  }
  // مزامنة الاستمارات والطلبات المعتمدة من ERP
  /* (2026-12-20) أرشيف المشاريع يعرض استمارات التنفيذ ومتابعة أعمال التنفيذ فقط، بكل بياناتها */
  const EXEC_RE = /متابعة\s*أعمال\s*التنفيذ|استمارة\s*(ال)?تنفيذ|معلومات\s*التنفيذ|تقرير\s*(ال)?تنفيذ/;
  function execInfo(q, def) {
    const data = q.data || {}, out = [], cust = {};
    (def.fields || []).forEach(fd => {
      if (!fd || !fd.k || /^(files|emp|sig|signature)$/.test(String(fd.t || ''))) return;
      const v = data[fd.k], lb = clip(fd.l || fd.label || fd.k, 120);
      if (v == null || v === '' || (Array.isArray(v) && !v.length)) return;
      if (Array.isArray(v)) {
        const rows = v.filter(r => Array.isArray(r) ? r.some(c => String(c || '').trim()) : String(r || '').trim()).slice(0, 60)
          .map(r => (Array.isArray(r) ? r : [r]).map(c => clip(String(c == null ? '' : c), 300)));
        if (rows.length) out.push({ l: lb, cols: (fd.cols || []).map(c => clip(c, 80)), rows });
      } else {
        const t = clip(typeof v === 'object' ? JSON.stringify(v) : String(v), 2000).replace(/¦FF[A-Za-z0-9_-]+¦(img|vid|file)/g, '').trim();
        if (!t) return;
        out.push({ l: lb, v: t });
        if (!cust.name && /اسم\s*(ال)?(زبون|عميل)/.test(lb)) cust.name = t;
        else if (!cust.phone && /(رقم|هاتف)\s*(ال)?(زبون|عميل)|^الهاتف/.test(lb)) cust.phone = t;
        else if (!cust.addr && /موقع|عنوان/.test(lb)) cust.addr = t;
        else if (!cust.lead && /اسم\s*المسؤول/.test(lb)) cust.lead = t;
        else if (!cust.rate && /تقييم/.test(lb)) cust.rate = t;
        else if (!cust.size && /حجم\s*المنظومة|سعة/.test(lb)) cust.size = t;
      }
    });
    return { info: out, cust };
  }
  /* ربط ملف الأرشيف بمشروعه: رقم المشروع أو اسم الزبون (4 أحرف فأكثر) داخل نص الطلب أو الكتاب */
  function arcProjectOf(text) {
    const t = String(text || ''); if (!t) return '';
    let hit = '';
    for (const p of db().projects || []) {
      if (p.no && String(p.no).length >= 3 && t.includes(String(p.no))) return p.id;
      const cn = String((p.customer && p.customer.name) || '').trim();
      if (!hit && cn.length >= 4 && t.includes(cn)) hit = p.id;
    }
    return hit;
  }
  async function arcSync(e, token, port) {
    const H = { 'X-NE-Client': 'g' + nodeCrypto.randomBytes(4).toString('hex') };
    const [ld, tr] = await Promise.all([erpGetJson(port, token, '/api/hrms/load', H), erpGetJson(port, token, '/api/org/tree')]);
    if (ld.status !== 200 || !ld.json) return { ok: false, status: ld.status };
    let units = Array.isArray(tr.json) ? tr.json : (tr.json && (tr.json.units || tr.json.items || tr.json.data)) || [];
    units = units.filter(u => u && u.id && !u.isArchived);
    if (units.length) ARC().units = units.map(u => ({ id: u.id, parentId: u.parentId || null, nameAr: u.nameAr || u.name || '', code: u.code || '' }));
    const U = ARC().units || [], byId = Object.fromEntries(U.map(u => [u.id, u])), byCode = {};
    U.forEach(u => { if (u.code) byCode[u.code] = u; });
    const root = U.find(u => !u.parentId || !byId[u.parentId]);
    function deptUnit(id) { let u = byId[id], prev = null; while (u) { if (!u.parentId || !byId[u.parentId] || (root && u.parentId === root.id)) return root && u.id === root.id ? (prev || u) : u; prev = u; u = byId[u.parentId]; } return null; }
    function keyOfUnit(id) { const d = deptUnit(id); if (!d) return ''; if (root && d.id === root.id) return 'top'; return CODE_DEPT[String(d.code || '').split('-')[0].toUpperCase()] || deptKeyOfName(d.nameAr) || ''; }
    const PREFIX = { HR: 'HR', AD: 'ADM', ADM: 'ADM', FN: 'FIN', FIN: 'FIN', TR: 'TRN', TRN: 'TRN', PR: 'PRJ', PRJ: 'PRJ', EN: 'ENG', ENG: 'ENG', SA: 'SAL', SAL: 'SAL', PU: 'PUR', PUR: 'PUR', LEG: 'LEG', GM: 'GM' };
    const C = ld.json.collections || {}, emps = C.employees || {}, defs = C.formdefs || {}, reqs = C.hrrequests || {};
    let n = 0;
    Object.keys(reqs).forEach(id => {
      const q = reqs[id]; if (!q || q.status !== 'approved') return;
      const def = (q.formId && defs[q.formId]) || {}, em = (q.empId && emps[q.empId]) || {};
      let unitId = (em.orgUnitId && byId[em.orgUnitId]) ? em.orgUnitId : null;
      if (!unitId && def.unitId && byId[def.unitId]) unitId = def.unitId;
      if (!unitId) { const pre = PREFIX[String(q.code || def.code || '').split('-')[0].toUpperCase()]; if (pre && byCode[pre]) unitId = byCode[pre].id; }
      const title = String(q.title || def.title || def.name || '');
      let deptKey = unitId ? keyOfUnit(unitId) : '';
      if (!deptKey) deptKey = CODE_DEPT[(PREFIX[String(q.code || def.code || '').split('-')[0].toUpperCase()] || '')] || deptKeyOfName(em.department || '') || 'top';
      const formKey = String(q.code || def.code || '').split('-')[0].toUpperCase();
      if (formKey === 'LEG') deptKey = 'leg';
      const ownerName = q.empName || em.name || em.fullName || (q.createdBy && q.createdBy.name) || '';
      const owner = { ownerName, ownerCode: em.code || em.number || em.empNo || '', ownerUser: em.userName || em.erpUser || '', ownerDept: unitId ? keyOfUnit(unitId) : deptKey };
      const files = []; const seen = new Set();
      JSON.stringify(q).replace(/([^¦;⟦⟧"\\]{0,160})¦(FF[A-Za-z0-9_-]{4,})¦(img|vid|file)/g, (m, nm, fid, ty) => { if (!seen.has(fid)) { seen.add(fid); const f = db().formFiles.find(x => x.id === fid); files.push({ id: fid, name: (f && f.name) || nm.replace(/^[\s؛:]+/, '').trim() || fid, type: ty, size: (f && f.size) || 0, src: 'ff' }); } return m; });
      const du = unitId ? deptUnit(unitId) : null, un = unitId ? byId[unitId] : null;
      const key = 'R:' + id, old = ARC().items[key];
      ARC().items[key] = { id: key, kind: /^\s*أمر/.test(title) ? 'o' : 'f', ref: id, no: q.number || '', code: q.code || def.code || '', title,
        date: String(q.decidedAt || q.createdAt || '').slice(0, 10), deptKey, deptName: DEPT_NAME[deptKey] || (du && du.nameAr) || '',
        unitName: formKey !== 'LEG' && un && du && un.id !== du.id && keyOfUnit(unitId) === deptKey ? un.nameAr : '', who: ownerName, by: (q.decidedBy && q.decidedBy.name) || '', files,
        vis: visFor(deptKey, title, owner), projectId: arcProjectOf(JSON.stringify(q.data || q.values || q.fields || q)) || (old && old.projectId) || '', addedAt: (old && old.addedAt) || nowIso() };
      if (EXEC_RE.test(title)) { const x = execInfo(q, def); ARC().items[key].exec = 1; ARC().items[key].info = x.info; ARC().items[key].cust = x.cust; }
      if (!old) n++;
    });
    ARC().syncAt[e.id] = nowIso(); save();
    return { ok: true, added: n, total: Object.keys(ARC().items).length };
  }
  route('POST', '/api/mobile/office/arc/sync', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const token = String(req.headers['x-erp-auth'] || '').trim(); if (!token || token.length > 4000) return send(res, 400, { error: 'bad_request' });
    const b = await readJson(req).catch(() => ({}));
    const last = Date.parse(ARC().syncAt[e.id] || 0);
    if (!(b && b.force) && Date.now() - last < 10 * 60e3) return send(res, 200, { ok: true, skipped: true });
    try { send(res, 200, await arcSync(e, token, req.socket.localPort || 8780)); } catch (err) { send(res, 200, { ok: false, error: String(err && err.message || err) }); }
  });
  // الكتاب الصادر: النسخة الرسمية PDF بعد الاعتماد (تتحقق البوابة من الكتاب في ERP قبل حفظه)
  route('POST', '/api/mobile/office/arc/letter', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const token = String(req.headers['x-erp-auth'] || '').trim(); if (!token || token.length > 4000) return send(res, 400, { error: 'bad_request' });
    let body; try { body = await readBody(req); } catch (_) { return send(res, 413, { error: 'too_large' }); }
    const mp = parseMultipart(body, req.headers['content-type']), F = mp.fields || {};
    const number = clip(F.number, 60).trim(), code = clip(F.code, 40).trim(), letterId = clip(F.letterId, 80);
    if (!number || !code || !mp.files.length) return send(res, 400, { error: 'bad_request' });
    const v = await erpVerify(req.socket.localPort || 8780, token, number + ' ' + code), j = v.json || {};
    if (v.status !== 200 || !/^(valid|cancelled)$/.test(String(j.outcome || ''))) return send(res, 200, { ok: false, outcome: j.outcome || ('erp_' + v.status) });
    const s = storeFile(mp.files[0], 'archive');
    const key = 'L:' + number.toUpperCase(), old = ARC().items[key];
    const fobj = { id: uid('AF'), name: clip(mp.files[0].filename, 160) || ('كتاب ' + number + '.pdf'), type: 'file', size: s.size, path: s.path, at: nowIso(), src: 'arc' };
    let deptKey = deptKeyOfName(j.dept) || deptKeyOfName(F.unitName) || (CODE_DEPT[String(F.deptCode || '').split('-')[0].toUpperCase()] || '') || 'top';
    if (/^LEG/i.test(String(F.deptCode || '')) || /قانون/.test(String(j.dept || ''))) deptKey = 'leg';
    ARC().items[key] = { id: key, kind: 'l', ref: letterId, no: j.number || number, code: '', title: clip(j.subject, 300), date: clip(j.date, 20), deptKey, deptName: DEPT_NAME[deptKey] || clip(j.dept, 160),
      unitName: clip(F.unitName, 160), who: clip(F.party, 200), by: clip(j.issuedBy, 160), status: j.outcome,
      files: [fobj].concat(((old && old.files) || []).filter(x => x.src === 'arc')).slice(0, 5), vis: deptKey === 'leg' ? { kind: 'leg', depts: ['leg'] } : null,
      projectId: arcProjectOf(clip(j.subject, 300) + ' ' + clip(F.party, 200)) || (old && old.projectId) || '', addedAt: (old && old.addedAt) || nowIso() };
    save(); send(res, 200, { ok: true });
  });
  route('GET', '/api/mobile/office/arc/list', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const PJ = Object.fromEntries((db().projects || []).map(p => [p.id, p]));
    let relinked = 0;
    Object.values(ARC().items).forEach(it => { if (!it.projectId && !it.pjChk) { it.pjChk = 1; it.projectId = arcProjectOf((it.title || '') + ' ' + (it.who || '')); relinked++; } });
    if (relinked) save();
    const onlyExec = url.searchParams.get('kind') === 'exec';
    const isExec = it => !!(it.exec || EXEC_RE.test(it.title || ''));
    const items = Object.values(ARC().items).filter(it => onlyExec ? (isExec(it) && (canProjArc(e) || arcVisible(e, it))) : arcVisible(e, it)).map(it => ({ id: it.id, kind: it.kind,
      exec: !!it.exec, cust: it.cust || {}, info: onlyExec ? (it.info || []) : undefined,
      projectId: it.projectId || '', projectNo: (PJ[it.projectId] && PJ[it.projectId].no) || '', no: it.no, code: it.code, title: it.title, date: it.date, deptKey: it.deptKey, deptName: it.deptName,
      unitName: it.unitName, who: it.who, by: it.by, status: it.status || '', restricted: !!it.vis, files: (it.files || []).map(f => ({ id: f.id, name: f.name, type: f.type, size: f.size || 0 })) }));
    send(res, 200, { items, access: (isTop(e) || isSysAdmin(e)) ? 'all' : (onlyExec && canProjArc(e)) ? 'proj' : (isMgr(e) ? 'dept' : 'none'), depts: [['top', 'الإدارة العليا']].concat(DEPTS.map(d => [d.k, d.t])), syncAt: ARC().syncAt[e.id] || '' });
  });
  route('GET', '/api/mobile/office/arc/file/:item/:fid', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const it = ARC().items[prm.item]; if (!it || !(arcVisible(e, it) || ((it.exec || EXEC_RE.test(it.title || '')) && canProjArc(e)))) return send(res, 404, { error: 'not_found' });
    const f = (it.files || []).find(x => x.id === prm.fid); if (!f) return send(res, 404, { error: 'not_found' });
    const p = f.src === 'ff' ? ((db().formFiles.find(x => x.id === f.id) || {}).path) : f.path;
    if (!p) return send(res, 404, { error: 'not_found', message: 'الملف غير موجود على الخادم' });
    if (url.searchParams.get('dl') === '1') {
      const fp = path.normalize(path.join(MEDIA, p)); if (!inside(MEDIA, fp)) return send(res, 403, {});
      return fs.stat(fp, (err, st) => {
        if (err || !st.isFile()) return send(res, 404, { error: 'not_found' });
        const nm = String(f.name || 'file').replace(/[\r\n"]/g, '');
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': st.size, 'Content-Disposition': "attachment; filename=\"file" + path.extname(fp) + "\"; filename*=UTF-8''" + encodeURIComponent(nm), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        pipeFile(fp, res);
      });
    }
    return sendStored(req, res, p);
  });
  /* ===== أسماء الموظفين الحقيقية بدل أسماء المستخدمين (2026-12-19) =====
     · names-sync: البوابة تقرأ قائمة مستخدمي ERP (fullNameAr) برمز دخول موظف له صلاحية عرض المستخدمين، وتحدّث أسماء موظفيها
     · fixNames: يستبدل في كل السجلات المحفوظة (التقارير، المحاضر، الاستمارات…) أي اسم يساوي اسم مستخدم ERP باسمه الحقيقي */
  const NAME_KEY = /name|^by$|who|author|owner|employee|submit|approv|manager|creator|writer|sender|signer|reviewer|mgr/i;
  function fixNames() {
    const map = {};
    (db().employees || []).forEach(e => { const u = String(e.erpUser || '').trim().toLowerCase(), n = String(e.name || '').trim(); if (u && n && n.toLowerCase() !== u) map[u] = n; });
    if (!Object.keys(map).length) return 0;
    let n = 0; const SKIP = { employees: 1, sessions: 1, formFiles: 1, richBodies: 1, letterReg: 1, attLog: 1 };
    (function walk(o, depth) {
      if (!o || typeof o !== 'object' || depth > 8) return;
      if (Array.isArray(o)) { o.forEach(x => walk(x, depth + 1)); return; }
      Object.keys(o).forEach(k => {
        if (depth === 0 && SKIP[k]) return;
        const v = o[k];
        if (typeof v === 'string') { if (NAME_KEY.test(k) && v.length < 40) { const r = map[v.trim().toLowerCase()]; if (r) { o[k] = r; n++; } } }
        else if (v && typeof v === 'object') walk(v, depth + 1);
      });
    })(db(), 0);
    if (n) save();
    return n;
  }
  try { fixNames(); } catch (_) {}
  route('POST', '/api/mobile/office/names-sync', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    const token = String(req.headers['x-erp-auth'] || '').trim(); if (!token || token.length > 4000) return send(res, 400, { error: 'bad_request' });
    const st = db().namesSyncAt || (db().namesSyncAt = {});
    if (Date.now() - Date.parse(st[e.id] || 0) < 30 * 60e3) return send(res, 200, { ok: true, skipped: true, fixed: fixNames() });
    st[e.id] = nowIso();
    const port = req.socket.localPort || 8780;
    let users = [];
    for (const q of ['/api/users?pageSize=1000', '/api/users?limit=1000', '/api/users']) {
      const r = await erpGetJson(port, token, q); const j = r.json;
      const list = Array.isArray(j) ? j : j && (j.items || j.data || j.users || j.rows);
      if (r.status === 200 && Array.isArray(list)) { users = list; break; }
      if (r.status === 401 || r.status === 403) break;
    }
    let upd = 0;
    users.forEach(u => {
      const un = String(u.userName || u.username || '').trim().toLowerCase(), nm = String(u.fullNameAr || u.fullNameEn || u.displayName || '').trim();
      if (!un || !nm || nm.toLowerCase() === un) return;
      (db().employees || []).forEach(x => { if (String(x.erpUser || '').toLowerCase() === un && x.name !== nm) { x.name = nm; upd++; } });
    });
    if (upd) save();
    send(res, 200, { ok: true, users: users.length, updated: upd, fixed: fixNames() });
  });
  /* ---------------- حذف مستخدم (ERP لا يدعم الحذف: يُعطَّل حسابه فيه، ويُخفى من القوائم، ويُعطَّل في البوابة) ---------------- */
  if (!Array.isArray(db().deletedUsers)) db().deletedUsers = [];
  route('GET', '/api/mobile/office/users/deleted', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    send(res, 200, { items: db().deletedUsers.map(x => ({ erpUserId: x.erpUserId, userName: x.userName, name: x.name, at: x.at, byName: x.byName })) });
  });
  route('POST', '/api/mobile/office/users/delete', async (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    if (!(isSysAdmin(e) || isTop(e))) return send(res, 403, { error: 'forbidden', message: 'حذف المستخدمين لمدير النظام والإدارة العليا فقط' });
    const b = await readJson(req), id = clip(b.erpUserId, 80), un = clip(b.userName, 120).trim();
    if (!id || !un) return send(res, 400, { error: 'bad' });
    if (un === e.erpUser) return send(res, 400, { error: 'self', message: 'لا يمكنك حذف حسابك' });
    const restore = !!b.restore;
    db().deletedUsers = db().deletedUsers.filter(x => x.erpUserId !== id);
    if (!restore) db().deletedUsers.push({ erpUserId: id, userName: un, name: clip(b.name, 160), at: nowIso(), by: e.id, byName: e.name });
    db().employees.filter(x => x.erpUser && String(x.erpUser).toLowerCase() === un.toLowerCase()).forEach(x => {
      if (restore) { if (x.deletedAt) { x.active = true; delete x.deletedAt; } }
      else { x.active = false; x.deletedAt = nowIso(); }
    });
    if (!restore && Array.isArray(db().sessions)) { const ids = new Set(db().employees.filter(x => x.deletedAt).map(x => x.id)); db().sessions = db().sessions.filter(s => !ids.has(s.employeeId)); }
    save(); send(res, 200, { ok: true });
  });

  /* ---------------- البروتوكول وخطة العمل لكل إدارة ---------------- */
  function docOf(k) { const d = db().deptDocs[k] = db().deptDocs[k] || {}; d.files = d.files || []; return d; }
  function canReadDocs(e, k) { return isTop(e) || inDept(e, k); }
  function canEditDocs(e, k) { return isTop(e) || inDept(e, k); }  // أي موظف في الإدارة (طلب 2026-11-30)، مع حفظ النسخ السابقة واسم المعدِّل
  route('GET', '/api/mobile/office/docs', (req, res, url) => {
    const e = auth(req, res, url); if (!e) return;
    send(res, 200, { depts: DEPTS.filter(d => canReadDocs(e, d.k)).map(d => { const x = db().deptDocs[d.k] || {}; return { k: d.k, t: d.t, protocolAt: (x.protocol || {}).at || '', planAt: (x.plan || {}).at || '', files: (x.files || []).length, canEdit: canEditDocs(e, d.k) }; }) });
  });
  route('GET', '/api/mobile/office/docs/:dept', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const k = prm.dept; if (!DEPT_NAME[k] || k === 'top') return send(res, 404, { error: 'not_found' });
    if (!canReadDocs(e, k)) return send(res, 403, { error: 'forbidden', message: 'بروتوكول وخطة كل إدارة لمنتسبيها والإدارة العليا' });
    const d = db().deptDocs[k] || {};
    send(res, 200, { dept: k, deptName: DEPT_NAME[k], protocol: d.protocol || null, plan: d.plan || null, files: d.files || [], canEdit: canEditDocs(e, k) });
  });
  route('POST', '/api/mobile/office/docs/:dept', async (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const k = prm.dept; if (!DEPT_NAME[k] || k === 'top') return send(res, 404, { error: 'not_found' });
    if (!canEditDocs(e, k)) return send(res, 403, { error: 'forbidden', message: 'التعديل لمنتسبي الإدارة فقط' });
    const b = await readJson(req); if (!['protocol', 'plan'].includes(b.kind)) return send(res, 400, { error: 'kind' });
    const d = docOf(k);
    if (d[b.kind] && d[b.kind].text) { d.history = (d.history || []).concat([{ kind: b.kind, text: d[b.kind].text, by: d[b.kind].byName, at: d[b.kind].at }]).slice(-30); }
    d[b.kind] = { text: clip(b.text, 60000), by: e.id, byName: e.name, at: nowIso() };
    save(); send(res, 200, { ok: true });
  });
  route('POST', '/api/mobile/office/docs/:dept/files', async (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    const k = prm.dept; if (!DEPT_NAME[k] || k === 'top') return send(res, 404, { error: 'not_found' });
    if (!canEditDocs(e, k)) return send(res, 403, { error: 'forbidden', message: 'التعديل لمنتسبي الإدارة فقط' });
    let body; try { body = await readBody(req); } catch (_) { return send(res, 413, { error: 'too_large' }); }
    const mp = parseMultipart(body, req.headers['content-type']);
    const d = docOf(k);
    mp.files.slice(0, 20).forEach(f => { const s = storeFile(f, 'dept-docs'); d.files.push({ id: uid('F'), path: s.path, name: clip(f.filename, 160), type: s.type, size: s.size, label: clip(mp.fields.label, 160), by: e.name, at: nowIso() }); });
    save(); send(res, 200, { ok: true });
  });
  route('POST', '/api/mobile/office/docs/:dept/files/:fid/delete', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canEditDocs(e, prm.dept)) return send(res, 403, { error: 'forbidden' });
    const d = docOf(prm.dept); d.files = d.files.filter(f => f.id !== prm.fid); save(); send(res, 200, { ok: true });
  });
  route('GET', '/api/mobile/office/docs/:dept/files/:fid', (req, res, url, prm) => {
    const e = auth(req, res, url); if (!e) return;
    if (!canReadDocs(e, prm.dept)) return send(res, 403, { error: 'forbidden' });
    const f = (docOf(prm.dept).files || []).find(x => x.id === prm.fid); if (!f) return send(res, 404, { error: 'not_found' });
    return sendStored(req, res, f.path);
  });

  /* ---------------- الجداول القابلة للتعديل (بدل ملفات Excel) ----------------
     أنواع الأعمدة: text نص، area نص طويل، phone هاتف، date تاريخ، time وقت، select قائمة، choice قائمة مع كتابة حرة، rating تقييم 1–5، num رقم */
  const COL_TYPES = ['text', 'area', 'phone', 'date', 'time', 'select', 'choice', 'rating', 'num'];
  const SHEET_DEFS = {
    calls: { title: 'اتصالات الزبائن', cols: [
      { k: 'name', t: 'الاسم الكامل', type: 'text' }, { k: 'phone', t: 'رقم الهاتف', type: 'phone' }, { k: 'address', t: 'العنوان', type: 'text' },
      { k: 'callTime', t: 'وقت الاتصال', type: 'time' }, { k: 'date', t: 'التاريخ', type: 'date' },
      { k: 'type', t: 'نوع الاتصال', type: 'select', opts: ['دعم فني صيانة', 'مبيعات'] }, { k: 'taskTime', t: 'وقت تحويل المهمة', type: 'time' },
      { k: 'followup', t: 'متابعة الاتصال والملاحظات', type: 'area' }, { k: 'rating', t: 'تقييم الخدمة', type: 'rating' }] },
    customers: { title: 'بيانات الزبائن', cols: [
      { k: 'name', t: 'الاسم', type: 'text' }, { k: 'phone', t: 'الرقم', type: 'phone' }, { k: 'date', t: 'التاريخ', type: 'date' }, { k: 'time', t: 'الوقت', type: 'time' },
      { k: 'address', t: 'العنوان', type: 'text' }, { k: 'source', t: 'الجهة', type: 'text' }, { k: 'notes', t: 'ملاحظات', type: 'area' }] },
    interviews: { title: 'المقابلات', cols: [
      { k: 'name', t: 'الاسم', type: 'text' }, { k: 'phone', t: 'الرقم', type: 'phone' }, { k: 'degree', t: 'الشهادة', type: 'text' }, { k: 'exp', t: 'الخبرات', type: 'text' },
      { k: 'status', t: 'الحالة', type: 'choice', opts: ['تم الاتصال', 'تم المقابلة', 'تم المقابلة + تم الاستدعاء للتوظيف وتعذّر', 'تم التوظيف', 'تم التوظيف ومن ثم ترك العمل', 'تم إنهاء الخدمات'] }] }
  };
  if (!db().sheets || typeof db().sheets !== 'object') db().sheets = {};
  Object.entries(SHEET_DEFS).forEach(([k, d]) => { if (!db().sheets[k]) db().sheets[k] = { title: d.title, cols: JSON.parse(JSON.stringify(d.cols)), rows: [], order: Object.keys(SHEET_DEFS).indexOf(k), createdAt: nowIso(), updatedAt: nowIso() }; });
  function cleanCols(cols) {
    const seen = new Set();
    return (Array.isArray(cols) ? cols : []).slice(0, 40).map(c => {
      let k = String(c.k || '').replace(/[^\w]/g, '').slice(0, 30) || ('c' + Math.random().toString(36).slice(2, 7));
      while (seen.has(k)) k += '_'; seen.add(k);
      const type = COL_TYPES.includes(c.type) ? c.type : 'text';
      const o = { k, t: clip(c.t, 80).trim() || 'عمود', type };
      if (type === 'select' || type === 'choice') o.opts = (Array.isArray(c.opts) ? c.opts : String(c.opts || '').split(/[,،\n]/)).map(x => clip(x, 120).trim()).filter(Boolean).slice(0, 60);
      return o;
    });
  }
  function sheetOf(req, res, url, key, needCols) {
    const e = auth(req, res, url); if (!e) return {};
    if (!canSheets(e)) { send(res, 403, { error: 'forbidden', message: 'الجداول للموظفين الإداريين والاستقبال' }); return {}; }
    if (needCols && !canSheetCols(e)) { send(res, 403, { error: 'forbidden', message: 'تعديل أعمدة الجداول من صلاحية مدير الشؤون الإدارية' }); return {}; }
    if (key === undefined) return { e };
    const sh = db().sheets[key]; if (!sh) { send(res, 404, { error: 'not_found', message: 'الجدول غير موجود' }); return {}; }
    return { e, sh };
  }
  route('GET', '/api/mobile/office/sheets', (req, res, url) => {
    const { e } = sheetOf(req, res, url); if (!e) return;
    const list = Object.entries(db().sheets).map(([k, s]) => ({ key: k, title: s.title, rows: s.rows.length, cols: s.cols.length, updatedAt: s.updatedAt, order: s.order == null ? 99 : s.order })).sort((a, b) => a.order - b.order);
    send(res, 200, { sheets: list, canCols: canSheetCols(e), types: COL_TYPES });
  });
  route('POST', '/api/mobile/office/sheets', async (req, res, url) => {
    const { e } = sheetOf(req, res, url, undefined, true); if (!e) return;
    const b = await readJson(req), title = clip(b.title, 80).trim();
    if (!title) return send(res, 400, { error: 'title', message: 'اكتب اسم الجدول' });
    const key = 's' + Date.now().toString(36);
    db().sheets[key] = { title, cols: cleanCols(b.cols && b.cols.length ? b.cols : [{ k: 'name', t: 'الاسم', type: 'text' }, { k: 'phone', t: 'الهاتف', type: 'phone' }, { k: 'notes', t: 'ملاحظات', type: 'area' }]), rows: [], order: Object.keys(db().sheets).length, createdBy: e.name, createdAt: nowIso(), updatedAt: nowIso() };
    save(); send(res, 200, { ok: true, key });
  });
  route('GET', '/api/mobile/office/sheets/:key', (req, res, url, prm) => {
    const { e, sh } = sheetOf(req, res, url, prm.key); if (!sh) return;
    send(res, 200, { key: prm.key, title: sh.title, cols: sh.cols, rows: sh.rows, updatedAt: sh.updatedAt, canCols: canSheetCols(e), types: COL_TYPES });
  });
  route('POST', '/api/mobile/office/sheets/:key/rows', async (req, res, url, prm) => {
    const { e, sh } = sheetOf(req, res, url, prm.key); if (!sh) return;
    const b = await readJson(req), c = {};
    sh.cols.forEach(col => { if (b.c && b.c[col.k] !== undefined) c[col.k] = clip(b.c[col.k], col.type === 'area' ? 4000 : 500); });
    let r = b.id ? sh.rows.find(x => x.id === b.id) : null;
    if (b.id && !r) return send(res, 404, { error: 'not_found', message: 'السطر حُذف من جهاز آخر — حدّث الصفحة' });
    if (r) { Object.assign(r.c, c); r.ub = e.name; r.uat = nowIso(); }
    else { r = { id: uid('R'), c, by: e.name, at: nowIso() }; if (b.top) sh.rows.unshift(r); else sh.rows.push(r); if (sh.rows.length > 20000) return send(res, 400, { error: 'full', message: 'الجدول ممتلئ' }); }
    sh.updatedAt = nowIso(); save(); send(res, 200, { ok: true, row: r });
  });
  route('POST', '/api/mobile/office/sheets/:key/rows/:rid/delete', (req, res, url, prm) => {
    const { e, sh } = sheetOf(req, res, url, prm.key); if (!sh) return;
    const r = sh.rows.find(x => x.id === prm.rid); if (!r) return send(res, 200, { ok: true });
    (db().sheetTrash = db().sheetTrash || []).push({ sheet: prm.key, row: r, by: e.name, at: nowIso() });
    if (db().sheetTrash.length > 2000) db().sheetTrash = db().sheetTrash.slice(-2000);
    sh.rows = sh.rows.filter(x => x.id !== prm.rid); sh.updatedAt = nowIso(); save(); send(res, 200, { ok: true });
  });
  route('POST', '/api/mobile/office/sheets/:key/cols', async (req, res, url, prm) => {
    const { sh } = sheetOf(req, res, url, prm.key, true); if (!sh) return;
    const b = await readJson(req), cols = cleanCols(b.cols);
    if (!cols.length) return send(res, 400, { error: 'cols', message: 'يجب أن يبقى عمود واحد على الأقل' });
    sh.cols = cols; if (clip(b.title, 80).trim()) sh.title = clip(b.title, 80).trim(); sh.updatedAt = nowIso();
    save(); send(res, 200, { ok: true });
  });
  route('POST', '/api/mobile/office/sheets/:key/delete', (req, res, url, prm) => {
    const { e, sh } = sheetOf(req, res, url, prm.key, true); if (!sh) return;
    (db().sheetTrash = db().sheetTrash || []).push({ sheet: prm.key, whole: sh, by: e.name, at: nowIso() });
    delete db().sheets[prm.key]; save(); send(res, 200, { ok: true });
  });

  /* ---------------- استيراد محتوى أولي (يوضع على الحاسبة الأم، لا في المستودع) ----------------
     data/import/office-import.json = { deptDocs: { sales: { protocol: "نص", plan: "نص", files: [{ file: "x.pdf", label: "..." }] } } }
     الملفات المذكورة توضع بجانبه في data/import/. يُستورد مرة واحدة ثم يُعاد تسميته .done */
  try {
    const dir = path.join(DATA, 'import'), f = path.join(dir, 'office-import.json');
    if (fs.existsSync(f)) {
      const j = JSON.parse(fs.readFileSync(f, 'utf8'));
      Object.entries(j.deptDocs || {}).forEach(([k, v]) => {
        if (!DEPT_NAME[k]) return;
        const d = docOf(k);
        ['protocol', 'plan'].forEach(kind => { if (v[kind] && !(d[kind] && d[kind].text)) d[kind] = { text: String(v[kind]), by: '', byName: 'استيراد أولي', at: nowIso() }; });
        (v.files || []).forEach(x => {
          const src = path.join(dir, path.basename(String(x.file || ''))); if (!fs.existsSync(src)) return;
          if (d.files.some(y => y.name === x.file)) return;
          const data = fs.readFileSync(src);
          const s = storeFile({ filename: x.file, type: /\.pdf$/i.test(x.file) ? 'application/pdf' : 'application/octet-stream', data, field: 'file' }, 'dept-docs');
          d.files.push({ id: uid('F'), path: s.path, name: x.file, type: s.type, size: s.size, label: String(x.label || ''), by: 'استيراد أولي', at: nowIso() });
        });
      });
      Object.entries(j.sheets || {}).forEach(([k, v]) => {
        const sh = db().sheets[k]; if (!sh || !Array.isArray(v.rows) || sh.rows.length) return;
        v.rows.forEach(c => sh.rows.push({ id: uid('R'), c, by: 'استيراد من Excel', at: nowIso() }));
        sh.updatedAt = nowIso();
      });
      fs.renameSync(f, f + '.done');
      save();
      console.log(' استيراد محتوى المكتب: تم');
    }
  } catch (err) { console.error('office import:', err.message); }

  return { deptOf, isTop, isMgr, orgOf, canSheets, DEPT_NAME, autoCompile, periodsDue };
};
