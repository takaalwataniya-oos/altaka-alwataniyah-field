/*
 * ALTAKA-ALWATANIYAH — Field Gateway (بوابة الموظفين الميدانيين)
 * ------------------------------------------------------------------
 * خادم يربط تطبيق الموظف الميداني (الهاتف) بمنظومة ERP للشركة.
 * يعمل على جهاز الخادم (Host machine) نفسه الذي تعمل عليه المنظومة.
 *
 *  - بدون أي مكتبات خارجية: يكفي تثبيت Node.js 18 أو أحدث.
 *  - التشغيل:   node server.js        (المنفذ الافتراضي 8780)
 *  - لوحة الإدارة: http://<عنوان-الخادم>:8780/admin
 *
 * كل البيانات تُحفظ في مجلد data/ :
 *   data/db.json        الموظفون، المخازن، المعدات، المهام، السجلات
 *   data/media/...      صور السيلفي، صور العمل، الفيديوهات، الملفات المرفوعة
 * يمكن لمنظومة ERP قراءة هذه البيانات مباشرة أو عبر واجهة /api/erp/* (انظر API.md).
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const ROOT = __dirname;
const DATA = process.env.ALTAKA_DATA_DIR || path.join(ROOT, 'data');
const MEDIA = path.join(DATA, 'media');
const CONFIG_FILE = path.join(DATA, 'config.json');
const DB_FILE = path.join(DATA, 'db.json');
const MAX_BODY = 300 * 1024 * 1024; // 300MB لكل طلب (الفيديوهات)

fs.mkdirSync(MEDIA, { recursive: true });

/* ---------------- الإعدادات ---------------- */
function loadConfig() {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch (_) {}
  let changed = false;
  if (!c.port) { c.port = Number(process.env.PORT) || 8780; changed = true; }
  if (!c.secret) { c.secret = crypto.randomBytes(32).toString('hex'); changed = true; }
  if (!c.adminUser) { c.adminUser = 'admin'; changed = true; }
  if (!c.adminPassHash) { c.adminPassHash = hashPin('admin123'); changed = true; c.mustChangeAdminPass = true; }
  if (c.maxClockSkewSec == null) { c.maxClockSkewSec = 300; changed = true; }
  if (c.defaultRadiusM == null) { c.defaultRadiusM = 300; changed = true; }
  if (!c.company) { c.company = { ar: 'الطاقة الوطنية للمقاولات والتجارة العامة والطاقة المتجددة', en: 'ALTAKA-ALWATANIYAH' }; changed = true; }
  if (!c.erpApiKey) { c.erpApiKey = crypto.randomBytes(18).toString('hex'); changed = true; }
  // رابط منظومة ERP عبر Cloudflare (يفتحه التطبيق الموحد لموظفي الإدارات)
  if (c.erpPublicUrl == null) { c.erpPublicUrl = 'https://erp.altaka-field.com'; changed = true; }
  if (!c.publicUrl) { c.publicUrl = 'https://app.altaka-field.com'; changed = true; }
  // عنوان خادم ERP على الحاسبة الأم (المنفذ المشفّر — لا تستعمل 5480 فهو للوحة الخادم المحلية)
  if (!c.erpLocalUrl) { c.erpLocalUrl = 'https://127.0.0.1:5443'; changed = true; }
  if (changed) fs.writeFileSync(CONFIG_FILE, JSON.stringify(c, null, 2));
  return c;
}

/* ---------------- كلمات المرور ---------------- */
function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(String(pin), salt, 32).toString('hex');
  return salt + ':' + h;
}
function checkPin(pin, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, h] = stored.split(':');
  const x = crypto.scryptSync(String(pin), salt, 32);
  const y = Buffer.from(h, 'hex');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const config = loadConfig();

/* ---------------- قاعدة البيانات (ملف JSON) ---------------- */
const EMPTY_DB = {
  employees: [], warehouses: [], equipment: [], tasks: [],
  events: [], forms: [], obstacles: [], reports: [], sessions: [], adminSessions: [], notifications: [],
  attSchedules: [], attSessions: [], attScans: []
};
let db;
let saveTimer = null;
try { db = Object.assign({}, EMPTY_DB, JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); }
catch (_) { db = JSON.parse(JSON.stringify(EMPTY_DB)); seed(); save(); }
db.tasks.forEach(t => { if (!t.no) t.no = nextNo(db.tasks, 1001); });
if (!Array.isArray(db.notifications)) db.notifications = [];
['attSchedules', 'attSessions', 'attScans'].forEach(k => { if (!Array.isArray(db[k])) db[k] = []; });

// الحفظ: كتابة ذرّية (ملف مؤقت ثم إعادة تسمية). خطأ القرص (امتلاء/قفل) يُسجَّل ويُعاد المحاولة ولا يوقف الخادم
function writeDb() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, DB_FILE);
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { writeDb(); } catch (e) { console.error('db save failed (retry in 5s):', e.message); saveTimer = setTimeout(save, 5000); }
  }, 50);
}
function saveNow() { clearTimeout(saveTimer); try { writeDb(); } catch (e) { console.error('db save failed:', e.message); } }
process.on('SIGINT', () => { saveNow(); process.exit(0); });
process.on('SIGTERM', () => { saveNow(); process.exit(0); });
// وعد مرفوض بلا معالج: يُسجَّل ولا يوقف الخادم. استثناء غير معالج: تُحفظ البيانات ثم يخرج ليعيد سكربت التشغيل تشغيله
process.on('unhandledRejection', e => console.error('unhandled rejection:', e));
process.on('uncaughtException', e => { console.error('uncaught exception:', e); saveNow(); process.exit(1); });

function uid(p) { return p + '_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'); }
function nowIso() { return new Date().toISOString(); }

function seed() {
  db.warehouses.push({ id: 'WH1', name: 'المخزن الرئيسي – الحلة', lat: null, lng: null, radiusM: 300, active: true });
  ['ألواح شمسية', 'انفرتر', 'بطارية', 'هيكل حديدي', 'كيبلات AC', 'كيبلات DC', 'قواطع وحمايات', 'منظومة تأريض', 'عدة يدوية', 'سلّم', 'مثقب', 'جهاز لحام', 'ملتيميتر']
    .forEach((n, i) => db.equipment.push({ id: 'EQ' + (i + 1), name: n, unit: i < 3 ? 'قطعة' : 'وحدة', active: true }));
  db.employees.push({ id: 'E1', code: '1001', name: 'موظف تجريبي', department: 'الإدارة الهندسية', jobTitle: 'فني ميداني', phone: '', pinHash: hashPin('1234'), active: true, createdAt: nowIso() });
}

/* ---------------- الباركود الموقّع ---------------- */
// الصيغة المختصرة (لسهولة المسح بالكاميرا):  NW<رقم المخزن>-<توقيع>  أو  NT<رقم المهمة>-<توقيع>
// مثال: NWWH1-8FB042B1   NT1004-672F20CB
function sign(kind, key) {
  return crypto.createHmac('sha256', config.secret).update(kind + '|' + key).digest('hex').slice(0, 8).toUpperCase();
}
function makeCode(kind, key) { return 'N' + kind + key + '-' + sign(kind, key); }
function parseCode(code) {
  const m = /^N([WT])([A-Za-z0-9]+)-([0-9A-Fa-f]{8})$/.exec(String(code || '').trim());
  if (!m) return null;
  return { kind: m[1], id: m[2], valid: sign(m[1], m[2]) === m[3].toUpperCase() };
}
function taskKey(t) { return String(t.no || ''); }
function nextNo(arr, start) { return arr.reduce((m, x) => Math.max(m, Number(x.no) || 0), start - 1) + 1; }

/* ---------------- أدوات ---------------- */
function distM(a, b, c, d) {
  if ([a, b, c, d].some(v => v == null || isNaN(v))) return null;
  const R = 6371000, r = Math.PI / 180;
  const x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(x)));
}
function send(res, code, obj, headers) {
  const body = typeof obj === 'string' || Buffer.isBuffer(obj) ? obj : JSON.stringify(obj);
  res.writeHead(code, Object.assign({
    'Content-Type': typeof obj === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Api-Key',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Private-Network': 'true',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  }, headers || {}));
  res.end(body);
}
const MAX_JSON = 32 * 1024 * 1024; // طلبات JSON (تشمل صور التوقيع والختم وHTML الكتب)
const MAX_LOGIN = 64 * 1024;       // طلبات الدخول (بلا مصادقة): صغيرة دائماً
function tooLarge() { const e = new Error('too_large'); e.status = 413; return e; }
function readBody(req, limit) {
  const max = limit || MAX_BODY;
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    if (Number(req.headers['content-length']) > max) { reject(tooLarge()); req.resume(); return; }
    req.on('data', c => { size += c.length; if (size > max) { reject(tooLarge()); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req, limit) { const b = await readBody(req, limit || MAX_JSON); try { return JSON.parse(b.toString('utf8') || '{}'); } catch (_) { return {}; } }

// محلل multipart/form-data بسيط
function parseMultipart(buf, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!m) return { fields: {}, files: [] };
  const boundary = Buffer.from('--' + (m[1] || m[2]));
  const fields = {}, files = [];
  let pos = buf.indexOf(boundary);
  while (pos !== -1) {
    pos += boundary.length;
    if (buf[pos] === 45 && buf[pos + 1] === 45) break; // --
    pos += 2; // CRLF
    const headEnd = buf.indexOf('\r\n\r\n', pos);
    if (headEnd === -1) break;
    const head = buf.slice(pos, headEnd).toString('utf8');
    const next = buf.indexOf(boundary, headEnd + 4);
    if (next === -1) break;
    const data = buf.slice(headEnd + 4, next - 2);
    const name = (/name="([^"]*)"/i.exec(head) || [])[1];
    const filename = (/filename="([^"]*)"/i.exec(head) || [])[1];
    const ctype = (/content-type:\s*([^\r\n]+)/i.exec(head) || [])[1] || 'application/octet-stream';
    if (filename !== undefined) files.push({ field: name, filename, type: ctype.trim(), data });
    else fields[name] = data.toString('utf8');
    pos = next;
  }
  return { fields, files };
}
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'video/webm': '.webm', 'video/mp4': '.mp4', 'application/pdf': '.pdf', 'audio/webm': '.webm' };
function storeFile(f, sub) {
  const month = new Date().toISOString().slice(0, 7);
  const dir = path.join(MEDIA, month, sub);
  fs.mkdirSync(dir, { recursive: true });
  let ext = path.extname(f.filename || '').toLowerCase().replace(/[^.a-z0-9]/g, '');
  if (!ext) ext = EXT[f.type.split(';')[0]] || '.bin';
  const name = uid('f') + ext;
  fs.writeFileSync(path.join(dir, name), f.data);
  return {
    path: month + '/' + sub + '/' + name, field: f.field, original: f.filename, type: f.type, size: f.data.length,
    sha256: crypto.createHash('sha256').update(f.data).digest('hex')
  };
}

/* ---------------- المصادقة ---------------- */
function bearer(req) { const h = req.headers.authorization || ''; return h.startsWith('Bearer ') ? h.slice(7) : null; }
function mobileAuth(req) {
  const t = bearer(req); if (!t) return null;
  const s = db.sessions.find(x => x.token === t);
  if (!s) return null;
  const e = db.employees.find(x => x.id === s.employeeId && x.active !== false);
  if (!e) return null;
  s.lastSeen = nowIso();
  return { session: s, employee: e };
}
function adminAuth(req, url) {
  const t = bearer(req) || url.searchParams.get('t');
  return !!(t && db.adminSessions.find(x => x.token === t && Date.parse(x.expires) > Date.now()));
}
function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function erpAuth(req, url) {
  const k = req.headers['x-api-key'] || url.searchParams.get('key');
  return !!(k && config.erpApiKey && safeEq(k, config.erpApiKey));
}
/* ---------------- الصلاحيات حسب الاختصاص ---------------- */
// كل خاصية في التطبيق الموحد لها صلاحية، ويتحقق منها الخادم (لا الواجهة فقط)
const PERMS = {
  attendance: 'الحضور والمهام الميدانية (باركود + سيلفي)',
  survey: 'تطبيق الكشف',
  execution: 'تطبيق التنفيذ',
  obstacles: 'الإبلاغ عن المعوقات (فيديو)',
  reports: 'رفع التقارير والاستمارات',
  erp: 'منظومة ERP (الإدارات)',
  attadmin: 'إدارة رموز الحضور (إصدار الرمز وتصديره)'
};
// صلاحيات تُمنح لأي موظف بغض النظر عن ملفه، من الإعدادات
const EXTRA_PERMS = ['attadmin'];
// الملفات الجاهزة: تُختار تلقائياً من الإدارة/القسم والعنوان الوظيفي، ويمكن تغييرها لكل موظف
const PROFILES = {
  management: { t: 'الإدارة العليا / مدير', perms: Object.keys(PERMS) },
  supervisor: { t: 'الإشراف والتنفيذ', perms: ['attendance', 'survey', 'execution', 'obstacles', 'reports', 'erp'] },
  inspector: { t: 'موظف كشف (التصميم)', perms: ['attendance', 'survey', 'obstacles', 'reports'] },
  executor: { t: 'فريق التنفيذ الميداني', perms: ['attendance', 'execution', 'obstacles', 'reports'] },
  engineer: { t: 'مهندس ميداني (كشف + تنفيذ)', perms: ['attendance', 'survey', 'execution', 'obstacles', 'reports'] },
  office: { t: 'موظف إدارة / مكتب', perms: ['erp'] },
  custom: { t: 'مخصّص', perms: [] }
};
function autoProfile(e) {
  const d = String(e.department || ''), j = String(e.jobTitle || ''), x = d + ' ' + j;
  if (/الإدارة العليا|المدير العام|المدير المفوض|المدير المفوّض/.test(x) || /^مدير|\sمدير/.test(' ' + j)) return 'management';
  // أدوار ERP الميدانية لها الأولوية على القسم: «موظف الكشف» (survey-officer) و«موظف التنفيذ» (execution-officer)
  const r = (e.erpRoles || []).join(' ');
  const sv = /survey-officer|موظف الكشف/.test(r), ex = /execution-officer|موظف التنفيذ|موظف تنفيذ/.test(r);
  if (sv && ex) return 'engineer';
  if (sv) return 'inspector';
  if (ex) return 'executor';
  // نوع الموظف المحدد في ERP: «موظف ميداني» أو «موظف إداري» (يسبق الاستنتاج من القسم والعنوان الوظيفي)
  if (/field-employee|موظف ميداني/.test(r)) return 'executor';
  if (/office-employee|موظف إداري|موظف اداري/.test(r)) return 'office';
  if (/الإشراف/.test(x)) return 'supervisor';
  if (/التصميم|كشف|مسّاح|مساح/.test(x)) return 'inspector';
  if (/التنفيذ|العمليات|المقاولات|الطاقة المتجددة|فني|كهربائي|نصّاب|نصاب|عامل|سائق/.test(x)) return 'executor';
  if (/الهندسية|مهندس/.test(x)) return 'engineer';
  return 'office';
}
function profileOf(e) { return PROFILES[e.profile] ? e.profile : autoProfile(e); }
// الانتماء لأكثر من وحدة تنظيمية: الوحدات الإضافية المحددة من لوحة «المستخدمون» في ERP (تُحفظ في db.extraUnits)
function extraUnitNames(e) { const m = db.extraUnits || {}; const l = (e && e.erpUser && m[String(e.erpUser).toLowerCase()]) || []; return l.map(u => String(u.nameAr || '')).filter(Boolean); }
function permsOf(e) {
  const pr = profileOf(e);
  let list = pr === 'custom' ? (e.perms || []) : PROFILES[pr].perms;
  // الملف التلقائي: صلاحيات كل وحدة ينتمي إليها المستخدم (الأساسية والإضافية)
  const xu = PROFILES[e.profile] ? [] : extraUnitNames(e);
  if (xu.length) {
    const set = new Set(list);
    xu.forEach(d => PROFILES[autoProfile(Object.assign({}, e, { department: d }))].perms.forEach(k => set.add(k)));
    list = Object.keys(PERMS).filter(k => set.has(k));
  }
  const out = list.filter(k => PERMS[k]);
  if (e.erpUser && !out.includes('erp')) out.push('erp');
  (e.extraPerms || []).forEach(k => { if (EXTRA_PERMS.includes(k) && !out.includes(k)) out.push(k); });
  if (isSysAdmin(e) && !out.includes('attadmin')) out.push('attadmin');
  // من أُضيف إلى جدول حضور فعّال أو رمز ساري يستطيع مسحه، ولو كان ملفه «موظف إداري»
  if (!out.includes('attendance') && attListed(e)) out.push('attendance');
  return out;
}
function attListed(e) { const now = Date.now(), has = x => sesHas(x, e); return !!e.id && (db.attSchedules.some(x => x.active !== false && has(x)) || db.attSessions.some(x => Date.parse(x.expiresAt) > now && has(x))); }
function can(e, k) { return permsOf(e).includes(k); }
// مدير النظام: دور مدير النظام في منظومة ERP، أو ملف «الإدارة العليا»
const SYSADMIN_RE = /(^|[\s_-])(admin|administrator|sysadmin|superadmin|super[ _-]?admin|system[ _-]?admin)($|[\s_-])|مدير النظام|مسؤول النظام|مدير المنظومة/i;
// (ملف «الإدارة العليا» المعيَّن يدوياً من لوحة الحاسبة الأم، لا المستنتج تلقائياً من العنوان الوظيفي)
function isSysAdmin(e) { return (e.erpRoles || []).some(r => SYSADMIN_RE.test(r)) || e.profile === 'management'; }
function cleanPerms(b, it) {
  if (b.profile !== undefined) it.profile = PROFILES[b.profile] ? b.profile : '';
  if (Array.isArray(b.perms)) { it.perms = b.perms.filter(k => PERMS[k]); if (!b.profile) it.profile = 'custom'; }
  if (it.profile !== 'custom') delete it.perms;
  if (Array.isArray(b.extraPerms)) it.extraPerms = b.extraPerms.filter(k => EXTRA_PERMS.includes(k));
}
function pubEmployee(e) { return { id: e.id, code: e.code, name: e.name, department: e.department, jobTitle: e.jobTitle, phone: e.phone, email: e.email || '', erpUser: e.erpUser || '', source: e.source || '', profile: profileOf(e), profileAuto: !PROFILES[e.profile], perms: permsOf(e), extraPerms: e.extraPerms || [], sysAdmin: isSysAdmin(e) }; }

/* ---------------- الإشعارات (من الإدارة الهندسية / الإدارة العليا عبر ERP) ---------------- */
function noticeFor(n, emp) { return n.active !== false && (n.audience === 'all' || (n.codes || []).includes(String(emp.code))); }
function noticesFor(emp) {
  return db.notifications.filter(n => noticeFor(n, emp)).slice(-60).reverse().map(n => ({
    id: n.id, title: n.title, body: n.body, from: n.from || '', fromUnit: n.fromUnit || '', priority: n.priority || 'normal', createdAt: n.createdAt,
    read: !!(n.reads || {})[emp.id]
  }));
}


/* ---------------- الحضور بالباركود المجدول (موظفو التنفيذ خارج الشركة) ----------------
   الإدارة تحدد: المسؤول الذي يستلم الرمز، والموظفين الذين يمسحونه، وأوقات الإصدار، ومدة الصلاحية.
   في الوقت المحدد يُصدر الخادم رمزاً جديداً لا يمكن تخمينه ويُرسَل تلقائياً إلى تطبيق المسؤول،
   ويمسحه الموظفون فيُسجَّل الحضور لحظة المسح بوقت الخادم، ثم يُطلب السيلفي مباشرة ويُضاف إلى السجل نفسه (2026-12-26). الرمز يرفضه الخادم بعد انتهاء صلاحيته.
   الرمز اليدوي يمكن أن تمتد صلاحيته إلى تاريخ لاحق؛ ما زاد على 24 ساعة (daily) يُمسح مرة واحدة كل يوم. */
const BG_MS = 3 * 3600e3; // توقيت بغداد ثابت +3
function bgParts(ms) { const d = new Date((ms == null ? Date.now() : ms) + BG_MS); return { date: d.toISOString().slice(0, 10), hm: d.toISOString().slice(11, 16), dow: d.getUTCDay() }; }
function bgToUtc(date, hm) { return new Date(Date.parse(date + 'T' + hm + ':00Z') - BG_MS); }
function hmOf(iso) { return bgParts(Date.parse(iso)).hm; }
function dmyhm(iso) { const p = bgParts(Date.parse(iso)); return p.date.split('-').reverse().join('/') + ' الساعة ' + p.hm; }
// رمز قصير (13 حرفاً) ليُقرأ بسهولة من شاشة هاتف المسؤول: A + مفتاح عشوائي + توقيع
function attCode(key) { return 'A' + key + sign('A', key).slice(0, 6); }
function parseAttCode(code) {
  const m = /^A([0-9A-F]{6})([0-9A-F]{6})$/.exec(String(code || '').trim().toUpperCase());
  if (!m) return null; return { key: m[1], valid: sign('A', m[1]).slice(0, 6) === m[2] };
}
function attNewKey() { let k; do { k = crypto.randomBytes(3).toString('hex').toUpperCase(); } while (db.attSessions.some(x => x.key === k && Date.parse(x.expiresAt) > Date.now() - 86400e3)); return k; }
function attTicket(sessId, empId, at) { return crypto.createHmac('sha256', config.secret).update('AT|' + sessId + '|' + empId + '|' + at).digest('hex').slice(0, 16); }
/* رمز يومي واحد لكل الموظفين الميدانيين (2026-12-26): يصدر كل يوم الساعة 00:00 بتوقيت بغداد، صالح 24 ساعة.
   allField: الأعضاء هم كل من دوره «موظف ميداني» أو «موظف التنفيذ» وقت المسح (الجدد يدخلون تلقائياً) + employeeIds إضافيون.
   toggle: يتناوب المسح في اليوم بلا حد للعدد: حضور ثم خروج ثم حضور… */
const FIELD_ROLE_RE = /field-employee|موظف ميداني|execution-officer|موظف التنفيذ|موظف تنفيذ/;
const ATT_GAP_MIN = process.env.ALTAKA_ATT_GAP_MIN != null ? Number(process.env.ALTAKA_ATT_GAP_MIN) : 2; // مسح جديد خلال هذه الدقائق يُعد تكراراً بالخطأ ولا يُسجَّل
function isFieldEmp(e) { return !!e && e.active !== false && (e.erpRoles || []).some(r => FIELD_ROLE_RE.test(r)); }
// x: جدول أو رمز صادر. الرمز اليومي يتبع جدوله لحظة بلحظة، فمن يُضاف إليه أو يُزال منه يتأثر رمز اليوم نفسه
function sesHas(x, e) {
  if (!e) return false; if (!x.allField) return (x.employeeIds || []).includes(e.id);
  const sc = x.scheduleId ? db.attSchedules.find(y => y.id === x.scheduleId) || x : x;
  return isFieldEmp(e) || (sc.employeeIds || []).includes(e.id);
}
function attEmployees(sc) { return db.employees.filter(e => e.active !== false && sesHas(sc, e)); }
if (!db.attSchedules.some(x => x.allField)) {
  db.attSchedules.push({ id: 'SC_FIELD_DAILY', name: 'الموظفون الميدانيون', place: '', responsibleId: '', employeeIds: [], allField: true, toggle: true, slots: [{ time: '00:00', label: 'الحضور والخروج' }], days: [], validMin: 1440, radiusM: 300, active: true, createdAt: nowIso() });
  save();
}
function attNotify(codes, title, body) {
  if (!codes.length) return;
  db.notifications.push({ id: uid('N'), createdAt: nowIso(), reads: {}, title, body, from: 'نظام الحضور', fromUnit: '', priority: 'high', audience: 'list', codes: codes.map(String), active: true, kind: 'att' });
  if (db.notifications.length > 2000) db.notifications = db.notifications.slice(-2000);
}
// تاريخ ووقت انتهاء الصلاحية بتوقيت بغداد (YYYY-MM-DDTHH:MM)
function attExpiry(b) {
  if (!b.expiresAt) return {};
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(String(b.expiresAt)), ms = m ? bgToUtc(m[1], m[2]).getTime() : NaN;
  if (isNaN(ms) || bgParts(ms).date !== m[1]) return { error: 'اختر تاريخ ووقت انتهاء الصلاحية' };
  if (ms <= Date.now()) return { error: 'تاريخ انتهاء الصلاحية يجب أن يكون بعد الوقت الحالي' };
  if (ms > Date.now() + 366 * 86400e3) return { error: 'أقصى صلاحية للرمز سنة واحدة' };
  return { ms };
}
function attIssue(sc, label, validMin, startMs, slotTime, expMs) {
  const st = startMs || Date.now(), vm = Math.max(1, Math.min(24 * 60, Number(validMin) || sc.validMin || 30));
  const exp = expMs || st + vm * 60e3;
  const resp = db.employees.find(e => e.id === sc.responsibleId);
  const ses = { id: uid('AS'), key: attNewKey(), scheduleId: sc.id, scheduleName: sc.name, place: sc.place || '', label: label || 'حضور',
    date: bgParts(st).date, slot: slotTime || null, responsibleId: sc.responsibleId, employeeIds: attEmployees(sc).map(e => e.id), allField: !!sc.allField, toggle: !!sc.toggle, radiusM: sc.radiusM || 300,
    startsAt: new Date(st).toISOString(), expiresAt: new Date(exp).toISOString(), daily: exp - st > 24 * 3600e3, createdAt: nowIso() };
  db.attSessions.push(ses);
  if (db.attSessions.length > 5000) db.attSessions = db.attSessions.slice(-5000);
  const until = dmyhm(ses.expiresAt);
  if (sc.toggle) attNotify([...new Set(attEmployees(sc).concat(resp || []).map(e => e.code))], 'رمز الحضور والخروج اليوم', 'صدر رمز اليوم، صالح حتى ' + until + '. امسحه من «مسح رمز الحضور»: المسح الأول يسجّل الحضور، والذي يليه الخروج، وهكذا كلما خرجت وعدت. ومع كل مسح سيلفي.');
  else if (resp) attNotify([resp.code], 'رمز ' + ses.label + ' – ' + sc.name, 'وصل رمز ' + ses.label + ' الجديد. افتح التطبيق واعرض الرمز للموظفين ليمسحوه. صالح حتى ' + until + '.');
  if (!sc.toggle) attNotify(attEmployees(sc).map(e => e.code), 'سجّل ' + ses.label + ' – ' + sc.name, 'امسح رمز ' + ses.label + ' لدى ' + (resp ? resp.name : 'المسؤول') + ' ثم التقط سيلفي' + (ses.daily ? '، كل يوم حتى ' : ' قبل ') + until + '.');
  save(); return ses;
}
function attTick() {
  const now = Date.now(), P = bgParts(now);
  db.attSchedules.filter(sc => sc.active !== false && (sc.responsibleId || sc.allField)).forEach(sc => {
    if (Array.isArray(sc.days) && sc.days.length && !sc.days.includes(P.dow)) return;
    (sc.slots || []).forEach(sl => {
      if (!/^\d\d:\d\d$/.test(sl.time || '')) return;
      const st = bgToUtc(P.date, sl.time).getTime(), vm = Number(sc.validMin) || 30;
      if (now < st || now >= st + vm * 60e3) return; // خارج نافذة الصلاحية (لا يُصدر رمز فائت)
      if (db.attSessions.some(x => x.scheduleId === sc.id && x.date === P.date && x.slot === sl.time)) return;
      attIssue(sc, sl.label, vm, st, sl.time);
    });
  });
}
setInterval(attTick, 20e3).unref(); setTimeout(attTick, 3000).unref();
// تسجيل الموظف بهذا الرمز: الرمز الممتد لأيام يُحسب لكل يوم على حدة (any: في أي يوم)
function attScanDate(ses, iso) { return ses.daily || ses.toggle ? bgParts(iso ? Date.parse(iso) : Date.now()).date : ses.date; }
function attScanOf(ses, empId, any) { const d = ses.daily && !any ? attScanDate(ses) : null; return db.attScans.find(x => x.sessionId === ses.id && x.employeeId === empId && x.status !== 'rejected' && (!d || x.date === d)); }
// ما الذي يسجّله المسح القادم لهذا الموظف بهذا الرمز؟ { label } أو { resume: سجل بلا سيلفي } أو { error }
function attDay(empId) { const d = bgParts().date; return db.attScans.filter(x => x.toggle && x.employeeId === empId && x.status !== 'rejected' && x.date === d); }
function attIsOut(empId) { const L = attDay(empId); return !!L.length && L[L.length - 1].label !== 'حضور'; } // آخر تسجيل اليوم خروج
function attNext(ses, empId) {
  const noPic = x => !x.files.some(f => f.field === 'selfie');
  if (!ses.toggle) {
    const old = attScanOf(ses, empId); if (!old) return { label: ses.label };
    return noPic(old) ? { resume: old, error: 'سجّلت ' + ses.label + ' وبقي السيلفي.' } : { error: 'سجّلت ' + ses.label + ' بهذا الرمز ' + (ses.daily ? 'اليوم' : 'مسبقاً') + '.' };
  }
  const L = attDay(empId), last = L[L.length - 1]; if (!last) return { label: 'حضور' };
  const near = Date.now() - Date.parse(last.checkedAt) < ATT_GAP_MIN * 60e3;
  if (noPic(last) && near) return { resume: last, error: 'سجّلت ' + last.label + ' وبقي السيلفي.' };
  const next = last.label === 'حضور' ? 'خروج' : 'حضور';
  if (near) return { error: 'سجّلت ' + last.label + ' الساعة ' + hmOf(last.checkedAt) + '. يمكنك تسجيل ' + next + ' بعد دقيقتين من آخر مسح.' };
  return { label: next };
}
function attGpsFlags(rec, ses) {
  const g = rec.gps || {}, flags = [];
  if (g.lat == null) flags.push('الموقع غير متوفر');
  else if (ses.issuerGps && !ses.daily) { rec.distanceM = distM(g.lat, g.lng, ses.issuerGps.lat, ses.issuerGps.lng); if (rec.distanceM > (ses.radiusM || 300) + (g.accuracy || 0)) flags.push('بعيد عن موقع المسؤول (' + rec.distanceM + ' م)'); }
  if (g.mock) flags.push('موقع وهمي (Mock Location)');
  return flags;
}
function attFor(emp) {
  const now = Date.now(), live = db.attSessions.filter(x => Date.parse(x.expiresAt) > now && Date.parse(x.startsAt) <= now + 60e3);
  const today = bgParts(now).date;
  return {
    mine: db.attScans.filter(x => x.employeeId === emp.id && x.status === 'accepted' && bgParts(Date.parse(x.checkedAt)).date === today).map(x => ({ label: x.label, at: x.checkedAt })), // تسجيلات اليوم
    issue: live.filter(x => x.responsibleId === emp.id || (x.allField && sesHas(x, emp))).map(x => {
      const list = x.responsibleId === emp.id ? attEmployees(x) : []; // أسماء الزملاء وحالتهم للمسؤول فقط
      return { id: x.id, code: attCode(x.key), label: x.label, name: x.scheduleName, place: x.place, startsAt: x.startsAt, expiresAt: x.expiresAt, daily: !!x.daily, shared: x.responsibleId !== emp.id, toggle: !!x.toggle,
        people: list.map(e => ({ name: e.name, done: x.toggle ? attDay(e.id).length > 0 : !!attScanOf(x, e.id) })) };
    }),
    due: live.filter(x => sesHas(x, emp) && attNext(x, emp.id).label && !(x.toggle && attIsOut(emp.id))).map(x => {
      const r = db.employees.find(e => e.id === x.responsibleId) || {};
      return { id: x.id, label: attNext(x, emp.id).label, toggle: !!x.toggle, name: x.scheduleName, place: x.place, responsible: r.name || '', expiresAt: x.expiresAt };
    })
  };
}
function attCheck(emp, code) {
  const c = parseAttCode(code);
  if (!c) return { error: 'هذا ليس رمز حضور. امسح الرمز الظاهر في تطبيق المسؤول.' };
  if (!c.valid) return { error: 'رمز غير صالح (التوقيع لا يطابق).' };
  const ses = db.attSessions.find(x => x.key === c.key);
  if (!ses) return { error: 'رمز غير معروف.' };
  if (Date.now() < Date.parse(ses.startsAt) - 60e3) return { error: 'لم يبدأ وقت هذا الرمز بعد.' };
  if (Date.now() >= Date.parse(ses.expiresAt)) return { error: 'انتهت صلاحية هذا الرمز (' + dmyhm(ses.expiresAt) + '). اطلب من المسؤول الرمز الجديد.' };
  if (!sesHas(ses, emp)) return { error: 'لست ضمن الموظفين المحددين لهذا الرمز. راجع المسؤول أو الإدارة.' };
  const n = attNext(ses, emp.id); if (!n.label) return { error: n.error, resume: n.resume };
  return { ses, label: n.label };
}

/* ---------------- منطق المهام والخطوات ---------------- */
const STEPS = [
  { k: 'wh_in', t: 'الحضور – الوصول إلى المخزن', code: 'W' },
  { k: 'wh_out', t: 'استلام المعدات ومغادرة المخزن', code: 'W' },
  { k: 'site_in', t: 'الوصول إلى موقع الزبون', code: 'T' },
  { k: 'site_done', t: 'إتمام العمل عند الزبون', code: 'T' },
  { k: 'wh_return', t: 'إرجاع المعدات إلى المخزن – الانصراف', code: 'W' }
];
// تقدّم المهام: فهرس الأحداث حسب المهمة في مرور واحد (بدل مسح كل الأحداث لكل مهمة)
function progressIndex(taskIds) {
  const idx = new Map(); taskIds.forEach(id => idx.set(id, []));
  db.events.forEach(e => { const l = e.employeeId && idx.get(e.taskId); if (l) l.push({ step: e.step, employeeId: e.employeeId, at: e.deviceTime, serverAt: e.receivedAt }); });
  return idx;
}
function taskForMobile(t, idx) {
  return Object.assign({}, t, {
    siteCode: makeCode('T', taskKey(t)),
    progress: (idx || progressIndex([t.id])).get(t.id) || []
  });
}
function tasksForMobile(emp) {
  const list = db.tasks.filter(t => t.status !== 'cancelled' && t.status !== 'closed' && (t.assignees || []).includes(emp.id));
  const idx = progressIndex(list.map(t => t.id));
  return list.map(t => taskForMobile(t, idx));
}
function bootstrapFor(emp) {
  return {
    serverTime: nowIso(),
    employee: pubEmployee(emp),
    company: config.company,
    steps: STEPS,
    warehouses: db.warehouses.filter(w => w.active !== false).map(w => ({ id: w.id, name: w.name, lat: w.lat, lng: w.lng, radiusM: w.radiusM || config.defaultRadiusM, code: makeCode('W', w.id) })),
    equipment: db.equipment.filter(x => x.active !== false),
    tasks: can(emp, 'attendance') ? tasksForMobile(emp) : [],
    perms: permsOf(emp), permNames: PERMS, erpUrl: config.erpPublicUrl || '', erpUser: emp.erpUser || '', erpPath: '/erp/',
    notifications: noticesFor(emp),
    att: attFor(emp),
    org: officeApi.orgOf(emp)
  };
}

function evaluateEvent(ev, emp) {
  const flags = [];
  const code = parseCode(ev.code);
  const task0 = db.tasks.find(t => t.id === ev.taskId);
  const step = STEPS.find(s => s.k === ev.step);
  if (!step) flags.push('خطوة غير معروفة');
  if (!code) flags.push('باركود بصيغة غير معروفة');
  else {
    if (!code.valid) flags.push('توقيع الباركود غير صحيح (باركود مزوّر)');
    if (step && code.kind !== step.code) flags.push('نوع الباركود لا يطابق الخطوة');
    if (step && step.code === 'T' && task0 && code.id !== taskKey(task0)) flags.push('باركود الزبون لا يعود لهذه المهمة');
  }
  const task = db.tasks.find(t => t.id === ev.taskId);
  if (!task) flags.push('المهمة غير موجودة');
  else if (!(task.assignees || []).includes(emp.id)) flags.push('الموظف غير مكلّف بهذه المهمة');
  // الموقع الجغرافي
  let target = null;
  if (code && code.kind === 'W') target = db.warehouses.find(w => w.id === code.id);
  if (code && code.kind === 'T') target = task;
  const g = ev.gps || {};
  if (g.lat == null) flags.push('لا يوجد موقع جغرافي');
  else {
    if (g.accuracy > 150) flags.push('دقة الموقع ضعيفة (' + Math.round(g.accuracy) + ' م)');
    if (target && target.lat != null) {
      const d = distM(g.lat, g.lng, target.lat, target.lng);
      ev.distanceM = d;
      const r = target.radiusM || config.defaultRadiusM;
      if (d != null && d > r) flags.push('خارج النطاق الجغرافي بمسافة ' + d + ' م');
    }
  }
  // الوقت
  const skew = Math.abs((Date.parse(ev.deviceTime) || 0) - (Date.parse(ev.correctedTime || ev.deviceTime) || 0)) / 1000;
  if (skew > config.maxClockSkewSec) flags.push('ساعة الهاتف مختلفة عن الخادم بـ ' + Math.round(skew / 60) + ' دقيقة');
  const integ = ev.integrity || {};
  if (integ.autoTime === false) flags.push('ضبط الوقت التلقائي مغلق في الهاتف');
  if (integ.mockLocation === true) flags.push('موقع وهمي (Mock location)');
  if (integ.source && integ.source !== 'live-camera') flags.push('السيلفي ليس من الكاميرا المباشرة');
  // التسلسل
  const prev = db.events.filter(e => e.taskId === ev.taskId && e.employeeId === emp.id).map(e => e.step);
  const idx = STEPS.findIndex(s => s.k === ev.step);
  if (idx > 0 && !prev.includes(STEPS[idx - 1].k)) flags.push('تم تخطي خطوة سابقة');
  if (prev.includes(ev.step)) flags.push('الخطوة مسجّلة مسبقاً');
  return flags;
}

/* ---------------- الملفات الثابتة ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webm': 'video/webm', '.mp4': 'video/mp4', '.pdf': 'application/pdf', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
// أنواع تُعرض داخل المتصفح بأمان من ملفات رفعها المستخدمون؛ غيرها (HTML/SVG/…) يُنزَّل كملف فلا يُنفَّذ على أصل البوابة
const INLINE_SAFE = /^(image\/(jpeg|png|webp|gif)|video\/(webm|mp4)|audio\/|application\/pdf)/;
function serveFile(req, res, file, opts) {
  opts = opts || {};
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, { error: 'not_found' });
    let type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const base = { 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' };
    if (opts.untrusted && !INLINE_SAFE.test(type)) {
      // HTML أو SVG أو غيرها مرفوعة من مستخدم: تُنزَّل ولا تُعرض، ومعزولة إن فُتحت
      type = 'application/octet-stream'; base['Content-Disposition'] = 'attachment';
      base['Content-Security-Policy'] = "sandbox; default-src 'none'";
    }
    base['Content-Type'] = type;
    const stream = (o) => {
      const rs = fs.createReadStream(file, o);
      rs.on('error', () => { if (!res.headersSent) send(res, 500, { error: 'read_failed' }); else res.destroy(); });
      res.on('close', () => rs.destroy());
      rs.pipe(res);
    };
    const range = req.headers.range;
    const m = range && /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
    if (m && (m[1] || m[2])) {
      // bytes=S-E · bytes=S- · bytes=-N (آخر N بايت)
      let s, e;
      if (m[1]) { s = Number(m[1]); e = m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1; }
      else { s = Math.max(0, st.size - Number(m[2])); e = st.size - 1; }
      if (!st.size || s >= st.size || s > e) {
        res.writeHead(416, Object.assign(base, { 'Content-Range': 'bytes */' + st.size }));
        return res.end();
      }
      res.writeHead(206, Object.assign(base, { 'Content-Range': `bytes ${s}-${e}/${st.size}`, 'Content-Length': e - s + 1 }));
      if (req.method === 'HEAD') return res.end();
      stream({ start: s, end: e });
    } else {
      res.writeHead(200, Object.assign(base, { 'Content-Length': st.size, 'Cache-Control': /\.(html|js|css|json|webmanifest)$/.test(file) ? 'no-cache' : 'max-age=86400' }));
      if (req.method === 'HEAD') return res.end();
      stream();
    }
  });
}
// هل المسار داخل المجلد (بلا خروج منه ولا مجلد مجاور يبدأ بالاسم نفسه)؟
function inside(dir, f) { const d = path.normalize(dir); return f === d || f.startsWith(d.endsWith(path.sep) ? d : d + path.sep); }

/* ---------------- CSV ---------------- */
function csv(rows) {
  // حماية من حقن الصيغ في Excel: نص يبدأ بـ = + - @ (وليس رقماً) يُسبق بـ ' فلا يُنفَّذ كصيغة
  const esc = v => { v = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(v) && !/^[-+]?\d+(\.\d+)?$/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return '﻿' + rows.map(r => r.map(esc).join(',')).join('\r\n');
}
function attendanceRows() {
  const rows = [['التاريخ', 'الوقت (الهاتف)', 'وقت الاستلام (الخادم)', 'كود الموظف', 'اسم الموظف', 'القسم', 'المهمة', 'الزبون', 'الخطوة', 'خط العرض', 'خط الطول', 'الدقة م', 'المسافة م', 'الملاحظات الأمنية', 'رابط الخريطة']];
  db.events.slice().sort((a, b) => (a.deviceTime > b.deviceTime ? 1 : -1)).forEach(e => {
    const emp = db.employees.find(x => x.id === e.employeeId) || {};
    const t = db.tasks.find(x => x.id === e.taskId) || {};
    const st = STEPS.find(s => s.k === e.step) || {};
    const g = e.gps || {};
    const d = new Date(e.correctedTime || e.deviceTime);
    rows.push([d.toLocaleDateString('en-CA', { timeZone: 'Asia/Baghdad' }), d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Baghdad' }), e.receivedAt, emp.code, emp.name, emp.department, t.title || t.id, t.customerName, st.t, g.lat, g.lng, g.accuracy, e.distanceM, (e.flags || []).join(' | '), g.lat != null ? `https://maps.google.com/?q=${g.lat},${g.lng}` : '']);
  });
  return rows;
}

/* ---------------- الموجّه ---------------- */
const routes = [];
function route(method, pattern, handler) {
  const keys = []; const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, handler });
}

/* ===== واجهة الهاتف ===== */
route('GET', '/api/mobile/ping', (req, res) => send(res, 200, { ok: true, serverTime: nowIso(), company: config.company, app: 'altaka-field-gateway', version: 3, erpUrl: config.erpPublicUrl || '' }));

/* ---------------- الوصول من الإنترنت (Tailscale Funnel أو Cloudflare Tunnel) ---------------- */
// الطلب القادم من الإنترنت يمر عبر وسيط (Funnel / النفق) فيحمل ترويساته؛ لوحة الإدارة وواجهة ERP تبقيان لشبكة الشركة فقط
function viaTunnel(req) {
  const h = req.headers;
  return !!(h['tailscale-funnel-request'] || h['cf-connecting-ip'] || h['cf-ray'] || h['x-forwarded-for']);
}
function clientIp(req) {
  const h = req.headers, xff = String(h['x-forwarded-for'] || '').split(',')[0].trim();
  return String(h['cf-connecting-ip'] || xff || req.socket.remoteAddress || '');
}
// حماية الرمز السري من التخمين: 5 محاولات خاطئة للموظف ← قفل 15 دقيقة، و30 محاولة من العنوان نفسه
const fails = new Map();
function tooMany(key, max) { const f = fails.get(key); return f && f.n >= max && Date.now() < f.until; }
function failed(key) { const f = fails.get(key); const n = f && Date.now() < f.until ? f.n + 1 : 1; fails.set(key, { n, until: Date.now() + 15 * 60e3 }); }
setInterval(() => { const now = Date.now(); for (const [k, f] of fails) if (now > f.until) fails.delete(k); }, 10 * 60e3).unref();

route('POST', '/api/mobile/login', async (req, res) => {
  // دخول واحد: الرقم الوظيفي + الرمز السري (الميدان) أو اسم مستخدم ERP + كلمة المرور (المنظومة + الميدان)
  const b = await readJson(req, MAX_LOGIN);
  const user = String(b.user || b.code || '').trim(), pass = String(b.pass || b.pin || ''), ip = 'ip:' + clientIp(req);
  if (!user || !pass) return send(res, 400, { error: 'missing', message: 'اكتب اسم المستخدم وكلمة المرور' });
  const fk = 'emp:' + user.toLowerCase();
  if (tooMany(fk, 5) || tooMany(ip, 30)) return send(res, 429, { error: 'locked', message: 'محاولات خاطئة كثيرة — حاول بعد 15 دقيقة أو راجع الإدارة' });
  let e = db.employees.find(x => String(x.code) === user && x.active !== false && x.pinHash);
  let via = 'pin', sso = null;
  if (!e || !checkPin(pass, e.pinHash)) {
    const r = await erpLogin(user, pass, b.mfaCode);
    if (!r.ok) {
      if (r.error === 'mfa_required') return send(res, 401, r);
      if (r.error === 'erp_unreachable' && !e) return send(res, 502, r);
      failed(fk); failed(ip);
      return send(res, 401, { error: 'invalid_credentials', message: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
    }
    e = employeeForErp(user, r.me);
    if (e.active === false) return send(res, 403, { error: 'inactive', message: 'الحساب معطّل في التطبيق — راجع الإدارة' });
    via = 'erp'; sso = newSso(r.resp);
  }
  fails.delete(fk);
  // إعادة الدخول من الجهاز نفسه تستبدل جلسته السابقة (كانت الجلسات تتراكم بلا حد مع كل دخول)
  if (b.deviceId) db.sessions = db.sessions.filter(x => !(x.employeeId === e.id && x.via === via && x.deviceId === b.deviceId));
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions.push({ token, employeeId: e.id, via, deviceId: b.deviceId || null, device: b.device || null, createdAt: nowIso(), lastSeen: nowIso() });
  save();
  send(res, 200, Object.assign({ token, via, erpSso: sso }, bootstrapFor(e)));
});

// الدخول من داخل منظومة ERP: صفحة «العمل الميداني» داخل ERP ترسل رمز جلسة ERP الحالية،
// فتتحقق البوابة منه لدى خادم ERP وتربط المستخدم بموظفه وصلاحياته الميدانية (بلا كلمة مرور ثانية)
route('POST', '/api/mobile/login-erp-token', async (req, res) => {
  const b = await readJson(req, MAX_LOGIN); const tok = String(b.erpToken || '');
  if (!tok || tok.length > 4096) return send(res, 400, { error: 'missing', message: 'افتح العمل الميداني من داخل منظومة ERP' });
  const me = await erpCall('GET', '/api/auth/me', null, tok);
  if (me.status === 0) return send(res, 502, { error: 'erp_unreachable', message: 'تعذّر الوصول إلى خادم منظومة ERP' });
  if (me.status !== 200 || !me.json) return send(res, 401, { error: 'erp_session', message: 'انتهت جلسة منظومة ERP — سجّل الدخول مجدداً' });
  const userName = me.json.userName || me.json.username || (me.json.user && me.json.user.userName);
  if (!userName) return send(res, 502, { error: 'erp_me', message: 'تعذّر قراءة بيانات المستخدم من منظومة ERP' });
  const e = employeeForErp(String(userName), me.json);
  if (e.active === false) return send(res, 403, { error: 'inactive', message: 'حسابك معطّل في العمل الميداني — راجع الإدارة' });
  // جلسة واحدة لكل جهاز ومستخدم
  db.sessions = db.sessions.filter(x => !(x.employeeId === e.id && x.via === 'erp-embed' && x.deviceId && x.deviceId === b.deviceId));
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions.push({ token, employeeId: e.id, via: 'erp-embed', deviceId: b.deviceId || null, device: b.device || null, createdAt: nowIso(), lastSeen: nowIso() });
  save();
  send(res, 200, Object.assign({ token, via: 'erp' }, bootstrapFor(e)));
});

// فتح واجهة ERP لاحقاً (بعد إعادة تشغيل التطبيق): كلمة مرور ERP مرة واحدة ← رمز دخول لمرة واحدة
route('POST', '/api/mobile/erp-sso', async (req, res) => {
  const a = mobileAuth(req); if (!a) return send(res, 401, { error: 'unauthorized' });
  if (!can(a.employee, 'erp')) return send(res, 403, { error: 'forbidden', message: 'ليست لديك صلاحية منظومة ERP' });
  const b = await readJson(req); const user = String(b.user || a.employee.erpUser || '').trim();
  if (!user || !b.pass) return send(res, 400, { error: 'missing', message: 'اكتب كلمة مرور منظومة ERP' });
  const fk = 'emp:' + user.toLowerCase();
  if (tooMany(fk, 5)) return send(res, 429, { error: 'locked', message: 'محاولات خاطئة كثيرة — حاول بعد 15 دقيقة' });
  const r = await erpLogin(user, String(b.pass), b.mfaCode);
  if (!r.ok) { if (r.error === 'invalid_credentials') failed(fk); return send(res, r.error === 'erp_unreachable' ? 502 : 400, r); }
  if (!a.employee.erpUser) { a.employee.erpUser = user; save(); }
  send(res, 200, { ok: true, erpSso: newSso(r.resp) });
});

route('GET', '/api/mobile/bootstrap', (req, res) => {
  const a = mobileAuth(req); if (!a) return send(res, 401, { error: 'unauthorized' });
  send(res, 200, bootstrapFor(a.employee));
});

route('POST', '/api/mobile/logout', (req, res) => {
  const t = bearer(req); db.sessions = db.sessions.filter(s => s.token !== t); save(); send(res, 200, { ok: true });
});

function mobileUpload(kind, sub, build) {
  return async (req, res) => {
    const a = mobileAuth(req); if (!a) return send(res, 401, { error: 'unauthorized' });
    const NEED = { events: 'attendance', obstacles: 'obstacles', attScans: 'attendance' }[kind];
    if (NEED && !can(a.employee, NEED)) return send(res, 403, { error: 'forbidden', message: 'ليست لديك صلاحية: ' + PERMS[NEED] });
    let body;
    try { body = await readBody(req); } catch (e) { return send(res, 413, { error: 'too_large' }); }
    const mp = parseMultipart(body, req.headers['content-type']);
    let meta = {};
    try { meta = JSON.parse(mp.fields.meta || '{}'); } catch (_) { return send(res, 400, { error: 'bad_meta' }); }
    if (!meta.clientId) return send(res, 400, { error: 'missing_clientId' });
    if (kind === 'forms' || kind === 'reports') {
      const ty = meta.formType || meta.reportType;
      const need = ty === 'inspection' ? 'survey' : ty === 'execution' ? 'execution' : 'reports';
      if (!can(a.employee, need) && !(need !== 'reports' && kind === 'forms' && can(a.employee, 'attendance') && db.tasks.some(t => t.id === meta.taskId && (t.assignees || []).includes(a.employee.id))))
        return send(res, 403, { error: 'forbidden', message: 'ليست لديك صلاحية: ' + PERMS[need] });
    }
    const exist = db[kind].find(x => x.clientId === meta.clientId && x.employeeId === a.employee.id);
    if (exist) return send(res, 200, { ok: true, id: exist.id, duplicate: true, flags: exist.flags || [] });
    const files = mp.files.map(f => storeFile(f, sub));
    // تحقق من بصمة الملفات (SHA-256) المحسوبة على الهاتف
    const hashes = meta.hashes || {};
    const hashFlags = [];
    files.forEach(f => { const h = hashes[f.original]; if (h && h !== f.sha256) hashFlags.push('بصمة الملف ' + f.original + ' لا تطابق (تم تعديله)'); });
    const rec = Object.assign({}, meta, { id: uid(kind.slice(0, 2)), employeeId: a.employee.id, employeeName: a.employee.name, files, receivedAt: nowIso(), deviceId: a.session.deviceId });
    const extra = build ? build(rec, a.employee) : [];
    rec.flags = hashFlags.concat(extra || []);
    db[kind].push(rec);
    save();
    send(res, 200, { ok: true, id: rec.id, flags: rec.flags });
  };
}

route('POST', '/api/mobile/events', mobileUpload('events', 'selfies', (rec, emp) => {
  const flags = evaluateEvent(rec, emp);
  if (!rec.files.some(f => f.field === 'selfie')) flags.push('لا توجد صورة سيلفي');
  const t = db.tasks.find(x => x.id === rec.taskId);
  if (t) {
    // إذا لم تُحدَّد إحداثيات الزبون، يُعتمد موقع أول وصول مرجعاً لخطوة إتمام العمل
    if (rec.step === 'site_in' && t.lat == null && rec.gps && rec.gps.lat != null && !flags.length) {
      t.lat = rec.gps.lat; t.lng = rec.gps.lng; t.locationFrom = 'first_visit';
    }
    if (rec.step === 'wh_in' && t.status === 'assigned') t.status = 'in_progress';
    if (rec.step === 'site_done') t.status = 'work_done';
    if (rec.step === 'wh_return') { t.status = 'completed'; t.completedAt = nowIso(); }
    t.updatedAt = nowIso();
  }
  return flags;
}));

/* الحضور بالرمز المجدول */
route('GET', '/api/mobile/att', (req, res) => {
  const a = mobileAuth(req); if (!a) return send(res, 401, { error: 'unauthorized' });
  send(res, 200, Object.assign({ serverTime: nowIso() }, attFor(a.employee)));
});
route('POST', '/api/mobile/att-check', async (req, res) => {
  const a = mobileAuth(req); if (!a) return send(res, 401, { error: 'unauthorized' });
  if (!can(a.employee, 'attendance')) return send(res, 403, { error: 'forbidden', message: 'ليست لديك صلاحية: ' + PERMS.attendance });
  const b = await readJson(req); const r = attCheck(a.employee, b.code);
  if (r.error) return send(res, 400, { error: 'invalid', message: r.error });
  const at = nowIso(), resp = db.employees.find(e => e.id === r.ses.responsibleId) || {};
  send(res, 200, { ok: true, sessionId: r.ses.id, label: r.label, name: r.ses.scheduleName, place: r.ses.place, responsible: resp.name || '', expiresAt: r.ses.expiresAt, checkedAt: at, ticket: attTicket(r.ses.id, a.employee.id, at) });
});
// مسح الرمز يسجّل الحضور فوراً. إعادة مسح الرمز نفسه قبل التقاط السيلفي تعيد السجل نفسه لإكمال الصورة
route('POST', '/api/mobile/att-scan', async (req, res) => {
  const a = mobileAuth(req); if (!a) return send(res, 401, { error: 'unauthorized' });
  if (!can(a.employee, 'attendance')) return send(res, 403, { error: 'forbidden', message: 'لست ضمن الموظفين المحددين لهذا الرمز. راجع المسؤول أو الإدارة.' });
  const b = await readJson(req), out = (x, again) => send(res, 200, { ok: true, id: x.id, again, label: x.label, name: x.scheduleName, sessionId: x.sessionId, checkedAt: x.checkedAt });
  const r = attCheck(a.employee, b.code);
  if (r.resume) return out(r.resume, true);
  if (r.error) return send(res, 400, { error: 'invalid', message: r.error });
  const ses = r.ses, at = nowIso();
  const rec = { id: uid('at'), sessionId: ses.id, scheduleId: ses.scheduleId, scheduleName: ses.scheduleName, place: ses.place || '', label: r.label, toggle: !!ses.toggle, date: ses.toggle ? bgParts().date : attScanDate(ses, at), responsibleId: ses.responsibleId,
    employeeId: a.employee.id, employeeName: a.employee.name, checkedAt: at, receivedAt: at, deviceId: a.session.deviceId, status: 'accepted', via: b.via === 'gallery' ? 'gallery' : 'camera', files: [], gps: null, flags: [] };
  db.attScans.push(rec); save(); out(rec, false);
});
// السيلفي والموقع بعد تسجيل الحضور (يُرسلان من صندوق الهاتف، ولو عاد الاتصال لاحقاً)
route('POST', '/api/mobile/attSelfies', async (req, res) => {
  const a = mobileAuth(req); if (!a) return send(res, 401, { error: 'unauthorized' });
  let body; try { body = await readBody(req); } catch (e) { return send(res, 413, { error: 'too_large' }); }
  const mp = parseMultipart(body, req.headers['content-type']); let meta;
  try { meta = JSON.parse(mp.fields.meta || '{}'); } catch (_) { return send(res, 400, { error: 'bad_meta' }); }
  const rec = db.attScans.find(x => x.id === meta.scanId && x.employeeId === a.employee.id);
  if (!rec) return send(res, 404, { error: 'not_found', message: 'سجل الحضور غير موجود' });
  if (rec.files.some(f => f.field === 'selfie')) return send(res, 200, { ok: true, id: rec.id, duplicate: true, flags: rec.flags });
  const up = mp.files.find(f => f.field === 'selfie');
  if (!up) return send(res, 400, { error: 'selfie', message: 'لا توجد صورة سيلفي' });
  const f = storeFile(up, 'selfies'), h = (meta.hashes || {})[f.original], g = meta.gps || {};
  rec.files.push(f); rec.selfieAt = nowIso();
  if (g.lat != null && isFinite(g.lat) && isFinite(g.lng)) rec.gps = { lat: +g.lat, lng: +g.lng, accuracy: Math.round(+g.accuracy) || 0, mock: !!g.mock };
  rec.flags = attGpsFlags(rec, db.attSessions.find(x => x.id === rec.sessionId) || {});
  if (h && h !== f.sha256) rec.flags.push('بصمة الصورة لا تطابق (تم تعديلها)');
  save(); send(res, 200, { ok: true, id: rec.id, flags: rec.flags });
});
route('POST', '/api/mobile/att-issuer-gps', async (req, res) => {
  const a = mobileAuth(req); if (!a) return send(res, 401, { error: 'unauthorized' });
  const b = await readJson(req); const ses = db.attSessions.find(x => x.id === b.id && x.responsibleId === a.employee.id);
  if (ses && b.gps && b.gps.lat != null && (!ses.issuerGps || (b.gps.accuracy || 999) < (ses.issuerGps.accuracy || 999))) { ses.issuerGps = { lat: +b.gps.lat, lng: +b.gps.lng, accuracy: b.gps.accuracy, at: nowIso() }; save(); }
  send(res, 200, { ok: true });
});
route('POST', '/api/mobile/attScans', mobileUpload('attScans', 'selfies', (rec, emp) => {
  const flags = [], ses = db.attSessions.find(x => x.id === rec.sessionId);
  rec.status = 'accepted';
  if (!ses) { rec.status = 'rejected'; return ['جلسة حضور غير معروفة']; }
  Object.assign(rec, { scheduleId: ses.scheduleId, scheduleName: ses.scheduleName, label: attNext(ses, emp.id).label || ses.label, toggle: !!ses.toggle, date: attScanDate(ses, rec.checkedAt), responsibleId: ses.responsibleId });
  const okTicket = rec.ticket && rec.checkedAt && attTicket(ses.id, emp.id, rec.checkedAt) === rec.ticket;
  const c = parseAttCode(rec.code);
  if (!okTicket || !c || !c.valid || c.key !== ses.key) { rec.status = 'rejected'; flags.push('لم يُتحقق من الرمز عبر الخادم'); }
  else if (Date.parse(rec.checkedAt) > Date.parse(ses.expiresAt)) { rec.status = 'rejected'; flags.push('الرمز منتهي الصلاحية'); }
  if (!sesHas(ses, emp)) { rec.status = 'rejected'; flags.push('الموظف ليس ضمن قائمة هذا الرمز'); }
  if (rec.status === 'accepted' && ses.toggle && !attNext(ses, emp.id).label) { rec.status = 'rejected'; flags.push('تسجيل مكرر'); }
  if (rec.status === 'accepted' && !ses.toggle && db.attScans.some(x => x !== rec && x.sessionId === ses.id && x.employeeId === emp.id && x.status === 'accepted' && (!ses.daily || x.date === rec.date))) { rec.status = 'rejected'; flags.push('تسجيل مكرر'); }
  if (!rec.files.some(f => f.field === 'selfie')) { rec.status = 'rejected'; flags.push('لا توجد صورة سيلفي'); } // السيلفي إلزامي
  flags.push(...attGpsFlags(rec, ses));
  if (rec.status === 'accepted' && Date.now() - Date.parse(ses.expiresAt) > 5 * 60e3) flags.push('وصل متأخراً بسبب ضعف الاتصال (مُسح في الوقت)');
  return flags;
}));

/* إدارة رموز الحضور من داخل منظومة ERP / التطبيق (صلاحية attadmin) */
function attAdm(req, res) { const a = mobileAuth(req); if (!a) { send(res, 401, { error: 'unauthorized' }); return null; }
  if (!can(a.employee, 'attadmin')) { send(res, 403, { error: 'forbidden', message: 'ليست لديك صلاحية: ' + PERMS.attadmin }); return null; } return a; }
function attLog(a, what) { (db.attLog = db.attLog || []).push({ at: nowIso(), by: a.employee.id, byName: a.employee.name, what }); if (db.attLog.length > 3000) db.attLog = db.attLog.slice(-3000); }
route('GET', '/api/mobile/attadm', (req, res) => {
  const a = attAdm(req, res); if (!a) return;
  const today = bgParts().date, now = Date.now();
  send(res, 200, { serverTime: nowIso(), canGrant: isSysAdmin(a.employee),
    employees: db.employees.filter(e => e.active !== false).map(e => ({ id: e.id, code: e.code, name: e.name, department: e.department, jobTitle: e.jobTitle, profile: profileOf(e), attadmin: can(e, 'attadmin'), fixed: can(e, 'attadmin') && !(e.extraPerms || []).includes('attadmin') })),
    schedules: db.attSchedules.filter(x => x.active !== false || x.allField).map(x => Object.assign({}, x, { count: attEmployees(x).length })).sort((x, y) => (y.allField ? 1 : 0) - (x.allField ? 1 : 0)),
    sessions: db.attSessions.filter(x => x.date === today || Date.parse(x.expiresAt) > now).slice(-200).map(x => { const L = attEmployees(x).map(e => e.id);
      return Object.assign({}, x, { code: attCode(x.key), employeeIds: L, done: L.filter(id => x.toggle ? attDay(id).length > 0 : attScanOf(x, id)), out: x.toggle ? L.filter(attIsOut) : [] }); }),
    scans: db.attScans.slice(-150).reverse().map(x => ({ id: x.id, employeeName: x.employeeName, label: x.label, scheduleName: x.scheduleName, checkedAt: x.checkedAt || x.receivedAt, status: x.status, flags: x.flags || [], distanceM: x.distanceM, gps: x.gps, selfie: ((x.files || []).find(f => f.field === 'selfie') || {}).path || null })) });
});
route('POST', '/api/mobile/attadm/schedule', async (req, res) => {
  const a = attAdm(req, res); if (!a) return;
  const b = await readJson(req); let it = b.id ? db.attSchedules.find(x => x.id === b.id) : null; const isNew = !it;
  if (isNew) it = { id: uid('SC'), createdAt: nowIso(), createdBy: a.employee.id };
  if (isNew) it.active = true;
  const err = cleanSchedule(it, b); if (err) return send(res, 400, { error: 'invalid', message: err });
  it.updatedAt = nowIso(); if (isNew) db.attSchedules.push(it); attLog(a, (isNew ? 'إنشاء' : 'تعديل') + ' جدول ' + it.name); save(); send(res, 200, { ok: true, item: it });
});
route('POST', '/api/mobile/attadm/disable', async (req, res) => {
  const a = attAdm(req, res); if (!a) return;
  const b = await readJson(req); const it = db.attSchedules.find(x => x.id === b.id); if (it) { it.active = false; attLog(a, 'تعطيل جدول ' + it.name); save(); } send(res, 200, { ok: true });
});
route('POST', '/api/mobile/attadm/issue', async (req, res) => {
  const a = attAdm(req, res); if (!a) return;
  const b = await readJson(req); const sc = db.attSchedules.find(x => x.id === b.scheduleId && x.active !== false);
  if (!sc) return send(res, 404, { error: 'not_found', message: 'الجدول غير موجود' });
  const ex = attExpiry(b); if (ex.error) return send(res, 400, { error: 'expiresAt', message: ex.error });
  const ses = attIssue(sc, sc.toggle ? 'الحضور والخروج' : String(b.label || 'حضور').slice(0, 40), b.validMin || sc.validMin, null, null, ex.ms); ses.issuedBy = a.employee.id; attLog(a, 'إصدار رمز ' + ses.label + ' – ' + sc.name); save();
  send(res, 200, { ok: true, session: Object.assign({}, ses, { code: attCode(ses.key) }) });
});
route('POST', '/api/mobile/attadm/cancel', async (req, res) => {
  const a = attAdm(req, res); if (!a) return;
  const b = await readJson(req); const ses = db.attSessions.find(x => x.id === b.id);
  if (ses && Date.parse(ses.expiresAt) > Date.now()) { ses.expiresAt = nowIso(); ses.cancelled = true; attLog(a, 'إلغاء رمز ' + ses.label + ' – ' + ses.scheduleName); save(); }
  send(res, 200, { ok: true });
});
route('POST', '/api/mobile/attadm/export', async (req, res) => {
  const a = attAdm(req, res); if (!a) return;
  const b = await readJson(req); const ses = db.attSessions.find(x => x.id === b.id); if (ses) { attLog(a, 'تصدير رمز ' + ses.label + ' – ' + ses.scheduleName + ' (' + (b.how || '') + ')'); save(); }
  send(res, 200, { ok: true });
});
route('POST', '/api/mobile/attadm/grant', async (req, res) => {
  const a = attAdm(req, res); if (!a) return;
  if (!isSysAdmin(a.employee)) return send(res, 403, { error: 'forbidden', message: 'منح الصلاحية لمدير النظام فقط' });
  const b = await readJson(req); const e = db.employees.find(x => x.id === b.employeeId); if (!e) return send(res, 404, { error: 'not_found' });
  const x = new Set(e.extraPerms || []); b.on ? x.add('attadmin') : x.delete('attadmin'); e.extraPerms = [...x];
  attLog(a, (b.on ? 'منح' : 'سحب') + ' صلاحية إدارة رموز الحضور: ' + e.name); save(); send(res, 200, { ok: true, attadmin: can(e, 'attadmin') });
});
route('GET', '/api/mobile/attadm/selfie/:id', (req, res, url, p) => {
  const a = attAdm(req, res); if (!a) return;
  const x = db.attScans.find(y => y.id === p.id), f = x && (x.files || []).find(y => y.field === 'selfie'); if (!f) return send(res, 404, { error: 'not_found' });
  const fp = path.normalize(path.join(MEDIA, f.path)); if (!inside(MEDIA, fp)) return send(res, 403, { error: 'forbidden' });
  return serveFile(req, res, fp, { untrusted: true });
});
route('GET', '/api/mobile/attadm/csv', (req, res) => { const a = attAdm(req, res); if (!a) return; send(res, 200, csv(attScanRows()), { 'Content-Type': 'text/csv; charset=utf-8' }); });
route('POST', '/api/mobile/forms', mobileUpload('forms', 'forms'));
route('POST', '/api/mobile/obstacles', mobileUpload('obstacles', 'obstacles', rec => {
  const t = db.tasks.find(x => x.id === rec.taskId);
  if (t) { t.hasObstacle = true; t.updatedAt = nowIso(); }
  return [];
}));
route('POST', '/api/mobile/reports', mobileUpload('reports', 'reports'));

// الإشعارات: جلب خفيف (كل دقيقة من التطبيق) وتأكيد القراءة
route('GET', '/api/mobile/notifications', (req, res) => {
  const a = mobileAuth(req); if (!a) return send(res, 401, { error: 'unauthorized' });
  send(res, 200, { serverTime: nowIso(), notifications: noticesFor(a.employee) });
});
route('POST', '/api/mobile/notifications/read', async (req, res) => {
  const a = mobileAuth(req); if (!a) return send(res, 401, { error: 'unauthorized' });
  const b = await readJson(req); const ids = Array.isArray(b.ids) ? b.ids : [];
  let n = 0;
  db.notifications.forEach(x => { if (ids.includes(x.id) && noticeFor(x, a.employee)) { x.reads = x.reads || {}; if (!x.reads[a.employee.id]) { x.reads[a.employee.id] = nowIso(); x.updatedAt = nowIso(); n++; } } });
  if (n) save();
  send(res, 200, { ok: true, marked: n });
});

route('GET', '/api/mobile/history', (req, res) => {
  const a = mobileAuth(req); if (!a) return send(res, 401, { error: 'unauthorized' });
  const mine = k => db[k].filter(x => x.employeeId === a.employee.id).map(x => ({ id: x.id, clientId: x.clientId, step: x.step, taskId: x.taskId, at: x.deviceTime || x.createdAt, flags: x.flags, title: x.title }));
  send(res, 200, { events: mine('events'), forms: mine('forms'), obstacles: mine('obstacles'), reports: mine('reports') });
});

/* ===== هل الطلب من الحاسبة الأم نفسها؟ (لوحة القيادة تظهر على الحاسبة الأم فقط) =====
   الواجهة على الحاسبة الأم تتصل بـ http://127.0.0.1:8780 مباشرة، وهذا غير ممكن من أي جهاز آخر */
route('GET', '/api/mobile/host', (req, res) => {
  const ip = String(req.socket.remoteAddress || '');
  send(res, 200, { app: 'altaka-field-gateway', host: !viaTunnel(req) && /^(127\.|::1$|::ffff:127\.)/.test(ip) });
});

/* ===== المكتب: الإدارات، دورة المشروع، التقارير الدورية، البروتوكول وخطة العمل (office.js) ===== */
const officeApi = require('./office')({
  route, send, readJson, readBody, parseMultipart, storeFile, mobileAuth, can, isSysAdmin, serveFile, uid, nowIso, MEDIA, DATA,
  db: () => db, save: () => save()
});

/* ===== لوحة الإدارة ===== */
route('POST', '/api/admin/login', async (req, res) => {
  const b = await readJson(req, MAX_LOGIN);
  const ip = 'admin:' + clientIp(req);
  if (tooMany(ip, 5)) return send(res, 429, { error: 'locked', message: 'محاولات خاطئة كثيرة — حاول بعد 15 دقيقة' });
  if (String(b.user || '') !== config.adminUser || !checkPin(String(b.pass || ''), config.adminPassHash)) { failed(ip); return send(res, 401, { error: 'invalid' }); }
  fails.delete(ip);
  const token = crypto.randomBytes(24).toString('hex');
  db.adminSessions = db.adminSessions.filter(s => Date.parse(s.expires) > Date.now());
  db.adminSessions.push({ token, expires: new Date(Date.now() + 12 * 3600e3).toISOString() });
  save();
  send(res, 200, { token, mustChangePass: !!config.mustChangeAdminPass });
});
// الرابط العام (Tailscale Funnel أو Cloudflare Tunnel) الذي يكتبه الموظفون خارج الشركة
route('POST', '/api/admin/public-url', async (req, res, url) => {
  if (!adminAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
  const b = await readJson(req);
  const ok = v => !v || /^https:\/\/[a-z0-9.-]+$/i.test(v);
  let u = b.publicUrl === undefined ? config.publicUrl : String(b.publicUrl || '').trim().replace(/\/+$/, '');
  let e = b.erpPublicUrl === undefined ? config.erpPublicUrl : String(b.erpPublicUrl || '').trim().replace(/\/+$/, '');
  if (!ok(u) || !ok(e)) return send(res, 400, { error: 'bad', message: 'اكتب الرابط بصيغة https://app.altaka-field.com' });
  config.publicUrl = u; config.erpPublicUrl = e; fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
  send(res, 200, { ok: true, publicUrl: u, erpPublicUrl: e });
});
route('POST', '/api/admin/password', async (req, res, url) => {
  if (!adminAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
  const b = await readJson(req);
  if (!b.pass || String(b.pass).length < 6) return send(res, 400, { error: 'short', message: 'كلمة المرور 6 أحرف على الأقل' });
  config.adminPassHash = hashPin(b.pass); config.mustChangeAdminPass = false;
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
  send(res, 200, { ok: true });
});
route('GET', '/api/admin/all', (req, res, url) => {
  if (!adminAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
  send(res, 200, {
    serverTime: nowIso(), steps: STEPS, company: config.company, erpApiKey: config.erpApiKey, publicUrl: config.publicUrl || '', erpPublicUrl: config.erpPublicUrl || '', permNames: PERMS, profiles: Object.fromEntries(Object.entries(PROFILES).map(([k, v]) => [k, { t: v.t, perms: v.perms }])),
    employees: db.employees.map(e => Object.assign(pubEmployee(e), { active: e.active !== false, hasPin: !!e.pinHash })),
    warehouses: db.warehouses.map(w => Object.assign({}, w, { code: makeCode('W', w.id) })),
    equipment: db.equipment,
    tasks: db.tasks.map(t => Object.assign({}, t, { siteCode: makeCode('T', taskKey(t)) })),
    events: db.events, forms: db.forms, obstacles: db.obstacles, reports: db.reports,
    updater: updaterStatus(),
    attSchedules: db.attSchedules, attSessions: db.attSessions.slice(-400).map(x => Object.assign({}, x, { code: attCode(x.key) })), attScans: db.attScans.slice(-1500)
  });
});

function crud(coll, prefix, clean) {
  route('POST', '/api/admin/' + coll, async (req, res, url) => {
    if (!adminAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
    const b = await readJson(req);
    let item = b.id ? db[coll].find(x => x.id === b.id) : null;
    const isNew = !item;
    if (isNew) { item = { id: b.customId || (coll === 'warehouses' ? 'WH' + (db.warehouses.length + 1) : uid(prefix)), createdAt: nowIso() }; if (coll === 'tasks') item.no = nextNo(db.tasks, 1001); }
    const err = clean(item, b, isNew);
    if (err) return send(res, 400, { error: 'invalid', message: err });
    item.updatedAt = nowIso();
    if (isNew) db[coll].push(item);
    save();
    send(res, 200, { ok: true, item });
  });
  route('DELETE', '/api/admin/' + coll + '/:id', (req, res, url, p) => {
    if (!adminAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
    const it = db[coll].find(x => x.id === p.id);
    if (it) it.active = false; // تعطيل بدلاً من الحذف للحفاظ على السجلات
    if (coll === 'tasks' && it) it.status = 'cancelled';
    save(); send(res, 200, { ok: true });
  });
}
const num = v => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));
crud('employees', 'E', (it, b, isNew) => {
  if (!b.code || !b.name) return 'رقم الموظف والاسم مطلوبان';
  if (db.employees.some(e => e.code === String(b.code) && e.id !== it.id)) return 'رقم الموظف مستخدم مسبقاً';
  if (isNew && !b.pin) return 'الرمز السري مطلوب للموظف الجديد';
  Object.assign(it, { code: String(b.code).trim(), name: b.name.trim(), department: b.department || '', jobTitle: b.jobTitle || '', phone: b.phone || '', email: String(b.email || '').trim(), active: b.active !== false });
  if (b.erpUser !== undefined) it.erpUser = String(b.erpUser || '').trim() || undefined;
  cleanPerms(b, it);
  if (b.pin) { if (String(b.pin).length < 4) return 'الرمز السري 4 أرقام على الأقل'; it.pinHash = hashPin(b.pin); db.sessions = db.sessions.filter(s => s.employeeId !== it.id); }
});
crud('warehouses', 'WH', (it, b) => {
  if (!b.name) return 'اسم المخزن مطلوب';
  Object.assign(it, { name: b.name, lat: num(b.lat), lng: num(b.lng), radiusM: num(b.radiusM) || config.defaultRadiusM, active: b.active !== false });
});
crud('equipment', 'EQ', (it, b) => {
  if (!b.name) return 'اسم المعدّة مطلوب';
  Object.assign(it, { name: b.name, unit: b.unit || 'وحدة', active: b.active !== false });
});
crud('tasks', 'T', (it, b, isNew) => {
  if (!b.customerName) return 'اسم الزبون مطلوب';
  if (!['inspection', 'execution'].includes(b.type)) return 'نوع المهمة مطلوب (كشف / تنفيذ)';
  Object.assign(it, {
    type: b.type, title: b.title || ((b.type === 'inspection' ? 'كشف ميداني – ' : 'تنفيذ – ') + b.customerName),
    customerName: b.customerName, customerPhone: b.customerPhone || '', address: b.address || '',
    lat: num(b.lat), lng: num(b.lng), radiusM: num(b.radiusM) || config.defaultRadiusM,
    contractNo: b.contractNo || '', systemCapacity: b.systemCapacity || '', date: b.date || '', notes: b.notes || '',
    warehouseId: b.warehouseId || (db.warehouses[0] || {}).id, assignees: Array.isArray(b.assignees) ? b.assignees : [],
    equipmentPlan: Array.isArray(b.equipmentPlan) ? b.equipmentPlan : [], erpRef: b.erpRef || it.erpRef || ''
  });
  if (isNew) it.status = 'assigned'; else if (b.status) it.status = b.status;
});


function cleanSchedule(it, b) {
  if (!String(b.name || '').trim()) return 'اسم الجدول مطلوب (مثل: فريق تنفيذ مشروع ...)';
  if (!it.allField && !db.employees.some(e => e.id === b.responsibleId)) return 'اختر الموظف المسؤول الذي يستلم الرمز';
  const ids = (Array.isArray(b.employeeIds) ? b.employeeIds : []).filter(id => db.employees.some(e => e.id === id));
  if (!it.allField && !ids.length) return 'اختر الموظفين الذين سيمسحون الرمز';
  const slots = (Array.isArray(b.slots) ? b.slots : []).filter(x => /^\d\d:\d\d$/.test(x.time || '')).map(x => ({ time: x.time, label: it.toggle ? 'الحضور والخروج' : String(x.label || 'حضور').slice(0, 40) }));
  if (it.allField && slots.length !== 1) return 'اختر وقت إصدار الرمز اليومي';
  const vm = Number(b.validMin); if (!(vm >= 1 && vm <= 24 * 60)) return 'مدة الصلاحية بين 1 دقيقة و24 ساعة';
  Object.assign(it, { name: String(b.name).trim(), place: String(b.place || '').trim(), responsibleId: b.responsibleId || '', employeeIds: ids, slots,
    days: (Array.isArray(b.days) ? b.days : []).map(Number).filter(d => d >= 0 && d <= 6), validMin: vm, radiusM: num(b.radiusM) || 300, active: b.active !== false });
}
crud('attSchedules', 'SC', cleanSchedule);
route('POST', '/api/admin/att-issue', async (req, res, url) => {
  if (!adminAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
  const b = await readJson(req); const sc = db.attSchedules.find(x => x.id === b.scheduleId && x.active !== false);
  if (!sc) return send(res, 404, { error: 'not_found', message: 'الجدول غير موجود' });
  const ex = attExpiry(b); if (ex.error) return send(res, 400, { error: 'expiresAt', message: ex.error });
  const ses = attIssue(sc, sc.toggle ? 'الحضور والخروج' : String(b.label || 'حضور').slice(0, 40), b.validMin || sc.validMin, null, null, ex.ms);
  send(res, 200, { ok: true, session: Object.assign({}, ses, { code: attCode(ses.key) }) });
});
route('POST', '/api/admin/att-cancel', async (req, res, url) => {
  if (!adminAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
  const b = await readJson(req); const ses = db.attSessions.find(x => x.id === b.id);
  if (ses && Date.parse(ses.expiresAt) > Date.now()) { ses.expiresAt = nowIso(); ses.cancelled = true; save(); }
  send(res, 200, { ok: true });
});
route('GET', '/api/admin/att-scans.csv', (req, res, url) => {
  if (!adminAuth(req, url)) return send(res, 401, 'unauthorized');
  send(res, 200, csv(attScanRows()), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="ALTAKA-ALWATANIYAH_qr-attendance.csv"' });
});
function attScanRows() {
  const rows = [['التاريخ', 'الوقت', 'الجدول', 'النوع', 'كود الموظف', 'اسم الموظف', 'المسؤول', 'الحالة', 'المسافة عن المسؤول م', 'خط العرض', 'خط الطول', 'الملاحظات', 'رابط الخريطة']];
  db.attScans.slice().sort((a, b) => (a.checkedAt > b.checkedAt ? 1 : -1)).forEach(x => {
    const e = db.employees.find(y => y.id === x.employeeId) || {}, r = db.employees.find(y => y.id === x.responsibleId) || {}, g = x.gps || {}, P = bgParts(Date.parse(x.checkedAt || x.receivedAt));
    rows.push([P.date, P.hm, x.scheduleName, x.label, e.code, e.name, r.name, x.status === 'accepted' ? 'مقبول' : 'مرفوض', x.distanceM, g.lat, g.lng, (x.flags || []).join(' | '), g.lat != null ? `https://maps.google.com/?q=${g.lat},${g.lng}` : '']);
  });
  // الغائبون: موظفو كل جلسة منتهية لم يمسحوا
  db.attSessions.filter(x => !x.cancelled && Date.parse(x.expiresAt) < Date.now()).forEach(x => x.employeeIds.forEach(id => {
    if (attScanOf(x, id, true)) return; const e = db.employees.find(y => y.id === id) || {}, r = db.employees.find(y => y.id === x.responsibleId) || {};
    rows.push([x.date, hmOf(x.startsAt), x.scheduleName, x.label, e.code, e.name, r.name, 'لم يسجّل', '', '', '', '', '']);
  }));
  return rows;
}
/* التحديث التلقائي للحاسبة الأم (مهمة «ALTAKA-ALWATANIYAH Updater» كل ساعة) */
function updaterStatus() {
  const f = path.join(ROOT, '..', 'updater', 'status.json');
  try { return Object.assign({ installed: true }, JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))); }
  catch (_) { return { installed: fs.existsSync(path.join(ROOT, '..', 'updater', 'auto-update.ps1')) }; }
}
route('POST', '/api/admin/update-now', (req, res, url) => {
  if (!adminAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
  if (process.platform !== 'win32') return send(res, 400, { error: 'unsupported', message: 'التحديث التلقائي لنسخة ويندوز فقط' });
  require('child_process').execFile('schtasks', ['/Run', '/TN', 'ALTAKA-ALWATANIYAH Updater'], { windowsHide: true }, (err, out, er) => {
    if (err) return send(res, 500, { error: 'failed', message: 'تعذّر تشغيل مهمة التحديث — شغّل install-server-windows.bat كمسؤول مرة واحدة لتثبيتها' });
    send(res, 200, { ok: true });
  });
});
route('GET', '/api/admin/attendance.csv', (req, res, url) => {
  if (!adminAuth(req, url)) return send(res, 401, 'unauthorized');
  send(res, 200, csv(attendanceRows()), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="ALTAKA-ALWATANIYAH_attendance.csv"' });
});
route('POST', '/api/admin/review', async (req, res, url) => {
  if (!adminAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
  const b = await readJson(req);
  if (!['events', 'forms', 'obstacles', 'reports', 'attScans'].includes(b.coll)) return send(res, 400, { error: 'bad_coll' });
  const it = db[b.coll].find(x => x.id === b.id);
  if (!it) return send(res, 404, { error: 'not_found' });
  it.review = { status: b.status, note: b.note || '', at: nowIso() };
  save(); send(res, 200, { ok: true });
});

/* ===== واجهة ERP (مفتاح API) ===== */
// تسمح لمنظومة ERP بسحب البيانات ودفع المهام والموظفين آلياً
route('GET', '/api/erp/export', (req, res, url) => {
  if (!erpAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
  const since = url.searchParams.get('since') || '';
  const f = arr => arr.filter(x => !since || (x.receivedAt || x.updatedAt || '') > since);
  send(res, 200, { serverTime: nowIso(), events: f(db.events), forms: f(db.forms), obstacles: f(db.obstacles), reports: f(db.reports), tasks: db.tasks.filter(t => !since || (t.updatedAt || '') > since),
    notifications: db.notifications.filter(n => !since || (n.updatedAt || n.createdAt || '') > since).map(n => ({ id: n.id, erpId: n.erpId, reads: n.reads || {} })) });
});
// الموظفون الميدانيون (لاختيار المستلمين في ERP: الاسم، الهاتف، البريد)
route('GET', '/api/erp/employees', (req, res, url) => {
  if (!erpAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
  send(res, 200, { employees: db.employees.map(e => Object.assign(pubEmployee(e), { active: e.active !== false, lastSeen: (db.sessions.filter(s => s.employeeId === e.id).map(s => s.lastSeen).sort().pop()) || null })) });
});
// إرسال إشعار إلى التطبيق: عام (audience=all) أو لموظفين محددين (codes)
route('POST', '/api/erp/notify', async (req, res, url) => {
  if (!erpAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
  const b = await readJson(req);
  if (!String(b.title || '').trim() && !String(b.body || '').trim()) return send(res, 400, { error: 'empty', message: 'الإشعار فارغ' });
  let n = b.erpId ? db.notifications.find(x => x.erpId === b.erpId) : null;
  if (!n) { n = { id: uid('N'), createdAt: nowIso(), reads: {} }; db.notifications.push(n); }
  Object.assign(n, { erpId: b.erpId || '', title: String(b.title || '').slice(0, 200), body: String(b.body || '').slice(0, 4000), from: b.from || '', fromUnit: b.fromUnit || '',
    priority: b.priority === 'high' ? 'high' : 'normal', audience: b.audience === 'all' ? 'all' : 'list', codes: (b.codes || []).map(String), active: b.active !== false, updatedAt: nowIso() });
  if (db.notifications.length > 2000) db.notifications = db.notifications.slice(-2000);
  save();
  const recipients = db.employees.filter(e => e.active !== false && noticeFor(n, e)).length;
  send(res, 200, { ok: true, id: n.id, recipients });
});
route('POST', '/api/erp/sync', async (req, res, url) => {
  if (!erpAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
  const b = await readJson(req); const out = { employees: 0, tasks: 0, warehouses: 0, equipment: 0 };
  (b.employees || []).forEach(x => {
    let e = db.employees.find(y => y.code === String(x.code));
    if (!e) { e = { id: x.id || uid('E'), createdAt: nowIso() }; db.employees.push(e); }
    Object.assign(e, { code: String(x.code), name: x.name, department: x.department || '', jobTitle: x.jobTitle || '', phone: x.phone || '', email: x.email != null ? String(x.email) : (e.email || ''), active: x.active !== false, updatedAt: nowIso() });
    if (x.pin) e.pinHash = hashPin(x.pin);
    if (x.profile !== undefined || Array.isArray(x.perms)) cleanPerms(x, e);
    out.employees++;
  });
  ['warehouses', 'equipment'].forEach(k => (b[k] || []).forEach(x => {
    let it = db[k].find(y => y.id === x.id);
    if (!it) { it = { id: String(x.id || (k === 'warehouses' ? 'WH' + (db.warehouses.length + 1) : 'EQ' + (db.equipment.length + 1))).replace(/[^A-Za-z0-9]/g, ''), createdAt: nowIso() }; db[k].push(it); }
    Object.assign(it, x, { updatedAt: nowIso() }); out[k]++;
  }));
  (b.tasks || []).forEach(x => {
    let t = db.tasks.find(y => (x.erpRef && y.erpRef === x.erpRef) || y.id === x.id);
    if (!t) { t = { id: x.id || uid('T'), no: nextNo(db.tasks, 1001), status: 'assigned', createdAt: nowIso() }; db.tasks.push(t); }
    const assignees = (x.assigneeCodes || []).map(c => (db.employees.find(e => e.code === String(c)) || {}).id).filter(Boolean);
    Object.assign(t, x, { assignees: x.assignees || assignees, updatedAt: nowIso() });
    delete t.assigneeCodes; out.tasks++;
  });
  save(); send(res, 200, { ok: true, upserted: out });
});


/* ================= الدمج مع منظومة ERP: دخول واحد + نافذة واحدة =================
   - التطبيق الموحد وواجهة ERP يُخدمان من الأصل نفسه (https://app.altaka-field.com): البوابة تمرّر
     واجهة ERP تحت /erp/ وطلباتها (/api/*, /assets/*, /ext/* …) إلى خادم ERP على الحاسبة الأم.
   - الدخول الواحد: يكتب الموظف اسم مستخدم ERP وكلمة مروره في التطبيق، فتسجّل البوابة الدخول في ERP
     من جهة الخادم وتعطي التطبيق رمزاً لمرة واحدة (sso) يفتح به واجهة ERP بلا كتابة كلمة المرور مجدداً.
   - لا تُحفظ كلمات المرور: تُستعمل لحظة الدخول فقط. */
const https = require('https');
function erpTarget() { try { return new URL(config.erpLocalUrl || 'https://127.0.0.1:5443'); } catch (_) { return new URL('https://127.0.0.1:5443'); } }
function erpRequest(method, pth, headers) {
  const u = erpTarget(), lib = u.protocol === 'https:' ? https : http;
  return lib.request({ host: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80), method, path: pth, headers, rejectUnauthorized: false, timeout: 120000 });
}
function erpCall(method, pth, json, token) {
  return new Promise(resolve => {
    const body = json ? Buffer.from(JSON.stringify(json)) : null;
    const h = { Accept: 'application/json' };
    if (body) { h['Content-Type'] = 'application/json'; h['Content-Length'] = body.length; }
    if (token) h.Authorization = 'Bearer ' + token;
    const r = erpRequest(method, pth, h);
    r.on('response', res => { const ch = []; res.on('data', c => ch.push(c)); res.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(ch).toString('utf8')); } catch (_) {} resolve({ status: res.statusCode, json: j }); }); });
    r.on('timeout', () => r.destroy(new Error('timeout')));
    r.on('error', e => resolve({ status: 0, json: null, error: String(e.message || e) }));
    if (body) r.write(body); r.end();
  });
}
const ssoCodes = new Map(); // رمز لمرة واحدة ← استجابة دخول ERP
function newSso(loginResp) { const code = crypto.randomBytes(24).toString('hex'); ssoCodes.set(code, { resp: loginResp, exp: Date.now() + 10 * 60e3 }); return code; }
function takeSso(code) { const v = ssoCodes.get(String(code || '')); ssoCodes.delete(String(code || '')); return v && v.exp > Date.now() ? v.resp : null; }
setInterval(() => { const n = Date.now(); for (const [k, v] of ssoCodes) if (v.exp < n) ssoCodes.delete(k); }, 60e3).unref();
function jobOf(me) {
  const o = me && (me.position || me.jobTitle || me.title);
  const r = me && Array.isArray(me.roles) ? me.roles.map(x => typeof x === 'string' ? x : (x && (x.nameAr || x.name)) || '').filter(Boolean).join(' ') : '';
  return [typeof o === 'string' ? o : o ? (o.nameAr || o.name || o.title || '') : '', r].filter(Boolean).join(' · ');
}
function unitName(me) {
  const o = me && (me.orgUnit || me.unit || me.department);
  if (!o) return '';
  return typeof o === 'string' ? o : (o.nameAr || o.name || o.title || o.label || '');
}
// تسجيل الدخول في ERP من جهة الخادم: يرجع { ok, resp, me } أو { error, message }
async function erpLogin(userName, password, mfaCode) {
  const r = await erpCall('POST', '/api/auth/login', { userName, password, mfaCode: mfaCode || undefined, device: 'ALTAKA-ALWATANIYAH App' });
  if (r.status === 0) return { error: 'erp_unreachable', message: 'تعذّر الوصول إلى خادم منظومة ERP على الحاسبة الأم' };
  if (r.status !== 200 || !r.json) return { error: 'invalid_credentials', message: (r.json && r.json.message) || 'اسم المستخدم أو كلمة المرور غير صحيحة' };
  if (r.json.status === 'mfa_required') return { error: 'mfa_required', message: 'أدخل رمز التحقق الثنائي (MFA)' };
  const me = await erpCall('GET', '/api/auth/me', null, r.json.accessToken);
  return { ok: true, resp: r.json, me: (me.status === 200 && me.json) || { userName } };
}
// ربط حساب ERP بموظف البوابة (أو إنشاء موظف «مكتب» له)
function employeeForErp(userName, me) {
  const un = String(userName).toLowerCase(), eid = me && (me.employeeId || (me.employee && me.employee.id));
  let e = db.employees.find(x => x.erpUser && String(x.erpUser).toLowerCase() === un)
    || (eid ? db.employees.find(x => x.id === String(eid) || x.erpEmployeeId === String(eid)) : null)
    || db.employees.find(x => String(x.code).toLowerCase() === un);
  // الاسم الحقيقي للموظف من ERP (fullNameAr) بدل اسم المستخدم — 2026-12-19
  const name = String((me && (me.fullNameAr || me.fullNameEn || me.displayName || me.name)) || '').trim() || userName;
  if (!e) {
    e = { id: uid('E'), code: 'erp:' + userName, name, department: unitName(me), jobTitle: jobOf(me), phone: '', email: (me && me.email) || '', active: true, source: 'erp', createdAt: nowIso() };
    db.employees.push(e);
  } else if (e.source === 'erp') { if (name !== userName || !e.name || String(e.name).toLowerCase() === un) e.name = name; e.department = unitName(me) || e.department; e.jobTitle = jobOf(me) || e.jobTitle; }
  e.erpUser = userName; if (eid) e.erpEmployeeId = String(eid); e.updatedAt = nowIso();
  if (me && Array.isArray(me.deptCodes)) e.deptCodes = me.deptCodes.map(String).slice(0, 60);
  if (me && Array.isArray(me.roles)) e.erpRoles = me.roles.map(x => typeof x === 'string' ? x : x ? [x.code, x.key, x.name, x.nameAr].filter(Boolean).join(' ') : '').filter(Boolean).slice(0, 30);
  return e;
}

/* --- تمرير واجهة ERP وطلباتها من الأصل نفسه --- */
const ERP_BLOCK = /^\/(__proxy|__server|__local)(\/|$)/;
// كل ما ليس من مسارات البوابة يُمرَّر إلى خادم ERP (واجهته وطلباته وصفحات الموارد البشرية /hr/ والإضافات /ext/)
function isErpPath(p) {
  if (p === '/' || p === '/admin' || p === '/admin/' || p === '/__back') return false;
  if (p === '/app' || p.startsWith('/app/') || p.startsWith('/media/') || p.startsWith('/public/')) return false;
  if (/^\/api\/(mobile|admin|erp)(\/|$)/.test(p)) return false;
  return true;
}
// رقم إصدار الملفات (من وقت تعديلها) حتى لا تبقى الهواتف على نسخة قديمة مخزّنة
function appVer(f) { try { return Math.floor(fs.statSync(path.join(ROOT, 'public', 'app', f)).mtimeMs / 1000).toString(36); } catch (_) { return '1'; } }
const ERP_BRIDGE_TAG = () => '<script src="/app/erp-bridge.js?v=' + appVer('erp-bridge.js') + '"></script>';
// تطبيق على الشاشة الرئيسية للهواتف (آيفون/أندرويد) وواجهة مناسبة للهاتف
const ERP_HEAD = '<link rel="manifest" href="/app/erp.webmanifest"><link rel="apple-touch-icon" href="/app/icon-180.png">' +
  '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="الطاقة الوطنية">' +
  '<meta name="theme-color" content="#194239">';
// الواجهة الجديدة (erp-ui.css + erp-ui.js). للإيقاف لكل المستخدمين دون إصدار جديد: "newUi": false في data/config.json ثم إعادة تشغيل البوابة
const newUi = () => config.newUi !== false;
const ERP_HEAD_TAG = () => ERP_HEAD + '<link rel="stylesheet" href="/app/erp-mobile.css?v=' + appVer('erp-mobile.css') + '">' +
  (newUi() ? '<link rel="stylesheet" href="/app/erp-ui.css?v=' + appVer('erp-ui.css') + '">' : '');
const ERP_UI_TAG = () => newUi() ? '<script src="/app/erp-ui.js?v=' + appVer('erp-ui.js') + '"></script>' : '';
function proxyErp(req, res, p, bodyBuf) {
  const url = new URL(req.url, 'http://x');
  let target = p === '/erp' || p.startsWith('/erp/') ? '/' : p;
  const isIndex = target === '/';
  const h = Object.assign({}, req.headers);
  ['host', 'origin', 'referer', 'connection', 'cf-connecting-ip', 'cf-ray', 'cf-visitor', 'cf-ipcountry', 'cdn-loop'].forEach(k => delete h[k]);
  if (isIndex) delete h['accept-encoding'];
  if (bodyBuf) h['content-length'] = bodyBuf.length;
  const r = erpRequest(req.method, target + (isIndex ? '' : url.search), h);
  r.on('response', up => {
    const hh = Object.assign({}, up.headers);
    if (isIndex && /text\/html/.test(up.headers['content-type'] || '')) {
      const ch = []; up.on('data', c => ch.push(c)); up.on('end', () => {
        let html = Buffer.concat(ch).toString('utf8');
        const tag = ERP_BRIDGE_TAG() + ERP_UI_TAG();
        html = html.includes('</body>') ? html.replace('</body>', tag + '</body>') : html + tag;
        if (html.includes('</head>')) html = html.replace('</head>', ERP_HEAD_TAG() + '</head>');
        delete hh['content-length']; delete hh['content-encoding']; hh['cache-control'] = 'no-store';
        res.writeHead(up.statusCode, hh); res.end(html);
      });
      return;
    }
    res.writeHead(up.statusCode, hh); up.pipe(res);
  });
  r.on('timeout', () => r.destroy(new Error('timeout')));
  r.on('error', () => { if (!res.headersSent) send(res, 502, { error: 'erp_unreachable', message: 'تعذّر الوصول إلى خادم منظومة ERP على الحاسبة الأم' }); else res.end(); });
  if (bodyBuf) { r.end(bodyBuf); } else if (req.method === 'GET' || req.method === 'HEAD') r.end(); else req.pipe(r);
}
async function handleErp(req, res, p) {
  if (ERP_BLOCK.test(p) || (p.startsWith('/api/setup/') && req.method !== 'GET')) return send(res, 403, { error: 'forbidden' });
  // دخول واحد: واجهة ERP ترسل رمز sso بدل كلمة المرور فتُعطى جلسة البوابة الجاهزة
  if (req.method === 'POST' && p === '/api/auth/login') {
    const buf = await readBody(req, MAX_LOGIN); let j = {}; try { j = JSON.parse(buf.toString('utf8') || '{}'); } catch (_) {}
    if (j.userName === '__sso__') { const resp = takeSso(j.password); return resp ? send(res, 200, resp) : send(res, 401, { code: 'sso_expired', message: 'انتهت صلاحية رمز الدخول — سجّل الدخول مجدداً' }); }
    return proxyErp(req, res, p, buf);
  }
  const rq = req.method === 'PUT' && /^\/api\/hrms\/doc\/hrrequests\/([^/]+)$/.exec(p);
  if (rq) return requestDecision(req, res, p, rq[1]);
  return proxyErp(req, res, p);
}

/* --- اعتماد طلبات الموظفين مرة واحدة فقط (2026-12-30) ---
   خادم ERP يمرّر الطلب «المسؤول المباشر ← القسم المختص» حسب المراحل المخزّنة لديه، فكان اعتماد المسؤول المباشر
   يعيد الطلب إلى «بانتظار الاعتماد» فيعتمده مسؤول ثانٍ وتُسجَّل الإجازة مرتين. هنا — لكل الأجهزة:
   1) تُحذف مرحلة القسم من الطلب المخزّن قبل قرار المسؤول المباشر، فيصبح قراره نهائياً.
      تبقى مرحلة «قسم إدارة الجودة» ومرحلة «المدير المفوّض» حيث ضُبطتا في الاستمارة.
   2) الطلب الذي صدر فيه قرار لا يُقبل عليه قرار ثانٍ، والقرارات المتزامنة على الطلب نفسه تُنفَّذ بالدور. */
const decideQueue = new Map();
const DECIDED = ['approved', 'rejected', 'cancelled'];
function isQualityForm(def, units) {
  if (!def) return false;
  const ids = [def.unitId].concat((def.perms && def.perms.approve && def.perms.approve.units) || []);
  return ids.some(id => units.some(u => u && u.id === id && /جود/.test(u.nameAr || u.name || '')));
}
async function requestDecision(req, res, p, id) {
  const buf = await readBody(req, MAX_BODY);
  let doc = null; try { doc = JSON.parse(buf.toString('utf8')); } catch (_) {}
  if (!doc || !['approved', 'rejected', 'returned'].includes(doc.status)) return proxyErp(req, res, p, buf);
  const prev = decideQueue.get(id) || Promise.resolve();
  const run = prev.then(() => decideOnce(req, res, p, id, doc, buf)).catch(e => {
    console.error('requestDecision', e && e.message); if (!res.headersSent) send(res, 502, { error: 'erp_unreachable', message: 'تعذّر الوصول إلى خادم منظومة ERP على الحاسبة الأم' });
  });
  decideQueue.set(id, run); await run;
  if (decideQueue.get(id) === run) decideQueue.delete(id);
}
async function decideOnce(req, res, p, id, doc, buf) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const ld = await erpCall('GET', '/api/hrms/load', null, token);
  if (ld.status !== 200 || !ld.json) return send(res, ld.status || 502, ld.json || { error: 'erp_unreachable', message: 'تعذّر الوصول إلى خادم منظومة ERP على الحاسبة الأم' });
  const C = ld.json.collections || {}, cur = (C.hrrequests || {})[id];
  if (cur && DECIDED.includes(cur.status) && (doc.status !== cur.status || (doc.decidedAt || '') !== (cur.decidedAt || '')))
    return send(res, 409, { code: 'already_decided', message: 'صدر قرار في هذا الطلب مسبقاً' + (cur.decidedBy && cur.decidedBy.name ? ' من ' + cur.decidedBy.name : '') + ' — لا يُعتمد الطلب أكثر من مرة' });
  if (cur && doc.status === 'approved' && cur.status === 'pending' && cur.stage === 'manager' && Array.isArray(cur.stages) && cur.stages.includes('dept')) {
    const def = (C.formdefs || {})[cur.formId];
    let units = [];
    if (def) { const tr = await erpCall('GET', '/api/org/tree', null, token); units = Array.isArray(tr.json) ? tr.json : (tr.json && (tr.json.units || tr.json.items || tr.json.data)) || []; }
    if (!isQualityForm(def, units)) {
      const stages = cur.stages.filter(x => x !== 'dept');
      const t = await erpCall('PUT', p, Object.assign({}, cur, { stages }), token);
      if (t.status !== 200) return send(res, t.status || 502, t.json || { error: 'erp_unreachable', message: 'تعذّر حفظ الاعتماد — أعد المحاولة' });
      doc.stages = stages; buf = Buffer.from(JSON.stringify(doc));
    }
  }
  await new Promise(done => { res.once('finish', done); res.once('close', done); proxyErp(req, res, p, buf); });
}

/* ---------------- الخادم ---------------- */
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    let p; try { p = decodeURIComponent(url.pathname); } catch (_) { return send(res, 400, { error: 'bad_url' }); }
    if (p.includes('\0')) return send(res, 400, { error: 'bad_url' });
    if (req.method === 'OPTIONS') return send(res, 204, '');
    if (viaTunnel(req) && !config.remoteAdmin) {
      // من الإنترنت: التطبيق وواجهاته فقط
      if (req.method === 'GET' && (p === '/' || p === '/admin' || p === '/admin/')) { res.writeHead(302, { Location: '/erp/' }); return res.end(); }
      if (p.startsWith('/api/admin') || p.startsWith('/api/erp') || p.startsWith('/media/'))
        return send(res, 403, { error: 'local_only', message: 'لوحة الإدارة والربط مع ERP متاحان من شبكة الشركة فقط' });
    }
    if (isErpPath(p) || ERP_BLOCK.test(p)) return await handleErp(req, res, p);
    if (p === '/__back') { res.writeHead(302, { Location: '/erp/' }); return res.end(); }
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = r.re.exec(p); if (!m) continue;
      const params = {}; r.keys.forEach((k, i) => params[k] = m[i + 1]);
      return await r.handler(req, res, url, params);
    }
    if (req.method === 'GET' && p.startsWith('/media/')) {
      if (!adminAuth(req, url) && !erpAuth(req, url)) return send(res, 401, { error: 'unauthorized' });
      const f = path.normalize(path.join(MEDIA, p.slice(7)));
      if (!inside(MEDIA, f)) return send(res, 403, { error: 'forbidden' });
      return serveFile(req, res, f, { untrusted: true });
    }
    if (req.method === 'GET' && (p === '/' || p === '/admin' || p === '/admin/')) return serveFile(req, res, path.join(ROOT, 'public', 'admin.html'));
    // نسخة الويب من تطبيق الموظف (للآيفون والويندوز): http(s)://<الخادم>:8780/app
    if (req.method === 'GET' && (p === '/app' || p.startsWith('/app/'))) {
      let rel = p.replace(/^\/app\/?/, '') || 'index.html';
      const base = path.join(ROOT, 'public', 'app');
      const f = path.normalize(path.join(base, rel));
      if (!inside(base, f)) return send(res, 403, {});
      if (p === '/app') { res.writeHead(302, { Location: '/app/' }); return res.end(); }
      return serveFile(req, res, f);
    }
    if (req.method === 'GET' && p.startsWith('/public/')) {
      const f = path.normalize(path.join(ROOT, p)); if (!inside(path.join(ROOT, 'public'), f)) return send(res, 403, {});
      return serveFile(req, res, f);
    }
    send(res, 404, { error: 'not_found' });
  } catch (e) {
    if (e && e.status === 413) { if (!res.headersSent) send(res, 413, { error: 'too_large', message: 'حجم الطلب كبير جداً' }); return; }
    console.error(req.method, req.url && req.url.split('?')[0], e);
    // لا تُعرض تفاصيل الخطأ الداخلية للعميل
    if (!res.headersSent) send(res, 500, { error: 'server_error', message: 'حدث خطأ في الخادم — حاول مجدداً' }); else res.end();
  }
});

if (require.main === module) {
  // HTTPS اختياري: ضع cert.pem و key.pem في data/https/ (مطلوب لتشغيل الكاميرا من متصفح الآيفون/الويندوز)
  const certDir = path.join(DATA, 'https');
  if (fs.existsSync(path.join(certDir, 'cert.pem')) && fs.existsSync(path.join(certDir, 'key.pem'))) {
    const https = require('https');
    const hp = config.httpsPort || 8443;
    https.createServer({ cert: fs.readFileSync(path.join(certDir, 'cert.pem')), key: fs.readFileSync(path.join(certDir, 'key.pem')) }, server.listeners('request')[0])
      .listen(hp, '0.0.0.0', () => console.log(' HTTPS يعمل على المنفذ ' + hp));
  }
  server.listen(config.port, '0.0.0.0', () => {
    const os = require('os');
    const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
    console.log('\n ALTAKA-ALWATANIYAH Field Gateway');
    console.log(' بوابة الموظفين الميدانيين تعمل الآن\n');
    console.log(' لوحة الإدارة:  http://localhost:' + config.port + '/admin');
    ips.forEach(ip => console.log(' عنوان الخادم للهواتف:  http://' + ip + ':' + config.port));
    console.log(' نسخة الويب (آيفون / ويندوز):  /app');
    if (config.mustChangeAdminPass) console.log('\n ⚠ دخول الإدارة الأولي: admin / admin123 — غيّره فوراً من اللوحة');
    if (config.publicUrl) console.log(' الرابط العام (من أي مكان):  ' + config.publicUrl);
    console.log(' مفتاح ربط ERP (X-Api-Key): ' + config.erpApiKey + '\n');
  });
}
module.exports = { server, makeCode, parseCode, STEPS };
