'use strict';
/**
 * ALTAKA-ALWATANIYAH — برنامج الحسابات المتكامل (خادم الحاسبة الأم، ويندوز)
 * Node.js 22.13+ بدون مكتبات خارجية — قاعدة بيانات SQLite المدمجة (node:sqlite).
 *
 * الأقسام: دليل الحسابات (النظام المحاسبي الموحد) · القيود اليومية · سندات القبض والصرف ·
 * المبيعات (عروض الأسعار والفواتير والزبائن) · المشتريات (الفواتير والموردون) · المخازن
 * (المواد، الصرف للمشاريع، الجرد، المتوسط المرجّح) · المشاريع ومراكز الكلفة · التقارير والقوائم المالية.
 * العملة الأساسية الدينار العراقي، ويُسجَّل الدولار مع سعر الصرف لكل حركة.
 */
process.removeAllListeners('warning');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const CHART = require('./chart');

const ROOT = __dirname;
const DATA = process.env.ACC_DATA_DIR || path.join(ROOT, 'data');
const BACKUPS = path.join(DATA, 'backups');
fs.mkdirSync(BACKUPS, { recursive: true });
const CONFIG_FILE = path.join(DATA, 'config.json');

/* ---------------- الإعدادات ---------------- */
const config = (() => {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch (_) {}
  let ch = false;
  if (!c.port) { c.port = Number(process.env.PORT) || 8790; ch = true; }
  if (ch) fs.writeFileSync(CONFIG_FILE, JSON.stringify(c, null, 2));
  return c;
})();

/* ---------------- قاعدة البيانات ---------------- */
const db = new DatabaseSync(path.join(DATA, 'accounting.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT UNIQUE COLLATE NOCASE, name TEXT, role TEXT, pass_hash TEXT, active INTEGER DEFAULT 1, created_at TEXT);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER, created_at TEXT, last_seen TEXT);
CREATE TABLE IF NOT EXISTS accounts (code TEXT PRIMARY KEY, name TEXT NOT NULL, parent TEXT, type TEXT NOT NULL, is_group INTEGER DEFAULT 0, active INTEGER DEFAULT 1, notes TEXT);
CREATE TABLE IF NOT EXISTS parties (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, phone TEXT, address TEXT, currency TEXT DEFAULT 'IQD', account_code TEXT, credit_limit REAL, notes TEXT, active INTEGER DEFAULT 1, created_at TEXT);
CREATE TABLE IF NOT EXISTS warehouses (id INTEGER PRIMARY KEY, name TEXT NOT NULL, notes TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY, code TEXT UNIQUE, name TEXT NOT NULL, unit TEXT, category TEXT, stock INTEGER DEFAULT 1, inv_account TEXT, revenue_account TEXT, sale_price REAL, sale_currency TEXT DEFAULT 'IQD', min_qty REAL, notes TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS projects (id INTEGER PRIMARY KEY, code TEXT UNIQUE, name TEXT NOT NULL, customer_id INTEGER, capacity TEXT, location TEXT, contract_value REAL, currency TEXT DEFAULT 'IQD', status TEXT DEFAULT 'active', start_date TEXT, end_date TEXT, erp_ref TEXT, notes TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS rates (date TEXT, currency TEXT, rate REAL, PRIMARY KEY(date, currency));
CREATE TABLE IF NOT EXISTS counters (key TEXT PRIMARY KEY, n INTEGER);
CREATE TABLE IF NOT EXISTS journals (id INTEGER PRIMARY KEY, no TEXT, date TEXT NOT NULL, kind TEXT, ref_type TEXT, ref_id INTEGER, memo TEXT, status TEXT DEFAULT 'posted', created_by TEXT, created_at TEXT, void_reason TEXT);
CREATE TABLE IF NOT EXISTS journal_lines (id INTEGER PRIMARY KEY, journal_id INTEGER NOT NULL REFERENCES journals(id), account_code TEXT NOT NULL REFERENCES accounts(code), party_id INTEGER, project_id INTEGER, debit REAL DEFAULT 0, credit REAL DEFAULT 0, currency TEXT DEFAULT 'IQD', rate REAL DEFAULT 1, fc_debit REAL DEFAULT 0, fc_credit REAL DEFAULT 0, memo TEXT);
CREATE INDEX IF NOT EXISTS jl_acc ON journal_lines(account_code);
CREATE INDEX IF NOT EXISTS jl_party ON journal_lines(party_id);
CREATE INDEX IF NOT EXISTS jl_proj ON journal_lines(project_id);
CREATE INDEX IF NOT EXISTS j_date ON journals(date);
CREATE TABLE IF NOT EXISTS invoices (id INTEGER PRIMARY KEY, type TEXT NOT NULL, no TEXT, date TEXT, due_date TEXT, party_id INTEGER, project_id INTEGER, warehouse_id INTEGER, currency TEXT, rate REAL, subtotal REAL, discount REAL DEFAULT 0, tax REAL DEFAULT 0, total REAL, notes TEXT, supplier_ref TEXT, quote_id INTEGER, status TEXT DEFAULT 'posted', journal_id INTEGER, created_by TEXT, created_at TEXT, void_reason TEXT);
CREATE TABLE IF NOT EXISTS invoice_lines (id INTEGER PRIMARY KEY, invoice_id INTEGER NOT NULL, item_id INTEGER, description TEXT, qty REAL, unit_price REAL, total REAL, account_code TEXT, unit_cost REAL);
CREATE TABLE IF NOT EXISTS quotations (id INTEGER PRIMARY KEY, no TEXT, date TEXT, valid_until TEXT, party_id INTEGER, customer_name TEXT, customer_phone TEXT, project_id INTEGER, currency TEXT, rate REAL, lines TEXT, subtotal REAL, discount REAL DEFAULT 0, total REAL, terms TEXT, status TEXT DEFAULT 'draft', invoice_id INTEGER, created_by TEXT, created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS vouchers (id INTEGER PRIMARY KEY, type TEXT NOT NULL, no TEXT, date TEXT, party_id INTEGER, counter_account TEXT, cash_account TEXT, project_id INTEGER, currency TEXT, rate REAL, amount REAL, payee TEXT, method TEXT, cheque_no TEXT, memo TEXT, invoice_id INTEGER, status TEXT DEFAULT 'posted', journal_id INTEGER, created_by TEXT, created_at TEXT, void_reason TEXT);
CREATE TABLE IF NOT EXISTS stock_docs (id INTEGER PRIMARY KEY, type TEXT NOT NULL, no TEXT, date TEXT, warehouse_id INTEGER, to_warehouse_id INTEGER, project_id INTEGER, memo TEXT, status TEXT DEFAULT 'posted', journal_id INTEGER, created_by TEXT, created_at TEXT, void_reason TEXT);
CREATE TABLE IF NOT EXISTS stock_moves (id INTEGER PRIMARY KEY, date TEXT, item_id INTEGER NOT NULL, warehouse_id INTEGER, qty REAL NOT NULL, unit_cost REAL, ref_type TEXT, ref_id INTEGER, project_id INTEGER, void INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS sm_item ON stock_moves(item_id);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, at TEXT, user TEXT, action TEXT, entity TEXT, entity_id TEXT, details TEXT, ip TEXT);
`);

const nowIso = () => new Date().toISOString();
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Baghdad' });
const r2 = v => Math.round((Number(v) || 0) * 100) / 100;
const all = (sql, ...p) => db.prepare(sql).all(...p);
const one = (sql, ...p) => db.prepare(sql).get(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);
function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch (_) {} throw e; }
}
class Bad extends Error { constructor(msg, code) { super(msg); this.status = code || 400; } }
const getSet = k => { const r = one('SELECT value FROM settings WHERE key=?', k); return r ? r.value : null; };
const setSet = (k, v) => run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v == null ? null : String(v));

/* بذر البيانات الأساسية */
if (!one('SELECT 1 x FROM accounts LIMIT 1')) {
  tx(() => {
    const ins = db.prepare('INSERT INTO accounts(code,name,parent,type,is_group) VALUES(?,?,?,?,?)');
    for (const [code, name, type, g] of CHART) {
      let parent = null;
      for (let i = code.length - 1; i > 0; i--) { const p = code.slice(0, i); if (CHART.some(c => c[0] === p)) { parent = p; break; } }
      ins.run(code, name, parent, type, g ? 1 : 0);
    }
    run("INSERT INTO warehouses(name) VALUES('المخزن الرئيسي – الحلة')");
    const defs = {
      company_ar: 'الطاقة الوطنية للمقاولات والتجارة العامة والطاقة المتجددة', company_en: 'ALTAKA-ALWATANIYAH',
      company_address: 'الحلة – شارع اربعين قرب حلويات السموأل', company_phone: '07765656559',
      base_currency: 'IQD', usd_rate: '1310', lock_date: '',
      acc_customers: '1611', acc_suppliers: '2611', acc_advances: '1652', acc_cash_iqd: '1811', acc_cash_usd: '1812',
      acc_bank_iqd: '1831', acc_bank_usd: '1832', acc_sales: '411', acc_services: '413', acc_cogs: '34',
      acc_inventory: '1369', acc_discount_allowed: '391', acc_discount_earned: '491', acc_tax: '2664',
      acc_stock_loss: '392', acc_stock_gain: '492', acc_opening: '229', acc_purchases_service: '339'
    };
    for (const k in defs) setSet(k, defs[k]);
  });
}

/* ترحيلات: أعمدة جديدة وحسابات الصناديق */
function addCol(t, c, type) { if (!all(`PRAGMA table_info(${t})`).some(x => x.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${type}`); }
addCol('items', 'price_wholesale', 'REAL'); addCol('items', 'price_agent', 'REAL'); addCol('items', 'pack_unit', 'TEXT'); addCol('items', 'pack_qty', 'REAL');
addCol('invoice_lines', 'pack_unit', 'TEXT'); addCol('invoice_lines', 'pack_count', 'REAL'); addCol('invoice_lines', 'pack_price', 'REAL');
if (!getSet('mig_cash_v1')) tx(() => {
  const add = [['1813', 'السنايا – دينار', '181'], ['1814', 'السنايا – دولار', '181'], ['1833', 'البطاقة الرئيسية', '183'], ['1834', 'البطاقة الثانوية', '183'], ['1835', 'حساب التوفير', '183']];
  add.forEach(([c, n, pa]) => { if (!one('SELECT 1 x FROM accounts WHERE code=?', c)) run('INSERT INTO accounts(code,name,parent,type,is_group) VALUES(?,?,?,?,0)', c, n, pa, 'asset'); });
  // يُلغى الحساب الجاري لدى المصرف (يُعطَّل؛ ويبقى ظاهراً فقط إن كان عليه رصيد)
  ['1831', '1832'].forEach(c => run('UPDATE accounts SET active=0 WHERE code=?', c));
  setSet('acc_bank_iqd', '1833');
  setSet('dash_cash', '1811,1812,1833,1834,1835,1813,1814');
  setSet('mig_cash_v1', '1');
});

/* ترحيلات v2 (2026-11): واجهة النظام الجديدة — بطاقة العميل، المندوبون، طرق الدفع، المرتجعات، الأقساط، الموظفون */
[['parties', ['region', 'category', 'price_tier', 'rep_id:INTEGER', 'discount_pct:REAL', 'barcode', 'protect', 'job', 'salary:REAL', 'hire_date', 'is_rep:INTEGER', 'phone2']],
 ['items', ['barcode', 'grp', 'shelf', 'expiry']],
 ['invoices', ['cust_name', 'cust_phone', 'cust_address', 'receipt_no', 'price_tier', 'rep_id:INTEGER', 'pay_type', 'paid:REAL', 'discount_pct:REAL', 'round_adj:REAL', 'expenses:REAL', 'expenses_json', 'exp_pay', 'distribute:INTEGER', 'return_of:INTEGER', 'cash_account', 'updated_at', 'updated_by']],
 ['invoice_lines', ['notes', 'extra_cost:REAL']],
 ['vouchers', ['receipt_no', 'mtype', 'grp', 'to_party_id:INTEGER', 'updated_at', 'updated_by']],
 ['users', ['job', 'cash_account', 'warehouse_id:INTEGER', 'price_tier', 'rep_id:INTEGER', 'protect']]
].forEach(([t, cols]) => cols.forEach(c => { const [n, ty] = c.split(':'); addCol(t, n, ty || 'TEXT'); }));
db.exec(`CREATE TABLE IF NOT EXISTS installments (id INTEGER PRIMARY KEY, invoice_id INTEGER NOT NULL, party_id INTEGER, seq INTEGER, due_date TEXT, amount REAL, paid REAL DEFAULT 0, currency TEXT DEFAULT 'IQD', status TEXT DEFAULT 'open');
CREATE INDEX IF NOT EXISTS inst_inv ON installments(invoice_id);
CREATE TABLE IF NOT EXISTS partners (id INTEGER PRIMARY KEY, name TEXT NOT NULL, share REAL DEFAULT 0, notes TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS attendance (id INTEGER PRIMARY KEY, emp_id INTEGER NOT NULL, date TEXT NOT NULL, time_in TEXT, time_out TEXT, notes TEXT, created_by TEXT);
CREATE TABLE IF NOT EXISTS emp_adds (id INTEGER PRIMARY KEY, emp_id INTEGER NOT NULL, date TEXT NOT NULL, kind TEXT NOT NULL, amount REAL NOT NULL, notes TEXT, payroll_id INTEGER, created_by TEXT);
CREATE TABLE IF NOT EXISTS payrolls (id INTEGER PRIMARY KEY, month TEXT NOT NULL, date TEXT, total REAL, lines TEXT, journal_id INTEGER, status TEXT DEFAULT 'posted', created_by TEXT, created_at TEXT, void_reason TEXT);
CREATE INDEX IF NOT EXISTS inv_party ON invoices(party_id);
CREATE INDEX IF NOT EXISTS il_inv ON invoice_lines(invoice_id);
CREATE INDEX IF NOT EXISTS v_party ON vouchers(party_id);`);
if (!getSet('mig_v2')) tx(() => {
  if (!one("SELECT 1 x FROM accounts WHERE code='414'")) run("INSERT INTO accounts(code,name,parent,type,is_group) VALUES('414','مردودات ومسموحات المبيعات','41','revenue',0)");
  const defs = { acc_sales_returns: '414', acc_salaries: '311', acc_purchase_exp: '334', def_tier: 'r', def_pay_sale: 'cash', def_pay_pur: 'credit', def_sale_cur: 'IQD', def_pur_cur: 'IQD',
    round_to: '250', round_type: 'nearest', opt_new_after_save: '1', opt_warn_below_cost: '1', company_activity: 'بيع وتنصيب منظومات الطاقة الشمسية والمقاولات والتجارة العامة', wa_cc: '964',
    mtypes_in: 'تسديد دين,دفعة مقدمة,قبض فاتورة,إيرادات متنوعة', mtypes_out: 'تسديد مورد,رواتب,وقود ونقل,إيجار,كهرباء ومولدة,ضيافة,صيانة,مصاريف متنوعة' };
  for (const k in defs) if (getSet(k) == null) setSet(k, defs[k]);
  let cc = one("SELECT id FROM parties WHERE kind='customer' AND name='عميل نقدي'");
  if (!cc) cc = { id: Number(run("INSERT INTO parties(kind,name,currency,notes,active,created_at) VALUES('customer','عميل نقدي','IQD','زبون المبيعات النقدية — يُكتب اسم الزبون الفعلي في الفاتورة',1,?)", nowIso()).lastInsertRowid) };
  if (!getSet('def_customer')) setSet('def_customer', cc.id);
  setSet('mig_v2', '1');
});

/* ---------------- كلمات المرور والجلسات ---------------- */
function hashPass(p) { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + crypto.scryptSync(String(p), s, 32).toString('hex'); }
function checkPass(p, h) {
  if (!h || !h.includes(':')) return false;
  const [s, x] = h.split(':'); const a = crypto.scryptSync(String(p), s, 32), b = Buffer.from(x, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const fails = new Map();
const tooMany = k => { const f = fails.get(k); return f && f.n >= 5 && Date.now() < f.until; };
const fail = k => { const f = fails.get(k); fails.set(k, { n: f && Date.now() < f.until ? f.n + 1 : 1, until: Date.now() + 15 * 60e3 }); };
const SESSION_IDLE_H = 12;
// تنظيف دوري: عدّادات المحاولات المنتهية (كانت تتراكم في الذاكرة بلا حد) والجلسات الخاملة المنتهية
setInterval(() => {
  const n = Date.now(); for (const [k, f] of fails) if (n > f.until) fails.delete(k);
  try { run('DELETE FROM sessions WHERE last_seen < ?', new Date(n - SESSION_IDLE_H * 3600e3).toISOString()); } catch (e) { console.error('session purge failed', e.message); }
}, 10 * 60e3).unref();

/* الأدوار والصلاحيات (يطبّقها الخادم) */
/* المهام (الصلاحيات) المتاحة لإسنادها إلى الأدوار */
const PERMS = [
  ['gl', 'القيود اليومية ودليل الحسابات والسندات'],
  ['sales', 'عروض الأسعار وفواتير البيع والزبائن'],
  ['purchases', 'فواتير الشراء والموردون'],
  ['store', 'المواد والمخازن وحركات المخزن'],
  ['projects', 'المشاريع ومراكز الكلفة'],
  ['void', 'إلغاء المستندات'],
  ['reports', 'كل التقارير'],
  ['reports.sales', 'تقارير المبيعات والزبائن والمشاريع'],
  ['reports.store', 'تقارير المخزون']
];
const PERM_KEYS = PERMS.map(x => x[0]);
const DEFAULT_ROLES = {
  admin: { t: 'مدير النظام', d: 'كل شيء، والإعدادات والمستخدمون وقفل الفترات', p: ['*'] },
  accountant: { t: 'محاسب', d: 'كل العمليات المحاسبية والتقارير والإلغاء', p: ['gl', 'sales', 'purchases', 'store', 'projects', 'reports', 'void'] },
  sales: { t: 'مبيعات', d: 'عروض الأسعار وفواتير البيع والزبائن والمشاريع وتقارير المبيعات', p: ['sales', 'projects', 'reports.sales'] },
  purchases: { t: 'مشتريات', d: 'فواتير الشراء والموردون والمواد وتقارير المخزون', p: ['purchases', 'store', 'reports.store'] },
  store: { t: 'أمين مخزن', d: 'المواد وحركات المخزن وتقارير المخزون', p: ['store', 'reports.store'] },
  viewer: { t: 'اطلاع على التقارير', d: 'كل التقارير بدون أي تعديل', p: ['reports'] }
};
/* الأدوار تُحفظ في الإعدادات (roles_json) ويمكن تعديلها من نافذة المستخدمين والصلاحيات */
const ROLES = {};
function loadRoles() {
  let saved = null; try { saved = JSON.parse(getSet('roles_json') || 'null'); } catch { saved = null; }
  const src = saved && typeof saved === 'object' ? saved : DEFAULT_ROLES;
  for (const k of Object.keys(ROLES)) delete ROLES[k];
  for (const [k, v] of Object.entries(src)) ROLES[k] = { t: String(v.t || k), d: String(v.d || ''), p: Array.isArray(v.p) ? v.p.filter(x => PERM_KEYS.includes(x)) : [] };
  ROLES.admin = { ...DEFAULT_ROLES.admin, d: (src.admin && src.admin.d) || DEFAULT_ROLES.admin.d }; /* المدير دائماً بكل الصلاحيات */
}
loadRoles();
function can(u, p) {
  const ps = (ROLES[u.role] || {}).p || [];
  return ps.includes('*') || ps.includes(p) || (p.startsWith('reports.') && ps.includes('reports'));
}

/* ---------------- أدوات مشتركة ---------------- */
function nextNo(prefix, date) {
  const y = String(date || today()).slice(0, 4), key = prefix + '-' + y;
  const r = one('SELECT n FROM counters WHERE key=?', key);
  const n = (r ? r.n : 0) + 1;
  run('INSERT INTO counters(key,n) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET n=excluded.n', key, n);
  return `${prefix}-${y}-${String(n).padStart(4, '0')}`;
}
function audit(u, action, entity, id, details, ip) {
  run('INSERT INTO audit(at,user,action,entity,entity_id,details,ip) VALUES(?,?,?,?,?,?,?)', nowIso(), u ? u.username : '', action, entity, String(id == null ? '' : id), details ? JSON.stringify(details).slice(0, 4000) : null, ip || null);
}
// فواتير البيع والشراء: التاريخ حر ويمكن اختيار تاريخ سابق (2026-12-05) — لا يُطبَّق عليها قفل الفترة
let LOCK_OFF = 0;
function noLock(fn) { LOCK_OFF++; try { return fn(); } finally { LOCK_OFF--; } }
function checkDate(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d || ''))) throw new Bad('التاريخ غير صحيح');
  if (LOCK_OFF) return;
  const lock = getSet('lock_date');
  if (lock && d <= lock) throw new Bad('الفترة مقفلة حتى ' + lock + ' — لا يمكن التسجيل أو الإلغاء بتاريخ سابق');
}
function rateOf(currency, rate) {
  if ((currency || 'IQD') === 'IQD') return 1;
  const r = Number(rate) || Number(getSet('usd_rate'));
  if (!(r > 0)) throw new Bad('سعر الصرف مطلوب');
  return r;
}
function account(code) {
  const a = one('SELECT * FROM accounts WHERE code=?', String(code || ''));
  if (!a) throw new Bad('الحساب غير موجود: ' + code);
  if (a.is_group) throw new Bad('لا يمكن القيد على حساب تجميعي: ' + a.code + ' ' + a.name);
  if (!a.active) throw new Bad('الحساب معطّل: ' + a.code);
  return a;
}
function party(id, kind) {
  if (!id) return null;
  const p = one('SELECT * FROM parties WHERE id=?', Number(id));
  if (!p) throw new Bad('الجهة غير موجودة');
  if (kind && p.kind !== kind && !(kind === 'customer' && p.kind === 'both') && !(kind === 'supplier' && p.kind === 'both')) throw new Bad('نوع الجهة غير مناسب');
  return p;
}
function partyAccount(p) {
  if (p.account_code) return p.account_code;
  return getSet(p.kind === 'supplier' ? 'acc_suppliers' : p.kind === 'employee' ? 'acc_advances' : 'acc_customers');
}

/**
 * ترحيل قيد: lines = [{account, debit|credit بعملة القيد, party_id, project_id, memo}]
 * المبالغ تُحوَّل إلى الدينار بسعر الصرف وتُحفظ بالعملة الأصلية أيضاً. يجب أن يتوازن القيد.
 */
function postJournal(j, user) {
  checkDate(j.date);
  const cur = j.currency || 'IQD', rate = rateOf(cur, j.rate);
  const lines = (j.lines || []).filter(l => (r2(l.debit) || r2(l.credit)) && (l.iqd == null || r2(l.iqd)));
  if (lines.length < 2) throw new Bad('القيد يحتاج طرفين على الأقل');
  let td = 0, tc = 0;
  const rows = lines.map(l => {
    account(l.account);
    // iqd: مبلغ محدد بالدينار (كلفة المخزون) — يُحفظ كما هو ويُشتق المبلغ الأجنبي منه
    const fd = l.iqd != null && l.debit ? r2(l.iqd / rate) : r2(l.debit), fc = l.iqd != null && l.credit ? r2(l.iqd / rate) : r2(l.credit);
    if (fd < 0 || fc < 0) throw new Bad('لا تُقبل المبالغ السالبة');
    const d = l.iqd != null && l.debit ? r2(l.iqd) : cur === 'IQD' ? fd : r2(fd * rate), c = l.iqd != null && l.credit ? r2(l.iqd) : cur === 'IQD' ? fc : r2(fc * rate);
    td += d; tc += c;
    return { a: String(l.account), party: l.party_id || null, proj: l.project_id || null, d, c, fd, fc, memo: l.memo || null };
  });
  const diff = r2(td - tc);
  if (Math.abs(diff) > 0.009) {
    if (cur !== 'IQD' && Math.abs(diff) <= 1) { const x = rows[rows.length - 1]; if (x.d) x.d = r2(x.d - diff); else x.c = r2(x.c + diff); }
    else throw new Bad('القيد غير متوازن: المدين ' + r2(td) + ' والدائن ' + r2(tc));
  }
  const no = nextNo('JV', j.date);
  const jid = Number(run('INSERT INTO journals(no,date,kind,ref_type,ref_id,memo,status,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
    no, j.date, j.kind || 'manual', j.ref_type || null, j.ref_id || null, j.memo || null, 'posted', user ? user.username : '', nowIso()).lastInsertRowid);
  const ins = db.prepare('INSERT INTO journal_lines(journal_id,account_code,party_id,project_id,debit,credit,currency,rate,fc_debit,fc_credit,memo) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
  rows.forEach(x => ins.run(jid, x.a, x.party, x.proj, x.d, x.c, cur, rate, x.fd, x.fc, x.memo));
  return jid;
}
function voidJournal(jid, reason) { if (jid) run("UPDATE journals SET status='void', void_reason=? WHERE id=?", reason || null, jid); }

/* المخزون: كمية ورصيد بالمتوسط المرجّح (بالدينار) */
function stockState(itemId, whId) {
  const r = one(`SELECT COALESCE(SUM(qty),0) q, COALESCE(SUM(qty*unit_cost),0) v FROM stock_moves WHERE item_id=? AND void=0 ${whId ? 'AND warehouse_id=?' : ''}`, ...(whId ? [itemId, whId] : [itemId]));
  return { qty: Math.round(r.q * 1000) / 1000, value: r2(r.v) };
}
function avgCost(itemId) { const s = stockState(itemId); return s.qty > 0 ? s.value / s.qty : (one('SELECT unit_cost c FROM stock_moves WHERE item_id=? AND void=0 AND qty>0 ORDER BY id DESC LIMIT 1', itemId) || {}).c || 0; }
function move(date, item, wh, qty, cost, refType, refId, proj) {
  run('INSERT INTO stock_moves(date,item_id,warehouse_id,qty,unit_cost,ref_type,ref_id,project_id) VALUES(?,?,?,?,?,?,?,?)', date, item, wh, qty, cost, refType, refId, proj || null);
}
function needStock(item, wh, qty) {
  const s = stockState(item.id, wh);
  if (s.qty + 1e-9 < qty) throw new Bad(`الكمية غير كافية في المخزن للمادة «${item.name}»: المتوفر ${s.qty} والمطلوب ${qty}`);
}
const itemInv = it => it.inv_account || getSet('acc_inventory');

/* ---------------- المستندات ---------------- */
function cleanLines(lines) {
  return (lines || []).map(l => {
    const o = { item_id: l.item_id ? Number(l.item_id) : null, description: String(l.description || '').trim(), qty: Number(l.qty) || 0, unit_price: r2(l.unit_price), account_code: l.account_code || null, notes: String(l.notes || '').trim().slice(0, 300) || null };
    // الكمية بوحدة التعبئة (كارتون/ربطة…): تُخزَّن بالقطع، والسعر للتعبئة يبقى دقيقاً
    const pc = Number(l.pack_count) || 0, it = o.item_id && pc > 0 ? one('SELECT pack_unit, pack_qty FROM items WHERE id=?', o.item_id) : null;
    if (it && it.pack_unit && it.pack_qty > 1) {
      o.pack_unit = it.pack_unit; o.pack_count = pc; o.pack_price = r2(l.pack_price);
      o.qty = pc * it.pack_qty; o.unit_price = r2(pc * o.pack_price) / o.qty;
    }
    return o;
  }).filter(l => l.qty && (l.item_id || l.description));
}
/* ---------- الفواتير: بيع، شراء، مرتجع بيع، مرتجع شراء — مع طرق الدفع والأقساط ومصاريف الشراء ---------- */
const INV_T = {
  sale: { kind: 'customer', pre: 'SI', name: 'فاتورة بيع', sale: true, ret: false },
  purchase: { kind: 'supplier', pre: 'PI', name: 'فاتورة شراء', sale: false, ret: false },
  sale_return: { kind: 'customer', pre: 'RS', name: 'مرتجع مبيعات', sale: true, ret: true },
  purchase_return: { kind: 'supplier', pre: 'RP', name: 'مرتجع مشتريات', sale: false, ret: true }
};
const invPerm = t => (INV_T[t] || INV_T.sale).sale ? 'sales' : 'purchases';
const PAY_T = { cash: 'نقدي', credit: 'آجل', partial: 'واصل جزئي', installment: 'أقساط', quote: 'عرض سعر' };
const flag = k => getSet(k) === '1';
/* صندوق المستخدم (من بطاقة المستخدم) بحسب العملة، وإلا الصندوق الافتراضي */
function cashBox(user, cur) {
  const u = user && user.id ? one('SELECT cash_account FROM users WHERE id=?', user.id) : null;
  if (u && u.cash_account) {
    const a = one('SELECT * FROM accounts WHERE code=?', u.cash_account);
    if (a && !a.is_group && a.active && (cur === 'USD') === /دولار|\$/.test(a.name)) return a.code;
  }
  return getSet(cur === 'USD' ? 'acc_cash_usd' : 'acc_cash_iqd');
}
function invoiceCore(b, user, opt) {
  opt = opt || {};
  const type = INV_T[b.type] ? b.type : 'sale', T = INV_T[type];
  const date = b.date || today(); checkDate(date);
  const p = party(b.party_id || (T.sale ? getSet('def_customer') : null), T.kind); if (!p) throw new Bad(T.sale ? 'اختر الزبون' : 'اختر المورد');
  if (!p.active) throw new Bad('الحساب «' + p.name + '» معطّل');
  const cur = b.currency === 'USD' ? 'USD' : 'IQD', rate = rateOf(cur, b.rate);
  const wh = Number(b.warehouse_id) || (one('SELECT id FROM warehouses WHERE active=1 ORDER BY id') || {}).id;
  if (!one('SELECT 1 x FROM warehouses WHERE id=?', wh)) throw new Bad('اختر المخزن');
  const proj = b.project_id ? Number(b.project_id) : null, rep = b.rep_id ? Number(b.rep_id) : null;
  if (rep && !one('SELECT 1 x FROM parties WHERE id=?', rep)) throw new Bad('المندوب غير موجود');
  const lines = cleanLines(b.lines); if (!lines.length) throw new Bad('أضف مادة واحدة على الأقل');
  let sub = 0;
  lines.forEach(l => {
    if (l.qty <= 0) throw new Bad('الكمية يجب أن تكون أكبر من صفر');
    if (l.unit_price < 0) throw new Bad('السعر لا يكون سالباً');
    l.total = l.pack_unit ? r2(l.pack_count * l.pack_price) : r2(l.qty * l.unit_price); sub += l.total;
    l.item = l.item_id ? one('SELECT * FROM items WHERE id=?', l.item_id) : null;
    if (l.item_id && !l.item) throw new Bad('مادة غير موجودة');
    if (!l.description && l.item) l.description = l.item.name;
  });
  sub = r2(sub);
  const pct = Math.max(0, Number(b.discount_pct) || 0);
  let disc = r2(b.discount);
  if (pct && !disc) disc = r2(sub * pct / 100);
  const tax = r2(b.tax);
  if (disc < 0 || disc > sub) throw new Bad('الخصم غير صحيح');
  if (tax < 0) throw new Bad('الرسوم لا تكون سالبة');
  let total = r2(sub - disc + tax), radj = 0;
  if (type === 'sale' && cur === 'IQD' && flag('opt_round')) {
    const step = Number(getSet('round_to')) || 250, ty = getSet('round_type') || 'nearest';
    const rt = ty === 'up' ? Math.ceil(total / step) * step : ty === 'down' ? Math.floor(total / step) * step : Math.round(total / step) * step;
    radj = r2(rt - total); total = r2(rt);
  }
  /* مصاريف الشراء (نقل، تحميل، كمرك…) تُوزَّع على كلفة المواد أو تُحمَّل على حساب المصاريف */
  const exps = type === 'purchase' ? (Array.isArray(b.expenses) ? b.expenses : []).map(e => ({ desc: String(e.desc || 'مصاريف').trim() || 'مصاريف', amount: r2(e.amount) })).filter(e => e.amount) : [];
  if (exps.some(e => e.amount < 0)) throw new Bad('مبلغ المصروف لا يكون سالباً');
  const expTotal = r2(exps.reduce((s, e) => s + e.amount, 0)), distribute = b.distribute === false || b.distribute === 0 || b.distribute === '0' ? 0 : 1, expPay = b.exp_pay === 'supplier' ? 'supplier' : 'cash';
  /* طريقة الدفع */
  // الواجهة الكلاسيكية (أُعيدت 2026-12-03) لا ترسل نوع الدفع: الفاتورة على الحساب والتسديد بسند منفصل كما كانت
  let pay = PAY_T[b.pay_type] ? b.pay_type : 'credit';
  if (pay === 'quote') pay = 'credit';
  if (pay === 'installment' && type !== 'sale') pay = 'partial';
  const due = r2(total + (expPay === 'supplier' ? expTotal : 0));
  const paid = pay === 'cash' ? due : pay === 'credit' ? 0 : r2(b.paid);
  if (paid < 0 || paid > due + 0.009) throw new Bad('المبلغ الواصل أكبر من مبلغ الفاتورة');
  const remain = r2(due - paid);
  if (type === 'sale' && remain > 0.009 && Number(p.id) === Number(getSet('def_customer'))) throw new Bad('البيع الآجل أو بالأقساط يحتاج حساب زبون — اختر الزبون من القائمة أو أضفه (العميل النقدي للبيع النقدي فقط)');
  if (type === 'sale' && remain > 0.009 && p.credit_limit > 0 && !b.force_limit) {
    const bal = (one(`SELECT COALESCE(SUM(l.debit-l.credit),0) b FROM journal_lines l JOIN journals j ON j.id=l.journal_id WHERE j.status='posted' AND l.party_id=?`, p.id) || {}).b || 0;
    if (bal + remain * rate > p.credit_limit) throw new Bad(`تجاوز حد الدين للزبون: الرصيد ${Math.round(bal)} + الباقي ${Math.round(remain * rate)} أكبر من الحد ${Math.round(p.credit_limit)} د.ع`, 409);
  }
  const box = account(b.cash_account || cashBox(user, cur)).code;
  const no = opt.no || nextNo(T.pre, date);
  const ret = type.endsWith('_return') && b.return_of ? one('SELECT * FROM invoices WHERE id=?', Number(b.return_of)) : null;
  const id = Number(run(`INSERT INTO invoices(type,no,date,due_date,party_id,project_id,warehouse_id,currency,rate,subtotal,discount,tax,total,notes,supplier_ref,quote_id,status,created_by,created_at,
      cust_name,cust_phone,cust_address,receipt_no,price_tier,rep_id,pay_type,paid,discount_pct,round_adj,expenses,expenses_json,exp_pay,distribute,return_of,cash_account,updated_at,updated_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    type, no, date, b.due_date || null, p.id, proj, wh, cur, rate, sub, disc, tax, total, b.notes || null, b.supplier_ref || null, b.quote_id || null, 'posted', opt.created_by || user.username, opt.created_at || nowIso(),
    String(b.cust_name || '').trim() || null, String(b.cust_phone || '').trim() || null, String(b.cust_address || '').trim() || null, String(b.receipt_no || '').trim() || null,
    ['r', 'w', 'a'].includes(b.price_tier) ? b.price_tier : null, rep, pay, paid, pct || null, radj || null, expTotal || null, exps.length ? JSON.stringify(exps) : null, exps.length ? expPay : null, exps.length ? distribute : null,
    ret ? ret.id : null, box, opt.created_by ? nowIso() : null, opt.created_by ? user.username : null).lastInsertRowid);
  const insL = db.prepare('INSERT INTO invoice_lines(invoice_id,item_id,description,qty,unit_price,total,account_code,unit_cost,pack_unit,pack_count,pack_price,notes,extra_cost) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)');
  const addL = (l, acc, uc) => insL.run(id, l.item_id, l.description, l.qty, l.unit_price, l.total, acc, uc, l.pack_unit || null, l.pack_count || null, l.pack_price || null, String(l.notes || '').trim() || null, l.share || null);
  const jl = [], pAcc = partyAccount(p), pname = (b.cust_name && Number(p.id) === Number(getSet('def_customer')) ? b.cust_name : p.name);
  if (type === 'sale' || type === 'sale_return') {
    const S = type === 'sale';
    jl.push({ account: pAcc, [S ? 'debit' : 'credit']: total, party_id: p.id, project_id: proj, memo: T.name + ' ' + no });
    lines.forEach(l => {
      const rev = S ? (l.account_code || (l.item && l.item.revenue_account) || (l.item && l.item.stock ? getSet('acc_sales') : getSet('acc_services'))) : (l.account_code || getSet('acc_sales_returns') || getSet('acc_sales'));
      account(rev);
      let uc = null;
      if (l.item && l.item.stock) {
        if (S) { if (!flag('opt_neg_sale')) needStock(l.item, wh, l.qty); uc = avgCost(l.item.id); move(date, l.item.id, wh, -l.qty, uc, 'invoice', id, proj); }
        else {
          const orig = ret ? one('SELECT unit_cost FROM invoice_lines WHERE invoice_id=? AND item_id=? AND unit_cost IS NOT NULL LIMIT 1', ret.id, l.item.id) : null;
          uc = orig && orig.unit_cost != null ? orig.unit_cost : avgCost(l.item.id); move(date, l.item.id, wh, l.qty, uc, 'invoice', id, proj);
        }
        const c = r2(uc * l.qty);
        if (c) {
          jl.push({ account: getSet('acc_cogs'), [S ? 'debit' : 'credit']: 1, iqd: c, project_id: proj, memo: (S ? 'كلفة ' : 'كلفة مرتجع ') + l.description });
          jl.push({ account: itemInv(l.item), [S ? 'credit' : 'debit']: 1, iqd: c, project_id: proj, memo: (S ? 'إخراج مخزني ' : 'إرجاع للمخزن ') + l.description });
        }
      }
      addL(l, rev, uc);
      jl.push({ account: rev, [S ? 'credit' : 'debit']: l.total, project_id: proj, memo: l.description });
    });
    if (disc) jl.push({ account: getSet('acc_discount_allowed'), [S ? 'debit' : 'credit']: disc, project_id: proj, memo: 'خصم مسموح به' });
    if (tax) jl.push({ account: getSet('acc_tax'), [S ? 'credit' : 'debit']: tax, memo: 'ضريبة / رسوم' });
    if (radj > 0) jl.push({ account: getSet('acc_round_gain') || '499', credit: radj, memo: 'تقريب الفاتورة' });
    if (radj < 0) jl.push({ account: getSet('acc_discount_allowed'), debit: -radj, memo: 'تقريب الفاتورة' });
  } else {
    const P = type === 'purchase';
    jl.push({ account: pAcc, [P ? 'credit' : 'debit']: r2(total + (P && expPay === 'supplier' ? expTotal : 0)), party_id: p.id, project_id: proj, memo: T.name + ' ' + no + (b.supplier_ref ? ' (' + b.supplier_ref + ')' : '') });
    const ratio = sub ? (sub - disc) / sub : 1;
    lines.forEach(l => { l.net = r2(l.total * ratio); });
    const nd = r2(sub - disc - lines.reduce((s, l) => s + l.net, 0)); if (nd) lines[lines.length - 1].net = r2(lines[lines.length - 1].net + nd);
    if (P && expTotal && distribute) {
      const base = lines.reduce((s, l) => s + l.net, 0) || 1;
      lines.forEach(l => { l.share = r2(expTotal * l.net / base); });
      const sd = r2(expTotal - lines.reduce((s, l) => s + l.share, 0)); if (sd) lines[lines.length - 1].share = r2(lines[lines.length - 1].share + sd);
    }
    lines.forEach(l => {
      const val = r2(l.net + (l.share || 0));
      if (l.item && l.item.stock) {
        const uc = (val * rate) / l.qty;
        if (P) move(date, l.item.id, wh, l.qty, uc, 'invoice', id, proj);
        else { needStock(l.item, wh, l.qty); move(date, l.item.id, wh, -l.qty, uc, 'invoice', id, proj); }
        addL(l, itemInv(l.item), uc);
        jl.push({ account: itemInv(l.item), [P ? 'debit' : 'credit']: val, project_id: proj, memo: l.description });
      } else {
        const ex = l.account_code || getSet('acc_purchases_service'); account(ex);
        addL(l, ex, null);
        jl.push({ account: ex, [P ? 'debit' : 'credit']: val, project_id: proj, memo: l.description });
      }
    });
    if (tax) jl.push({ account: getSet('acc_tax'), [P ? 'debit' : 'credit']: tax, memo: 'ضريبة / رسوم' });
    if (P && expTotal) {
      if (!distribute) jl.push({ account: getSet('acc_purchase_exp') || '334', debit: expTotal, project_id: proj, memo: 'مصاريف شراء: ' + exps.map(e => e.desc).join('، ') });
      if (expPay === 'cash') jl.push({ account: box, credit: expTotal, project_id: proj, memo: 'مصاريف فاتورة شراء ' + no });
    }
  }
  const jid = postJournal({ date, currency: cur, rate, kind: T.sale ? 'sale' : 'purchase', ref_type: 'invoice', ref_id: id, memo: T.name + ' ' + no + ' – ' + pname, lines: jl }, user);
  run('UPDATE invoices SET journal_id=? WHERE id=?', jid, id);
  /* المبلغ الواصل: سند قبض/صرف تلقائي مرتبط بالفاتورة */
  if (paid > 0.004) voucherCore({ type: type === 'sale' || type === 'purchase_return' ? 'receipt' : 'payment', date, currency: cur, rate, amount: paid, party_id: p.id, cash_account: box, project_id: proj,
    memo: (type === 'sale' || type === 'purchase_return' ? 'قبض ' : 'تسديد ') + T.name + ' ' + no, payee: pname, invoice_id: id, grp: 'inv:' + id, mtype: type === 'sale' ? 'قبض فاتورة' : type === 'purchase' ? 'تسديد مورد' : 'مرتجع' }, user);
  /* الأقساط: الباقي يُقسَّم على أشهر متتالية */
  if (pay === 'installment' && remain > 0.004) {
    const n = Math.max(1, Math.min(120, Math.floor(Number(b.inst_count) || 1)));
    let d0 = /^\d{4}-\d{2}-\d{2}$/.test(String(b.inst_start || '')) ? b.inst_start : null;
    if (!d0) { const d = new Date(date + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1); d0 = d.toISOString().slice(0, 10); }
    const dec = cur === 'USD' ? 100 : 1, each = Math.floor(remain / n * dec) / dec;
    for (let i = 0; i < n; i++) {
      const d = new Date(d0 + 'T00:00:00Z'); const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + i);
      const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last));
      run('INSERT INTO installments(invoice_id,party_id,seq,due_date,amount,currency) VALUES(?,?,?,?,?,?)', id, p.id, i + 1, d.toISOString().slice(0, 10), i === n - 1 ? r2(remain - each * (n - 1)) : each, cur);
    }
  }
  if (b.quote_id) run("UPDATE quotations SET status='invoiced', invoice_id=?, updated_at=? WHERE id=?", id, nowIso(), Number(b.quote_id));
  return id;
}
function createInvoice(b, user) { return tx(() => invoiceCore(b, user)); }
function voidDocCore(table, id, reason, user) {
  const d = one(`SELECT * FROM ${table} WHERE id=?`, Number(id));
  if (!d) throw new Bad('المستند غير موجود', 404);
  if (d.status === 'void') throw new Bad('المستند ملغى مسبقاً');
  checkDate(d.date);
  const refType = table === 'invoices' ? 'invoice' : table === 'stock_docs' ? 'stock' : null;
  if (refType) {
    // منع إلغاء مستند إدخال إذا كانت الكمية قد صُرفت
    for (const m of all('SELECT * FROM stock_moves WHERE ref_type=? AND ref_id=? AND void=0 AND qty>0', refType, d.id)) {
      const s = stockState(m.item_id, m.warehouse_id);
      if (s.qty + 1e-9 < m.qty && !flag('opt_neg_sale')) throw new Bad('لا يمكن الإلغاء: كمية من هذا المستند صُرفت لاحقاً. ألغِ المستندات اللاحقة أو سجّل تسوية.');
    }
    run('UPDATE stock_moves SET void=1 WHERE ref_type=? AND ref_id=?', refType, d.id);
  }
  if (table === 'invoices') {
    if (one("SELECT 1 x FROM invoices WHERE return_of=? AND status='posted' LIMIT 1", d.id)) throw new Bad('للفاتورة مرتجع مرحّل — ألغِ المرتجع أولاً');
    if (d.type === 'sale' && d.quote_id) run("UPDATE quotations SET status='accepted', invoice_id=NULL WHERE id=?", d.quote_id);
    for (const v of all("SELECT * FROM vouchers WHERE invoice_id=? AND grp=? AND status='posted'", d.id, 'inv:' + d.id)) { run("UPDATE vouchers SET status='void', void_reason=? WHERE id=?", reason || null, v.id); voidJournal(v.journal_id, reason); }
    run("UPDATE installments SET status='void' WHERE invoice_id=?", d.id);
  }
  if (table === 'payrolls') run('UPDATE emp_adds SET payroll_id=NULL WHERE payroll_id=?', d.id);
  run(`UPDATE ${table} SET status='void', void_reason=? WHERE id=?`, reason || null, d.id);
  voidJournal(d.journal_id, reason);
  return d;
}
function voidDoc(table, id, reason, user) { return tx(() => voidDocCore(table, id, reason, user)); }
/* تعديل فاتورة مرحّلة: تُلغى القديمة (تبقى في السجل) وتُنشأ نسخة جديدة بالرقم نفسه */
function editInvoice(id, b, user) {
  return tx(() => {
    const old = one('SELECT * FROM invoices WHERE id=?', Number(id)); if (!old) throw new Bad('الفاتورة غير موجودة', 404);
    if (old.status === 'void') throw new Bad('الفاتورة ملغاة ولا تُعدَّل');
    if (one("SELECT 1 x FROM installments WHERE invoice_id=? AND paid>0.004 AND status<>'void' LIMIT 1", old.id)) throw new Bad('سُدّدت أقساط من هذه الفاتورة — لا تُعدَّل. سجّل مرتجعاً أو سند تسوية بدلاً من ذلك');
    voidDocCore('invoices', old.id, 'تعديل الفاتورة', user);
    run('UPDATE invoices SET no=? WHERE id=?', old.no + '/م' + old.id, old.id);
    b.type = old.type;
    return invoiceCore(b, user, { no: old.no, created_by: old.created_by, created_at: old.created_at });
  });
}
/* ---------- السندات: قبض، صرف، سند (تحويل من حساب إلى حساب) ---------- */
const V_T = { receipt: { pre: 'RV', name: 'سند قبض' }, payment: { pre: 'PV', name: 'سند صرف' }, transfer: { pre: 'TV', name: 'سند' } };
/* مرجع حساب: p:رقم الجهة أو a:رمز الحساب */
function resolveRef(ref) {
  const s = String(ref || '');
  if (/^p:\d+$/.test(s)) { const p = party(s.slice(2)); return { party: p, account: partyAccount(p), name: p.name }; }
  if (/^a:\d+$/.test(s)) { const a = account(s.slice(2)); return { party: null, account: a.code, name: a.name }; }
  return null;
}
function voucherCore(b, user, opt) {
  opt = opt || {};
  const type = V_T[b.type] ? b.type : 'receipt', T = V_T[type];
  const date = b.date || today(); checkDate(date);
  const cur = b.currency === 'USD' ? 'USD' : 'IQD', rate = rateOf(cur, b.rate);
  const amount = r2(b.amount); if (!(amount > 0)) throw new Bad('المبلغ مطلوب');
  let other = b.ref ? resolveRef(b.ref) : b.party_id ? (p => ({ party: p, account: partyAccount(p), name: p.name }))(party(b.party_id)) : b.counter_account ? { party: null, account: account(b.counter_account).code } : null;
  if (!other) throw new Bad(type === 'transfer' ? 'اختر الحساب المحوَّل منه' : 'اختر الجهة أو الحساب المقابل');
  account(other.account);
  let box;
  if (type === 'transfer') { box = resolveRef(b.to_ref); if (!box) throw new Bad('اختر الحساب المحوَّل إليه'); }
  else box = { party: null, account: account(b.cash_account || cashBox(user, cur)).code };
  if (box.account === other.account && (box.party ? box.party.id : 0) === (other.party ? other.party.id : 0)) throw new Bad('الحساب المدين والدائن متطابقان');
  const proj = b.project_id ? Number(b.project_id) : null;
  const no = opt.no || nextNo(T.pre, date);
  const id = Number(run(`INSERT INTO vouchers(type,no,date,party_id,counter_account,cash_account,to_party_id,project_id,currency,rate,amount,payee,method,cheque_no,memo,invoice_id,status,created_by,created_at,receipt_no,mtype,grp,updated_at,updated_by)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    type, no, date, other.party ? other.party.id : null, other.account, box.account, box.party ? box.party.id : null, proj, cur, rate, amount, b.payee || (other.party && other.party.name) || null,
    ['cash', 'cheque', 'transfer'].includes(b.method) ? b.method : 'cash', b.cheque_no || null, b.memo || null, b.invoice_id || null, 'posted', opt.created_by || user.username, opt.created_at || nowIso(),
    String(b.receipt_no || '').trim() || null, String(b.mtype || '').trim() || null, b.grp || null, opt.created_by ? nowIso() : null, opt.created_by ? user.username : null).lastInsertRowid);
  const memo = T.name + ' ' + no + (b.memo ? ' – ' + b.memo : '');
  const dr = type === 'payment' ? other : box, cr = type === 'payment' ? box : other;
  const lines = [{ account: dr.account, debit: amount, party_id: dr.party ? dr.party.id : null, project_id: proj, memo }, { account: cr.account, credit: amount, party_id: cr.party ? cr.party.id : null, project_id: proj, memo }];
  const jid = postJournal({ date, currency: cur, rate, kind: type, ref_type: 'voucher', ref_id: id, memo, lines }, user);
  run('UPDATE vouchers SET journal_id=? WHERE id=?', jid, id);
  return id;
}
function createVoucher(b, user) { return tx(() => voucherCore(b, user)); }
/* سند بالعملتين: مبلغ بالدولار ومبلغ بالدينار في الشاشة نفسها ← سندان مرتبطان */
function createVoucherPair(b, user, opt) {
  const usd = r2(b.amount_usd), iqdA = r2(b.amount_iqd);
  if (!(usd > 0) && !(iqdA > 0)) return [voucherCore(b, user, opt)];
  const grp = b.grp || ('g' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex')), ids = [];
  if (iqdA > 0) ids.push(voucherCore(Object.assign({}, b, { currency: 'IQD', amount: iqdA, grp, cash_account: b.cash_account_iqd || (b.type !== 'transfer' && !b.cash_account_usd ? b.cash_account : null) }), user, opt));
  if (usd > 0) ids.push(voucherCore(Object.assign({}, b, { currency: 'USD', amount: usd, grp, cash_account: b.cash_account_usd || null }), user, opt && iqdA > 0 ? Object.assign({}, opt, { no: null }) : opt));
  return ids;
}
function createManualJournal(b, user) {
  return tx(() => {
    const jid = postJournal({ date: b.date || today(), currency: b.currency === 'USD' ? 'USD' : 'IQD', rate: b.rate, kind: b.kind === 'opening' ? 'opening' : 'manual', memo: b.memo, lines: (b.lines || []).map(l => ({ account: l.account, debit: l.debit, credit: l.credit, party_id: l.party_id ? Number(l.party_id) : null, project_id: l.project_id ? Number(l.project_id) : null, memo: l.memo })) }, user);
    return jid;
  });
}
/* حركات المخزن: إدخال افتتاحي، صرف لمشروع، تسوية جرد، تحويل بين مخازن */
function createStockDoc(b, user) {
  const type = ['opening', 'issue', 'adjust', 'transfer', 'return', 'loss'].includes(b.type) ? b.type : null;
  if (!type) throw new Bad('نوع الحركة غير صحيح');
  return tx(() => {
    const date = b.date || today(); checkDate(date);
    const wh = Number(b.warehouse_id); if (!one('SELECT 1 x FROM warehouses WHERE id=?', wh)) throw new Bad('اختر المخزن');
    const to = type === 'transfer' ? Number(b.to_warehouse_id) : null;
    if (type === 'transfer' && (!to || to === wh || !one('SELECT 1 x FROM warehouses WHERE id=?', to))) throw new Bad('اختر المخزن المحوَّل إليه');
    const proj = b.project_id ? Number(b.project_id) : null;
    if ((type === 'issue' || type === 'return') && !proj) throw new Bad('اختر المشروع');
    const lines = (b.lines || []).map(l => ({ item: one('SELECT * FROM items WHERE id=?', Number(l.item_id)), qty: Number(l.qty) || 0, cost: Number(l.unit_cost) || 0 })).filter(l => l.item && l.qty);
    if (!lines.length) throw new Bad('أضف مادة واحدة على الأقل');
    const no = nextNo({ opening: 'OS', issue: 'SO', adjust: 'SA', transfer: 'ST', return: 'SR', loss: 'SL' }[type], date);
    const id = Number(run('INSERT INTO stock_docs(type,no,date,warehouse_id,to_warehouse_id,project_id,memo,status,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)', type, no, date, wh, to, proj, b.memo || null, 'posted', user.username, nowIso()).lastInsertRowid);
    const jl = [];
    for (const l of lines) {
      if (!l.item.stock) throw new Bad('المادة «' + l.item.name + '» خدمية وليست مخزنية');
      const inv = itemInv(l.item);
      if (type === 'opening') {
        if (l.qty <= 0 || l.cost < 0) throw new Bad('الكمية والكلفة مطلوبتان');
        move(date, l.item.id, wh, l.qty, l.cost, 'stock', id); const v = r2(l.qty * l.cost);
        if (v) { jl.push({ account: inv, debit: v, memo: 'رصيد افتتاحي ' + l.item.name }); jl.push({ account: getSet('acc_opening'), credit: v, memo: 'رصيد افتتاحي ' + l.item.name }); }
      } else if (type === 'issue') {
        if (l.qty <= 0) throw new Bad('الكمية يجب أن تكون موجبة');
        needStock(l.item, wh, l.qty); const c = avgCost(l.item.id); move(date, l.item.id, wh, -l.qty, c, 'stock', id, proj); const v = r2(c * l.qty);
        if (v) { jl.push({ account: getSet('acc_cogs'), debit: v, project_id: proj, memo: 'صرف للمشروع: ' + l.item.name }); jl.push({ account: inv, credit: v, project_id: proj, memo: 'صرف للمشروع: ' + l.item.name }); }
      } else if (type === 'return') {
        if (l.qty <= 0) throw new Bad('الكمية يجب أن تكون موجبة');
        const c = avgCost(l.item.id); move(date, l.item.id, wh, l.qty, c, 'stock', id, proj); const v = r2(c * l.qty);
        if (v) { jl.push({ account: inv, debit: v, project_id: proj, memo: 'إرجاع من المشروع: ' + l.item.name }); jl.push({ account: getSet('acc_cogs'), credit: v, project_id: proj, memo: 'إرجاع من المشروع: ' + l.item.name }); }
      } else if (type === 'adjust') {
        // qty = الفرق (موجب زيادة، سالب عجز)
        const c = avgCost(l.item.id) || l.cost; if (l.qty < 0) needStock(l.item, wh, -l.qty);
        move(date, l.item.id, wh, l.qty, c, 'stock', id); const v = r2(Math.abs(l.qty) * c);
        if (v) {
          if (l.qty > 0) { jl.push({ account: inv, debit: v, memo: 'زيادة جرد ' + l.item.name }); jl.push({ account: getSet('acc_stock_gain'), credit: v, memo: 'زيادة جرد ' + l.item.name }); }
          else { jl.push({ account: getSet('acc_stock_loss'), debit: v, memo: 'عجز جرد ' + l.item.name }); jl.push({ account: inv, credit: v, memo: 'عجز جرد ' + l.item.name }); }
        }
      } else if (type === 'loss') {
        // خسائر المواد (تلف/كسر/فقدان): إخراج من المخزن على حساب عجز الجرد والخسائر
        if (l.qty <= 0) throw new Bad('الكمية يجب أن تكون موجبة');
        needStock(l.item, wh, l.qty); const c = avgCost(l.item.id); move(date, l.item.id, wh, -l.qty, c, 'stock', id); const v = r2(c * l.qty);
        if (v) { jl.push({ account: getSet('acc_stock_loss'), debit: v, memo: 'خسارة مواد: ' + l.item.name }); jl.push({ account: inv, credit: v, memo: 'خسارة مواد: ' + l.item.name }); }
      } else if (type === 'transfer') {
        if (l.qty <= 0) throw new Bad('الكمية يجب أن تكون موجبة');
        needStock(l.item, wh, l.qty); const c = avgCost(l.item.id);
        move(date, l.item.id, wh, -l.qty, c, 'stock', id); move(date, l.item.id, to, l.qty, c, 'stock', id);
      }
    }
    if (jl.length) { const jid = postJournal({ date, kind: 'stock', ref_type: 'stock', ref_id: id, memo: 'مستند مخزني ' + no + (b.memo ? ' – ' + b.memo : ''), lines: jl }, user); run('UPDATE stock_docs SET journal_id=? WHERE id=?', jid, id); }
    return id;
  });
}

/* ---------------- التقارير ---------------- */
const LIVE = "j.status='posted'";
function balances(from, to, extra, params) {
  return all(`SELECT l.account_code code, SUM(CASE WHEN j.date < ? THEN l.debit-l.credit ELSE 0 END) open,
      SUM(CASE WHEN j.date >= ? AND j.date <= ? THEN l.debit ELSE 0 END) d, SUM(CASE WHEN j.date >= ? AND j.date <= ? THEN l.credit ELSE 0 END) c
    FROM journal_lines l JOIN journals j ON j.id=l.journal_id WHERE ${LIVE} AND j.date <= ? ${extra || ''} GROUP BY l.account_code`,
    from, from, to, from, to, to, ...(params || []));
}
function rollup(rows) {
  // تجميع الأرصدة على الحسابات الأب
  const accs = all('SELECT * FROM accounts ORDER BY code');
  const map = new Map(accs.map(a => [a.code, Object.assign({}, a, { open: 0, d: 0, c: 0 })]));
  for (const r of rows) {
    let a = map.get(r.code);
    while (a) { a.open += r.open || 0; a.d += r.d || 0; a.c += r.c || 0; a = a.parent ? map.get(a.parent) : null; }
  }
  return [...map.values()].map(a => Object.assign(a, { open: r2(a.open), d: r2(a.d), c: r2(a.c), close: r2(a.open + a.d - a.c) }));
}
const REPORTS = {
  trial(q) {
    const from = q.from || '1900-01-01', to = q.to || today();
    let rows = rollup(balances(from, to));
    const lvl = Number(q.level) || 0;
    if (lvl) rows = rows.filter(a => a.code.length <= lvl || (!a.is_group && a.code.length < lvl));
    rows = rows.filter(a => a.open || a.d || a.c);
    const leaf = rows.filter(a => !a.is_group || (lvl && a.code.length === lvl));
    const top = rows.filter(a => !a.parent);
    return { from, to, rows, totals: { open: r2(top.reduce((s, a) => s + a.open, 0)), d: r2(top.reduce((s, a) => s + a.d, 0)), c: r2(top.reduce((s, a) => s + a.c, 0)) }, leafCount: leaf.length };
  },
  ledger(q) {
    const a = one('SELECT * FROM accounts WHERE code=?', String(q.account || ''));
    if (!a) throw new Bad('اختر الحساب');
    const from = q.from || '1900-01-01', to = q.to || today();
    const like = a.code + '%';
    const op = one(`SELECT COALESCE(SUM(l.debit-l.credit),0) b, COALESCE(SUM(l.fc_debit-l.fc_credit),0) fb FROM journal_lines l JOIN journals j ON j.id=l.journal_id WHERE ${LIVE} AND l.account_code LIKE ? AND j.date < ?`, like, from);
    const rows = all(`SELECT j.id jid, j.no, j.date, j.kind, j.ref_type, j.ref_id, j.memo jmemo, l.account_code, l.memo, l.debit, l.credit, l.currency, l.rate, l.fc_debit, l.fc_credit, p.name party, pr.name project
      FROM journal_lines l JOIN journals j ON j.id=l.journal_id LEFT JOIN parties p ON p.id=l.party_id LEFT JOIN projects pr ON pr.id=l.project_id
      WHERE ${LIVE} AND l.account_code LIKE ? AND j.date BETWEEN ? AND ? ORDER BY j.date, j.id, l.id`, like, from, to);
    let bal = r2(op.b); rows.forEach(r => { bal = r2(bal + r.debit - r.credit); r.balance = bal; });
    return { account: a, from, to, opening: r2(op.b), rows, closing: bal };
  },
  income(q) {
    const from = q.from || (today().slice(0, 4) + '-01-01'), to = q.to || today();
    const extra = q.project_id ? 'AND l.project_id=?' : ''; const ps = q.project_id ? [Number(q.project_id)] : [];
    const rows = rollup(balances(from, to, extra, ps)).filter(a => (a.type === 'revenue' || a.type === 'expense') && (a.d || a.c));
    rows.forEach(a => { a.amount = a.type === 'revenue' ? r2(a.c - a.d) : r2(a.d - a.c); });
    const rev = r2(rows.filter(a => a.type === 'revenue' && !a.parent).reduce((s, a) => s + a.amount, 0));
    const exp = r2(rows.filter(a => a.type === 'expense' && !a.parent).reduce((s, a) => s + a.amount, 0));
    return { from, to, rows, revenue: rev, expense: exp, net: r2(rev - exp) };
  },
  balance(q) {
    const to = q.to || today();
    const rows = rollup(balances('1900-01-01', to));
    const net = r2(rows.filter(a => !a.parent && (a.type === 'revenue' || a.type === 'expense')).reduce((s, a) => s - a.close, 0));
    const pick = t => rows.filter(a => a.type === t && a.close && a.code !== '2');
    const assets = pick('asset'), liab = pick('liability'), eq = pick('equity');
    const sumLeaf = (t, sign) => r2(rows.filter(a => a.type === t && !a.is_group).reduce((s, a) => s + sign * a.close, 0));
    const ta = sumLeaf('asset', 1), tl = sumLeaf('liability', -1), te = sumLeaf('equity', -1);
    return { to, assets, liabilities: liab, equity: eq, totalAssets: ta, totalLiabilities: tl, totalEquity: te, netIncome: net, check: r2(ta - tl - te - net) };
  },
  parties(q) {
    const kind = q.kind || 'customer', to = q.to || today();
    const rows = all(`SELECT p.id, p.name, p.phone, p.currency, p.kind, COALESCE(SUM(CASE WHEN j.id IS NOT NULL THEN l.debit-l.credit END),0) bal,
        COALESCE(SUM(CASE WHEN j.id IS NOT NULL AND l.currency='USD' THEN l.fc_debit-l.fc_credit END),0) usd,
        COALESCE(SUM(CASE WHEN j.id IS NOT NULL AND l.currency='IQD' THEN l.debit-l.credit END),0) iqd,
        MAX(j.date) last
      FROM parties p LEFT JOIN journal_lines l ON l.party_id=p.id LEFT JOIN journals j ON j.id=l.journal_id AND ${LIVE} AND j.date<=?
      WHERE p.kind=? OR (p.kind='both' AND ?<>'employee') GROUP BY p.id ORDER BY p.name`, to, kind, kind);
    rows.forEach(r => { r.bal = r2(r.bal); r.usd = r2(r.usd); r.iqd = r2(r.iqd); });
    // أعمار الذمم (للزبائن): الفواتير غير المسددة بطريقة الأقدم أولاً
    if (kind === 'customer' || kind === 'supplier') {
      const t = kind === 'customer' ? 'sale' : 'purchase', sign = kind === 'customer' ? 1 : -1;
      rows.forEach(r => {
        let open = sign * r.bal; const ag = { a0: 0, a30: 0, a60: 0, a90: 0 };
        for (const inv of all("SELECT date, total*rate t FROM invoices WHERE party_id=? AND type=? AND status='posted' AND date<=? ORDER BY date DESC, id DESC", r.id, t, to)) {
          if (open <= 0.009) break; const x = Math.min(open, inv.t); open -= x;
          const days = (Date.parse(to) - Date.parse(inv.date)) / 864e5;
          ag[days <= 30 ? 'a0' : days <= 60 ? 'a30' : days <= 90 ? 'a60' : 'a90'] += x;
        }
        if (open > 0.009) ag.a90 += open;
        Object.keys(ag).forEach(k => r[k] = r2(ag[k]));
      });
    }
    return { kind, to, rows };
  },
  statement(q) {
    const p = party(q.party_id); if (!p) throw new Bad('اختر الجهة');
    const from = q.from || '1900-01-01', to = q.to || today();
    const op = one(`SELECT COALESCE(SUM(l.debit-l.credit),0) b, COALESCE(SUM(CASE WHEN l.currency='USD' THEN l.fc_debit-l.fc_credit ELSE 0 END),0) u FROM journal_lines l JOIN journals j ON j.id=l.journal_id WHERE ${LIVE} AND l.party_id=? AND j.date<?`, p.id, from);
    const rows = all(`SELECT j.no, j.date, j.kind, j.ref_type, j.ref_id, j.memo jmemo, l.memo, l.debit, l.credit, l.currency, l.rate, l.fc_debit, l.fc_credit, pr.name project
      FROM journal_lines l JOIN journals j ON j.id=l.journal_id LEFT JOIN projects pr ON pr.id=l.project_id WHERE ${LIVE} AND l.party_id=? AND j.date BETWEEN ? AND ? ORDER BY j.date, j.id, l.id`, p.id, from, to);
    let b = r2(op.b), u = r2(op.u); rows.forEach(r => { b = r2(b + r.debit - r.credit); if (r.currency === 'USD') u = r2(u + r.fc_debit - r.fc_credit); r.balance = b; r.usdBalance = u; });
    return { party: p, from, to, opening: r2(op.b), openingUsd: r2(op.u), rows, closing: b, closingUsd: u };
  },
  inventory(q) {
    const wh = q.warehouse_id ? Number(q.warehouse_id) : null;
    const rows = all(`SELECT i.*, COALESCE(SUM(CASE WHEN m.void=0 ${wh ? 'AND m.warehouse_id=' + wh : ''} THEN m.qty END),0) qty,
        COALESCE(SUM(CASE WHEN m.void=0 THEN m.qty END),0) tq, COALESCE(SUM(CASE WHEN m.void=0 THEN m.qty*m.unit_cost END),0) tv
      FROM items i LEFT JOIN stock_moves m ON m.item_id=i.id WHERE i.stock=1 GROUP BY i.id ORDER BY i.category, i.name`);
    rows.forEach(r => { r.qty = Math.round(r.qty * 1000) / 1000; r.avg = r.tq > 0 ? r2(r.tv / r.tq) : 0; r.value = wh ? r2(r.qty * r.tv / (r.tq || 1)) : r2(r.tv); r.low = r.min_qty != null && r.qty <= r.min_qty; });
    return { rows, total: r2(rows.reduce((s, r) => s + r.value, 0)) };
  },
  itemcard(q) {
    const it = one('SELECT * FROM items WHERE id=?', Number(q.item_id)); if (!it) throw new Bad('اختر المادة');
    const rows = all(`SELECT m.*, w.name wh, pr.name project, CASE m.ref_type WHEN 'invoice' THEN (SELECT (CASE type WHEN 'sale' THEN 'بيع ' ELSE 'شراء ' END)||no FROM invoices WHERE id=m.ref_id) ELSE (SELECT no FROM stock_docs WHERE id=m.ref_id) END doc
      FROM stock_moves m LEFT JOIN warehouses w ON w.id=m.warehouse_id LEFT JOIN projects pr ON pr.id=m.project_id WHERE m.item_id=? AND m.void=0 ORDER BY m.date, m.id`, it.id);
    let q2 = 0, v = 0; rows.forEach(r => { q2 += r.qty; v += r.qty * r.unit_cost; r.balance = Math.round(q2 * 1000) / 1000; r.value = r2(v); });
    return { item: it, rows };
  },
  projects(q) {
    const from = q.from || '1900-01-01', to = q.to || today();
    const rows = all(`SELECT p.*, c.name customer,
        COALESCE(SUM(CASE WHEN a.type='revenue' THEN l.credit-l.debit END),0) revenue,
        COALESCE(SUM(CASE WHEN a.type='expense' THEN l.debit-l.credit END),0) cost,
        COALESCE(SUM(CASE WHEN l.account_code=? THEN l.debit-l.credit END),0) materials
      FROM projects p LEFT JOIN parties c ON c.id=p.customer_id
      LEFT JOIN journal_lines l ON l.project_id=p.id LEFT JOIN journals j ON j.id=l.journal_id AND ${LIVE} AND j.date BETWEEN ? AND ?
      LEFT JOIN accounts a ON a.code=l.account_code AND j.id IS NOT NULL
      GROUP BY p.id ORDER BY p.id DESC`, getSet('acc_cogs'), from, to);
    rows.forEach(r => { r.revenue = r2(r.revenue); r.cost = r2(r.cost); r.materials = r2(r.materials); r.profit = r2(r.revenue - r.cost); r.margin = r.revenue ? Math.round((r.profit / r.revenue) * 1000) / 10 : null;
      const rec = one(`SELECT COALESCE(SUM(l.credit-l.debit),0) x FROM journal_lines l JOIN journals j ON j.id=l.journal_id WHERE ${LIVE} AND l.project_id=? AND j.kind='receipt' AND l.account_code=?`, r.id, getSet('acc_customers'));
      r.collected = r2(rec.x); });
    return { from, to, rows };
  },
  sales(q) {
    const from = q.from || (today().slice(0, 7) + '-01'), to = q.to || today(), t = q.type === 'purchase' ? 'purchase' : 'sale';
    const rows = all(`SELECT i.*, p.name party, pr.name project FROM invoices i LEFT JOIN parties p ON p.id=i.party_id LEFT JOIN projects pr ON pr.id=i.project_id
      WHERE i.type=? AND i.date BETWEEN ? AND ? ORDER BY i.date, i.id`, t, from, to);
    const live = rows.filter(r => r.status === 'posted');
    return { type: t, from, to, rows, total: r2(live.reduce((s, r) => s + r.total * r.rate, 0)), count: live.length,
      byParty: all(`SELECT p.name, COUNT(*) n, SUM(i.total*i.rate) t FROM invoices i JOIN parties p ON p.id=i.party_id WHERE i.type=? AND i.status='posted' AND i.date BETWEEN ? AND ? GROUP BY p.id ORDER BY t DESC LIMIT 20`, t, from, to) };
  },
  cash(q) {
    const to = q.to || today();
    const order = String(getSet('dash_cash') || '').split(',').filter(Boolean);
    const codes = all("SELECT code,name,active FROM accounts WHERE is_group=0 AND (code LIKE '181%' OR code LIKE '183%') ORDER BY code")
      .sort((a, b) => ((order.indexOf(a.code) + 1) || 999) - ((order.indexOf(b.code) + 1) || 999));
    return { to, rows: codes.map(a => { const r = one(`SELECT COALESCE(SUM(l.debit-l.credit),0) b, COALESCE(SUM(l.fc_debit-l.fc_credit),0) f, MAX(l.currency) cur FROM journal_lines l JOIN journals j ON j.id=l.journal_id WHERE ${LIVE} AND l.account_code=? AND j.date<=?`, a.code, to);
      return Object.assign(a, { balance: r2(r.b), usd: /دولار/.test(a.name) ? r2(r.f) : null }); }).filter(a => a.active || Math.abs(a.balance) > 0.004) };
  },
  dashboard() {
    const y = today().slice(0, 4) + '-01-01', m = today().slice(0, 7) + '-01', t = today();
    const inc = REPORTS.income({ from: y, to: t }), incM = REPORTS.income({ from: m, to: t });
    const cash = REPORTS.cash({ to: t });
    const rec = one(`SELECT COALESCE(SUM(l.debit-l.credit),0) x FROM journal_lines l JOIN journals j ON j.id=l.journal_id WHERE ${LIVE} AND l.account_code LIKE ?`, getSet('acc_customers') + '%').x;
    const pay = one(`SELECT COALESCE(SUM(l.credit-l.debit),0) x FROM journal_lines l JOIN journals j ON j.id=l.journal_id WHERE ${LIVE} AND l.account_code LIKE ?`, getSet('acc_suppliers') + '%').x;
    const inv = REPORTS.inventory({});
    const monthly = all(`SELECT substr(j.date,1,7) ym, SUM(CASE WHEN a.type='revenue' THEN l.credit-l.debit ELSE 0 END) rev, SUM(CASE WHEN a.type='expense' THEN l.debit-l.credit ELSE 0 END) exp
      FROM journal_lines l JOIN journals j ON j.id=l.journal_id JOIN accounts a ON a.code=l.account_code WHERE ${LIVE} AND j.date >= date(?, '-11 months', 'start of month') GROUP BY ym ORDER BY ym`, t);
    return { year: { revenue: inc.revenue, expense: inc.expense, net: inc.net }, month: { revenue: incM.revenue, expense: incM.expense, net: incM.net },
      cash: cash.rows, cashTotal: r2(cash.rows.reduce((s, r) => s + r.balance, 0)), receivables: r2(rec), payables: r2(pay), inventory: inv.total,
      lowStock: inv.rows.filter(r => r.low).map(r => ({ name: r.name, qty: r.qty, min: r.min_qty })), monthly: monthly.map(x => ({ ym: x.ym, rev: r2(x.rev), exp: r2(x.exp) })),
      recent: all(`SELECT no, date, kind, memo FROM journals WHERE status='posted' ORDER BY id DESC LIMIT 8`),
      quotesOpen: one("SELECT COUNT(*) n FROM quotations WHERE status IN ('draft','sent','accepted')").n };
  },
  audit(q) { return { rows: all('SELECT * FROM audit ORDER BY id DESC LIMIT ?', Math.min(Number(q.limit) || 300, 2000)) }; }
};
const REPORT_PERM = { trial: 'reports', ledger: 'reports', income: 'reports', balance: 'reports', parties: 'reports.sales', statement: 'reports.sales', inventory: 'reports.store', itemcard: 'reports.store', projects: 'reports.sales', sales: 'reports.sales', cash: 'reports', dashboard: 'reports.sales', audit: 'admin' };

/* ---------------- HTTP ---------------- */
function send(res, code, obj, headers) {
  const body = typeof obj === 'string' || Buffer.isBuffer(obj) ? obj : JSON.stringify(obj);
  res.writeHead(code, Object.assign({ 'Content-Type': typeof obj === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' }, headers || {}));
  res.end(body);
}
function readJson(req) {
  return new Promise((resolve, reject) => {
    const ch = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > 5e6) { reject(new Bad('الطلب كبير جداً', 413)); req.destroy(); } else ch.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(ch).toString('utf8') || '{}')); } catch (_) { reject(new Bad('بيانات غير صالحة')); } });
    req.on('error', reject);
  });
}
const clientIp = req => String(req.headers['cf-connecting-ip'] || req.socket.remoteAddress || '');
function authUser(req) {
  const h = req.headers.authorization || ''; const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!t) return null;
  const s = one('SELECT * FROM sessions WHERE token=?', t); if (!s) return null;
  if (Date.now() - Date.parse(s.last_seen) > SESSION_IDLE_H * 3600e3) { run('DELETE FROM sessions WHERE token=?', t); return null; }
  const u = one('SELECT id,username,name,role,active FROM users WHERE id=?', s.user_id);
  if (!u || !u.active) return null;
  if (Date.now() - Date.parse(s.last_seen) > 60e3) run('UPDATE sessions SET last_seen=? WHERE token=?', nowIso(), t);
  u.token = t; return u;
}
const routes = [];
function route(method, pattern, perm, handler) {
  const keys = []; const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, perm, handler });
}
function need(u, perm) { if (perm && perm !== 'auth' && !(perm === 'admin' ? u.role === 'admin' : can(u, perm))) throw new Bad('ليست لديك صلاحية لهذه العملية', 403); }

/* شعار الشركة (صورة عامة للطباعة والشاشة الرئيسية) */
route('GET', '/api/logo', null, (req, u, url, p, res) => {
  const d = getSet('company_logo'); const m = /^data:(image\/[\w+.-]+);base64,(.+)$/.exec(d || '');
  if (!m) throw new Bad('لا يوجد شعار', 404);
  return { __raw: Buffer.from(m[2], 'base64'), type: m[1] };
});
/* الإعداد الأول */
route('GET', '/api/status', null, () => ({ ok: true, setup: !one('SELECT 1 x FROM users LIMIT 1'), company: getSet('company_ar'), app: 'altaka-accounting', version: 1 }));
route('POST', '/api/setup', null, async (req) => {
  if (one('SELECT 1 x FROM users LIMIT 1')) throw new Bad('تم الإعداد مسبقاً', 403);
  const ip = clientIp(req);
  if (req.headers['cf-connecting-ip'] || !/^(::1|127\.|::ffff:127\.)/.test(ip)) throw new Bad('الإعداد الأول من الحاسبة الأم فقط (http://localhost:' + config.port + ')', 403);
  const b = await readJson(req);
  if (!b.username || String(b.password || '').length < 8) throw new Bad('اسم المستخدم وكلمة مرور من 8 أحرف على الأقل');
  run('INSERT INTO users(username,name,role,pass_hash,created_at) VALUES(?,?,?,?,?)', String(b.username).trim(), b.name || 'مدير النظام', 'admin', hashPass(b.password), nowIso());
  if (b.usd_rate) setSet('usd_rate', Number(b.usd_rate));
  audit({ username: b.username }, 'setup', 'system', '', null, ip);
  return { ok: true };
});
route('POST', '/api/login', null, async (req) => {
  const b = await readJson(req); const un = String(b.username || '').trim().toLowerCase(), ip = clientIp(req);
  if (tooMany('u:' + un) || tooMany('ip:' + ip)) throw new Bad('محاولات خاطئة كثيرة — حاول بعد 15 دقيقة', 429);
  const u = one('SELECT * FROM users WHERE username=? AND active=1', un);
  if (!u || !checkPass(b.password || '', u.pass_hash)) { fail('u:' + un); fail('ip:' + ip); throw new Bad('اسم المستخدم أو كلمة المرور غير صحيحة', 401); }
  fails.delete('u:' + un);
  const token = crypto.randomBytes(32).toString('hex');
  run('INSERT INTO sessions(token,user_id,created_at,last_seen) VALUES(?,?,?,?)', token, u.id, nowIso(), nowIso());
  audit(u, 'login', 'user', u.id, null, ip);
  return { token, user: { id: u.id, username: u.username, name: u.name, role: u.role } };
});
route('POST', '/api/logout', 'auth', (req, u) => { run('DELETE FROM sessions WHERE token=?', u.token); return { ok: true }; });
route('POST', '/api/password', 'auth', async (req, u) => {
  const b = await readJson(req); const full = one('SELECT * FROM users WHERE id=?', u.id);
  if (!checkPass(b.old || '', full.pass_hash)) throw new Bad('كلمة المرور الحالية غير صحيحة');
  if (String(b.password || '').length < 8) throw new Bad('كلمة المرور الجديدة 8 أحرف على الأقل');
  run('UPDATE users SET pass_hash=? WHERE id=?', hashPass(b.password), u.id); run('DELETE FROM sessions WHERE user_id=? AND token<>?', u.id, u.token);
  audit(u, 'password', 'user', u.id); return { ok: true };
});

/* البيانات الأساسية */
route('GET', '/api/meta', 'auth', (req, u) => {
  const s = Object.fromEntries(all("SELECT key,value FROM settings WHERE key NOT IN ('company_logo','roles_json')").map(r => [r.key, r.value]));
  const pref = one('SELECT job,cash_account,warehouse_id,price_tier,rep_id FROM users WHERE id=?', u.id) || {};
  return {
    user: Object.assign({ id: u.id, username: u.username, name: u.name, role: u.role, roleName: (ROLES[u.role] || {}).t, perms: (ROLES[u.role] || {}).p }, pref),
    roles: Object.fromEntries(Object.entries(ROLES).map(([k, v]) => [k, v.t])), settings: s,
    accounts: all('SELECT code,name,parent,type,is_group,active FROM accounts ORDER BY code'),
    parties: all('SELECT id,kind,name,phone,phone2,address,region,category,currency,account_code,credit_limit,discount_pct,price_tier,rep_id,barcode,protect,job,salary,hire_date,is_rep,notes,active FROM parties ORDER BY name'),
    items: all('SELECT * FROM items ORDER BY name'), warehouses: all('SELECT * FROM warehouses ORDER BY id'),
    projects: all('SELECT p.*, c.name customer FROM projects p LEFT JOIN parties c ON c.id=p.customer_id ORDER BY p.id DESC'), today: today(),
    partners: all('SELECT * FROM partners ORDER BY id'), payTypes: PAY_T, alerts: alerts()
  };
});
/* تنبيهات الجرس: مواد تحت الحد، أقساط مستحقة، منتجات منتهية الصلاحية */
function alerts() {
  const low = REPORTS.inventory({}).rows.filter(r => r.low).length;
  const inst = (one("SELECT COUNT(*) n FROM installments WHERE status='open' AND amount-paid>0.004 AND due_date<=?", today()) || {}).n || 0;
  const exp = (one("SELECT COUNT(*) n FROM items WHERE active=1 AND expiry IS NOT NULL AND expiry<>'' AND expiry<=date(?, '+30 days')", today()) || {}).n || 0;
  return { low, inst, exp, total: low + inst + exp };
}
function upsert(table, cols, b, extraCheck) {
  /* عند التعديل: الحقول غير المرسلة تبقى كما هي (لا تُصفَّر) */
  const ex = b.id ? one(`SELECT * FROM ${table} WHERE id=?`, Number(b.id)) : null;
  if (b.id && !ex) throw new Bad('السجل غير موجود', 404);
  const vals = cols.map(c => b[c] === undefined ? (ex ? ex[c] : null) : b[c] === '' ? null : b[c]);
  if (b.id) { run(`UPDATE ${table} SET ${cols.map(c => c + '=?').join(',')} WHERE id=?`, ...vals, Number(b.id)); return Number(b.id); }
  return Number(run(`INSERT INTO ${table}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`, ...vals).lastInsertRowid);
}
route('POST', '/api/accounts', 'gl', async (req, u) => {
  const b = await readJson(req); const code = String(b.code || '').trim();
  if (!/^\d{1,8}$/.test(code)) throw new Bad('رمز الحساب أرقام فقط');
  if (!b.name) throw new Bad('اسم الحساب مطلوب');
  if (!['asset', 'liability', 'equity', 'expense', 'revenue'].includes(b.type)) throw new Bad('نوع الحساب مطلوب');
  const parent = b.parent ? one('SELECT * FROM accounts WHERE code=?', String(b.parent)) : null;
  if (b.parent && !parent) throw new Bad('الحساب الأب غير موجود');
  if (parent && !parent.is_group) {
    if (one('SELECT 1 x FROM journal_lines WHERE account_code=? LIMIT 1', parent.code)) throw new Bad('الحساب الأب عليه حركات ولا يمكن أن يصبح تجميعياً');
    run('UPDATE accounts SET is_group=1 WHERE code=?', parent.code);
  }
  const ex = one('SELECT * FROM accounts WHERE code=?', code);
  if (ex) {
    if (Number(b.is_group) && !ex.is_group && one('SELECT 1 x FROM journal_lines WHERE account_code=? LIMIT 1', code)) throw new Bad('الحساب عليه حركات ولا يمكن جعله تجميعياً');
    run('UPDATE accounts SET name=?, type=?, is_group=?, active=?, notes=? WHERE code=?', b.name, b.type, Number(b.is_group) ? 1 : 0, b.active === false || b.active === 0 ? 0 : 1, b.notes || null, code);
  } else run('INSERT INTO accounts(code,name,parent,type,is_group,notes) VALUES(?,?,?,?,?,?)', code, b.name, parent ? parent.code : null, b.type, Number(b.is_group) ? 1 : 0, b.notes || null);
  audit(u, ex ? 'update' : 'create', 'account', code, b); return { ok: true };
});
const PARTY_COLS = ['kind', 'name', 'phone', 'phone2', 'address', 'region', 'category', 'currency', 'account_code', 'credit_limit', 'discount_pct', 'price_tier', 'rep_id', 'barcode', 'protect', 'job', 'salary', 'hire_date', 'is_rep', 'notes', 'active'];
const partyPerm = k => k === 'supplier' ? 'purchases' : k === 'customer' || k === 'both' ? 'sales' : 'gl';
route('POST', '/api/parties', 'auth', async (req, u) => {
  const b = await readJson(req);
  if (!['customer', 'supplier', 'both', 'employee', 'other'].includes(b.kind)) throw new Bad('نوع الحساب مطلوب');
  need(u, partyPerm(b.kind));
  b.name = String(b.name || '').trim(); if (!b.name) throw new Bad('الاسم مطلوب');
  if (b.account_code) account(b.account_code);
  const ex = b.id ? one('SELECT * FROM parties WHERE id=?', Number(b.id)) : null;
  if (b.id && !ex) throw new Bad('الحساب غير موجود', 404);
  if (ex) { need(u, partyPerm(ex.kind)); if (ex.protect === 'strong' && u.role !== 'admin') throw new Bad('هذا الحساب محمي — التعديل لمدير النظام فقط', 403); }
  if (one('SELECT 1 x FROM parties WHERE name=? AND kind=? AND id<>?', b.name, b.kind, Number(b.id) || 0)) throw new Bad('يوجد حساب بالاسم نفسه');
  if (b.barcode && one('SELECT 1 x FROM parties WHERE barcode=? AND id<>?', b.barcode, Number(b.id) || 0)) throw new Bad('الباركود مستخدم لحساب آخر');
  const has = k => b[k] !== undefined || !ex;
  if (has('currency')) b.currency = b.currency === 'USD' ? 'USD' : 'IQD'; if (has('active')) b.active = b.active === false || b.active === 0 ? 0 : 1;
  if (has('price_tier')) b.price_tier = ['r', 'w', 'a'].includes(b.price_tier) ? b.price_tier : null; if (has('protect')) b.protect = b.protect === 'strong' ? 'strong' : null;
  if (has('is_rep')) b.is_rep = b.is_rep ? 1 : 0;
  ['credit_limit', 'discount_pct', 'salary', 'rep_id'].forEach(k => { if (has(k)) { b[k] = b[k] === '' || b[k] == null ? null : Number(b[k]); if (b[k] != null && !(b[k] >= 0)) throw new Bad('قيمة غير صحيحة'); } });
  const id = tx(() => {
    const pid = upsert('parties', PARTY_COLS.concat(b.id ? [] : ['created_at']), Object.assign(b, b.id ? {} : { created_at: nowIso() }));
    /* الرصيد الافتتاحي (مرة واحدة): مدين للزبون/الموظف، دائن للمورد — مقابل حساب الأرصدة الافتتاحية */
    const oi = r2(b.open_iqd), ou = r2(b.open_usd);
    if ((oi || ou) && !one("SELECT 1 x FROM journals WHERE kind='opening' AND ref_type='party' AND ref_id=? AND status='posted'", pid)) {
      const p = one('SELECT * FROM parties WHERE id=?', pid), pa = partyAccount(p), sign = p.kind === 'supplier' ? -1 : 1, date = /^\d{4}-\d{2}-\d{2}$/.test(b.open_date || '') ? b.open_date : today();
      for (const [amt, cur] of [[oi, 'IQD'], [ou, 'USD']]) {
        if (!amt) continue; const v = sign * amt, memo = 'رصيد افتتاحي – ' + p.name;
        postJournal({ date, currency: cur, rate: cur === 'USD' ? b.open_rate : 1, kind: 'opening', ref_type: 'party', ref_id: pid, memo,
          lines: v > 0 ? [{ account: pa, debit: v, party_id: pid, memo }, { account: getSet('acc_opening'), credit: v, memo }] : [{ account: getSet('acc_opening'), debit: -v, memo }, { account: pa, credit: -v, party_id: pid, memo }] }, u);
      }
    }
    return pid;
  });
  audit(u, b.id ? 'update' : 'create', 'party', id, b); return { ok: true, id };
});
route('POST', '/api/parties/:id/delete', 'auth', async (req, u, url, pr) => {
  const p = one('SELECT * FROM parties WHERE id=?', Number(pr.id)); if (!p) throw new Bad('غير موجود', 404); need(u, partyPerm(p.kind));
  if (p.protect === 'strong' && u.role !== 'admin') throw new Bad('هذا الحساب محمي — الحذف لمدير النظام فقط', 403);
  if (Number(getSet('def_customer')) === p.id) throw new Bad('هذا هو العميل النقدي الافتراضي ولا يُحذف');
  const used = one('SELECT 1 x FROM journal_lines WHERE party_id=? LIMIT 1', p.id) || one('SELECT 1 x FROM invoices WHERE party_id=? OR rep_id=? LIMIT 1', p.id, p.id) || one('SELECT 1 x FROM quotations WHERE party_id=? LIMIT 1', p.id) || one('SELECT 1 x FROM projects WHERE customer_id=? LIMIT 1', p.id) || one('SELECT 1 x FROM emp_adds WHERE emp_id=? LIMIT 1', p.id) || one('SELECT 1 x FROM attendance WHERE emp_id=? LIMIT 1', p.id);
  if (used) { run('UPDATE parties SET active=0 WHERE id=?', p.id); audit(u, 'disable', 'party', p.id, { name: p.name }); return { ok: true, disabled: true }; }
  run('UPDATE parties SET rep_id=NULL WHERE rep_id=?', p.id); run('UPDATE users SET rep_id=NULL WHERE rep_id=?', p.id);
  run('DELETE FROM parties WHERE id=?', p.id); audit(u, 'delete', 'party', p.id, { name: p.name }); return { ok: true };
});
route('GET', '/api/parties/:id', 'auth', (req, u, url, pr) => {
  const p = one('SELECT * FROM parties WHERE id=?', Number(pr.id)); if (!p) throw new Bad('غير موجود', 404);
  p.opening = all("SELECT j.id, j.date, l.debit, l.credit, l.currency, l.fc_debit, l.fc_credit FROM journals j JOIN journal_lines l ON l.journal_id=j.id AND l.party_id=j.ref_id WHERE j.kind='opening' AND j.ref_type='party' AND j.ref_id=? AND j.status='posted'", p.id);
  const b = one("SELECT COALESCE(SUM(l.debit-l.credit),0) b, COALESCE(SUM(CASE WHEN l.currency='USD' THEN l.fc_debit-l.fc_credit END),0) u FROM journal_lines l JOIN journals j ON j.id=l.journal_id WHERE j.status='posted' AND l.party_id=?", p.id);
  p.balance = r2(b.b); p.balance_usd = r2(b.u); return p;
});
const ITEM_COLS = ['code', 'barcode', 'name', 'unit', 'category', 'grp', 'shelf', 'expiry', 'stock', 'inv_account', 'revenue_account', 'sale_price', 'price_wholesale', 'price_agent', 'sale_currency', 'min_qty', 'notes', 'active', 'pack_unit', 'pack_qty'];
route('POST', '/api/items', 'store', async (req, u) => {
  const b = await readJson(req); b.name = String(b.name || '').trim(); if (!b.name) throw new Bad('اسم المادة مطلوب');
  if (b.inv_account) account(b.inv_account); if (b.revenue_account) account(b.revenue_account);
  if (b.code && one('SELECT 1 x FROM items WHERE code=? AND id<>?', b.code, Number(b.id) || 0)) throw new Bad('رمز المادة مستخدم');
  if (b.barcode && one('SELECT 1 x FROM items WHERE (barcode=? OR code=?) AND id<>?', b.barcode, b.barcode, Number(b.id) || 0)) throw new Bad('الباركود مستخدم لمادة أخرى');
  if (b.expiry && !/^\d{4}-\d{2}-\d{2}$/.test(b.expiry)) throw new Bad('تاريخ انتهاء الصلاحية غير صحيح');
  const ex = b.id ? one('SELECT * FROM items WHERE id=?', Number(b.id)) : null; if (b.id && !ex) throw new Bad('المادة غير موجودة', 404);
  const has = k => b[k] !== undefined || !ex;
  if (has('stock')) b.stock = b.stock === false || b.stock === 0 || b.stock === '0' ? 0 : 1; if (has('active')) b.active = b.active === false || b.active === 0 ? 0 : 1;
  if (ex && b.stock === 0 && one('SELECT 1 x FROM stock_moves WHERE item_id=? AND void=0 LIMIT 1', ex.id)) throw new Bad('للمادة حركات مخزنية ولا يمكن جعلها خدمية');
  if (has('unit')) b.unit = String(b.unit || '').trim() || 'قطعة'; if (has('sale_currency')) b.sale_currency = b.sale_currency === 'USD' ? 'USD' : 'IQD';
  if (has('pack_unit')) { b.pack_unit = String(b.pack_unit || '').trim() || null; b.pack_qty = b.pack_unit ? Number(b.pack_qty) : null;
    if (b.pack_unit && !(b.pack_qty > 1)) throw new Bad('حدّد عدد ال' + (b.unit || (ex && ex.unit) || 'قطعة') + ' في ال' + b.pack_unit + ' (أكبر من 1)'); }
  ['sale_price', 'price_wholesale', 'price_agent', 'min_qty'].forEach(k => { if (has(k)) { b[k] = b[k] === '' || b[k] == null ? null : Number(b[k]); if (b[k] != null && !(b[k] >= 0)) throw new Bad('الأسعار والكميات لا تكون سالبة'); } });
  const id = upsert('items', ITEM_COLS, b);
  audit(u, b.id ? 'update' : 'create', 'item', id, b); return { ok: true, id };
});
/* إضافة مادة جديدة من نافذة الفاتورة مباشرة (لمن يملك صلاحية المبيعات أو المشتريات) */
route('POST', '/api/items/quick', 'auth', async (req, u) => {
  const b = await readJson(req); need(u, invPerm(b.inv_type));
  const name = String(b.name || '').trim(); if (!name) throw new Bad('اكتب اسم المادة');
  const ex = one('SELECT id FROM items WHERE name=? AND active=1', name); if (ex) return { ok: true, id: ex.id, existed: true };
  const num = k => b[k] === '' || b[k] == null ? null : Number(b[k]);
  ['sale_price', 'price_wholesale', 'price_agent'].forEach(k => { if (num(k) != null && !(num(k) >= 0)) throw new Bad('الأسعار لا تكون سالبة'); });
  if (b.barcode && one('SELECT 1 x FROM items WHERE barcode=? OR code=?', b.barcode, b.barcode)) throw new Bad('الباركود مستخدم لمادة أخرى');
  const id = upsert('items', ITEM_COLS, { name, unit: String(b.unit || '').trim() || 'قطعة', stock: b.stock === false || b.stock === 0 ? 0 : 1, active: 1, category: String(b.category || '').trim() || null,
    barcode: String(b.barcode || '').trim() || null, sale_price: num('sale_price'), price_wholesale: num('price_wholesale'), price_agent: num('price_agent'), sale_currency: 'IQD' });
  audit(u, 'create', 'item', id, { name, from: 'invoice' }); return { ok: true, id };
});
/* إدارة أسعار المواد: تعديل جماعي للأسعار الثلاثة */
route('POST', '/api/items/prices', 'store', async (req, u) => {
  const b = await readJson(req); const rows = Array.isArray(b.rows) ? b.rows : [];
  const n = tx(() => { let c = 0; for (const r of rows) { const it = one('SELECT id FROM items WHERE id=?', Number(r.id)); if (!it) continue;
    const v = k => r[k] === '' || r[k] == null ? null : Number(r[k]); ['sale_price', 'price_wholesale', 'price_agent'].forEach(k => { if (v(k) != null && !(v(k) >= 0)) throw new Bad('سعر غير صحيح'); });
    run('UPDATE items SET sale_price=?, price_wholesale=?, price_agent=? WHERE id=?', v('sale_price'), v('price_wholesale'), v('price_agent'), it.id); c++; } return c; });
  audit(u, 'prices', 'item', '', { n }); return { ok: true, n };
});
/* آخر سعر بيع للمادة لهذا الزبون، وآخر سعر شراء */
route('GET', '/api/last-price', 'auth', (req, u, url) => {
  const item = Number(url.searchParams.get('item_id')), pid = Number(url.searchParams.get('party_id')) || 0;
  const ls = pid ? one("SELECT l.unit_price p, i.currency c, i.date d FROM invoice_lines l JOIN invoices i ON i.id=l.invoice_id WHERE i.type='sale' AND i.status='posted' AND l.item_id=? AND i.party_id=? ORDER BY i.date DESC, i.id DESC LIMIT 1", item, pid) : null;
  const lp = one("SELECT l.unit_price p, i.currency c, i.rate r, i.date d FROM invoice_lines l JOIN invoices i ON i.id=l.invoice_id WHERE i.type='purchase' AND i.status='posted' AND l.item_id=? ORDER BY i.date DESC, i.id DESC LIMIT 1", item);
  return { lastSale: ls || null, lastPurchase: lp || null, avg: r2(avgCost(item)) };
});
route('POST', '/api/warehouses', 'store', async (req, u) => { const b = await readJson(req); if (!b.name) throw new Bad('اسم المخزن مطلوب'); b.active = b.active === false ? 0 : 1; const id = upsert('warehouses', ['name', 'notes', 'active'], b); audit(u, 'save', 'warehouse', id, b); return { ok: true, id }; });
route('POST', '/api/projects', 'projects', async (req, u) => {
  const b = await readJson(req); if (!b.name) throw new Bad('اسم المشروع مطلوب');
  if (!b.code) b.code = nextNo('PRJ', today());
  if (one('SELECT 1 x FROM projects WHERE code=? AND id<>?', b.code, Number(b.id) || 0)) throw new Bad('رمز المشروع مستخدم');
  b.active = b.active === false ? 0 : 1; b.currency = b.currency === 'USD' ? 'USD' : 'IQD';
  const id = upsert('projects', ['code', 'name', 'customer_id', 'capacity', 'location', 'contract_value', 'currency', 'status', 'start_date', 'end_date', 'erp_ref', 'notes', 'active'], b);
  audit(u, b.id ? 'update' : 'create', 'project', id, b); return { ok: true, id };
});
route('GET', '/api/users', 'admin', () => all('SELECT u.id,u.username,u.name,u.role,u.active,u.created_at,u.job,u.cash_account,u.warehouse_id,u.price_tier,u.rep_id,a.name cash_name,w.name warehouse,r.name rep FROM users u LEFT JOIN accounts a ON a.code=u.cash_account LEFT JOIN warehouses w ON w.id=u.warehouse_id LEFT JOIN parties r ON r.id=u.rep_id ORDER BY u.id'));
route('POST', '/api/users', 'admin', async (req, u) => {
  const b = await readJson(req); if (!ROLES[b.role]) throw new Bad('الدور مطلوب');
  if (b.id) {
    if (Number(b.id) === u.id && (b.role !== 'admin' || b.active === false)) throw new Bad('لا يمكنك إزالة صلاحية المدير عن حسابك');
    const old = one('SELECT username FROM users WHERE id=?', Number(b.id)); if (!old) throw new Bad('المستخدم غير موجود', 404);
    if (b.username !== undefined) {
      const un = String(b.username || '').trim();
      if (!un) throw new Bad('اسم المستخدم مطلوب');
      if (/\s/.test(un)) throw new Bad('اسم المستخدم بدون مسافات');
      if (un !== old.username) {
        if (one('SELECT 1 x FROM users WHERE username=? AND id<>?', un, Number(b.id))) throw new Bad('اسم المستخدم موجود');
        run('UPDATE users SET username=? WHERE id=?', un, Number(b.id));
        audit(u, 'rename', 'user', b.id, { from: old.username, to: un });
      }
    }
    run('UPDATE users SET name=?, role=?, active=? WHERE id=?', b.name || '', b.role, b.active === false ? 0 : 1, Number(b.id));
    userPrefs(Number(b.id), b);
    if (b.password) { if (String(b.password).length < 8) throw new Bad('كلمة المرور 8 أحرف على الأقل'); run('UPDATE users SET pass_hash=? WHERE id=?', hashPass(b.password), Number(b.id)); run('DELETE FROM sessions WHERE user_id=?', Number(b.id)); }
    if (b.active === false) run('DELETE FROM sessions WHERE user_id=?', Number(b.id));
  } else {
    if (!b.username || String(b.password || '').length < 8) throw new Bad('اسم المستخدم وكلمة مرور من 8 أحرف على الأقل');
    if (one('SELECT 1 x FROM users WHERE username=?', b.username)) throw new Bad('اسم المستخدم موجود');
    if (/\s/.test(String(b.username).trim())) throw new Bad('اسم المستخدم بدون مسافات');
    userPrefs(Number(run('INSERT INTO users(username,name,role,pass_hash,created_at) VALUES(?,?,?,?,?)', String(b.username).trim(), b.name || '', b.role, hashPass(b.password), nowIso()).lastInsertRowid), b);
  }
  audit(u, 'save', 'user', b.id || b.username, { role: b.role, active: b.active }); return { ok: true };
});
/* إعدادات المستخدم الافتراضية: الوظيفة، الصندوق، المخزن، نوع السعر، المندوب */
function userPrefs(id, b) {
  const v = k => b[k] === '' || b[k] == null ? null : b[k];
  if (v('cash_account')) { const a = account(b.cash_account); if (!/^18/.test(a.code)) throw new Bad('الصندوق يجب أن يكون من حسابات النقدية'); }
  if (v('warehouse_id') && !one('SELECT 1 x FROM warehouses WHERE id=?', Number(b.warehouse_id))) throw new Bad('المخزن غير موجود');
  run('UPDATE users SET job=?, cash_account=?, warehouse_id=?, price_tier=?, rep_id=? WHERE id=?', v('job'), v('cash_account'), v('warehouse_id') ? Number(b.warehouse_id) : null,
    ['r', 'w', 'a'].includes(b.price_tier) ? b.price_tier : null, v('rep_id') ? Number(b.rep_id) : null, id);
}
route('POST', '/api/users/:id/delete', 'admin', async (req, u, url, pr) => {
  const id = Number(pr.id); if (id === u.id) throw new Bad('لا يمكنك حذف حسابك');
  const x = one('SELECT * FROM users WHERE id=?', id); if (!x) throw new Bad('غير موجود', 404);
  if (x.role === 'admin' && (one("SELECT COUNT(*) n FROM users WHERE role='admin' AND active=1") || {}).n <= 1) throw new Bad('لا يمكن حذف آخر مدير للنظام');
  /* المستخدم الذي له مستندات يُعطَّل فقط حفاظاً على السجل */
  run('DELETE FROM sessions WHERE user_id=?', id);
  if (one('SELECT 1 x FROM journals WHERE created_by=? LIMIT 1', x.username)) { run('UPDATE users SET active=0 WHERE id=?', id); audit(u, 'disable', 'user', id); return { ok: true, disabled: true }; }
  run('DELETE FROM users WHERE id=?', id); audit(u, 'delete', 'user', id, { username: x.username }); return { ok: true };
});
/* الأدوار ومهامها: عرض وتعديل وإضافة وحذف (للمدير فقط) */
const saveRoles = () => run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'roles_json', JSON.stringify(ROLES));
route('GET', '/api/roles', 'admin', () => ({
  perms: PERMS.map(([k, t]) => ({ k, t })),
  roles: Object.entries(ROLES).map(([k, v]) => ({ k, t: v.t, d: v.d, p: v.p, locked: k === 'admin', users: (one('SELECT COUNT(*) n FROM users WHERE role=?', k) || {}).n || 0 }))
}));
route('POST', '/api/roles', 'admin', async (req, u) => {
  const b = await readJson(req);
  const t = String(b.t || '').trim(); if (!t) throw new Bad('اسم الدور مطلوب');
  let k = String(b.k || '').trim();
  if (!k) { k = 'role' + Date.now().toString(36); }
  if (!/^[a-z][a-z0-9_]{1,30}$/i.test(k)) throw new Bad('رمز الدور غير صالح');
  if (Object.entries(ROLES).some(([kk, v]) => kk !== k && v.t === t)) throw new Bad('يوجد دور بنفس الاسم');
  if (k === 'admin') { ROLES.admin.d = String(b.d || ROLES.admin.d); saveRoles(); audit(u, 'update', 'role', k, { d: b.d }); return { ok: true, k }; }
  const p = Array.isArray(b.p) ? [...new Set(b.p.filter(x => PERM_KEYS.includes(x)))] : [];
  const isNew = !ROLES[k];
  ROLES[k] = { t, d: String(b.d || '').trim(), p };
  saveRoles(); audit(u, isNew ? 'create' : 'update', 'role', k, { t, p }); return { ok: true, k };
});
route('POST', '/api/roles/:k/delete', 'admin', async (req, u, url, pr) => {
  const k = decodeURIComponent(pr.k);
  if (!ROLES[k]) throw new Bad('الدور غير موجود', 404);
  if (k === 'admin') throw new Bad('لا يمكن حذف دور مدير النظام');
  const n = (one('SELECT COUNT(*) n FROM users WHERE role=?', k) || {}).n || 0;
  if (n) throw new Bad(`لا يمكن حذف الدور لأنه مسند إلى ${n} مستخدم — غيّر دورهم أولاً`);
  delete ROLES[k]; saveRoles(); audit(u, 'delete', 'role', k, {}); return { ok: true };
});
route('POST', '/api/roles/reset', 'admin', async (req, u) => {
  const used = all('SELECT DISTINCT role FROM users').map(r => r.role).filter(r => !DEFAULT_ROLES[r]);
  if (used.length) throw new Bad('توجد أدوار مضافة مسندة لمستخدمين، غيّر دورهم أولاً');
  run('DELETE FROM settings WHERE key=?', 'roles_json'); loadRoles(); audit(u, 'reset', 'role', '*', {}); return { ok: true };
});
const SETTABLE = ['company_ar', 'company_en', 'company_address', 'company_phone', 'company_activity', 'company_web', 'company_email', 'company_logo', 'usd_rate', 'lock_date', 'fiscal_start', 'invoice_terms', 'quote_terms',
  'def_sale_cur', 'def_pur_cur', 'def_wh_sale', 'def_wh_pur', 'def_tier', 'def_pay_sale', 'def_pay_pur', 'def_customer', 'def_supplier', 'round_to', 'round_type', 'wa_cc', 'wa_msg', 'mtypes_in', 'mtypes_out', 'print_sig', 'print_size',
  'opt_new_after_save', 'opt_new_voucher', 'opt_ask_save', 'opt_hide_cost', 'opt_round', 'opt_neg_sale', 'opt_warn_below_cost', 'opt_show_second_cur', 'opt_last_price', 'opt_warn_last_price', 'opt_warn_change_cust', 'opt_print_after_save']
  .concat(['acc_customers', 'acc_suppliers', 'acc_advances', 'acc_cash_iqd', 'acc_cash_usd', 'acc_bank_iqd', 'acc_bank_usd', 'acc_sales', 'acc_services', 'acc_cogs', 'acc_inventory', 'acc_discount_allowed', 'acc_discount_earned', 'acc_tax', 'acc_stock_loss', 'acc_stock_gain', 'acc_opening', 'acc_purchases_service', 'acc_sales_returns', 'acc_salaries', 'acc_purchase_exp', 'acc_round_gain']);
route('POST', '/api/settings', 'admin', async (req, u) => {
  const b = await readJson(req);
  if (b.usd_rate !== undefined && !(Number(b.usd_rate) > 0)) throw new Bad('سعر صرف الدولار غير صحيح');
  if (b.company_logo && (!/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(b.company_logo) || b.company_logo.length > 700000)) throw new Bad('الشعار: صورة PNG أو JPG بحجم أقل من 500 كيلوبايت');
  tx(() => { for (const k of SETTABLE) if (b[k] !== undefined) { if (k.startsWith('acc_') && b[k]) account(b[k]); if ((k === 'lock_date' || k === 'fiscal_start') && b[k] && !/^\d{4}-\d{2}-\d{2}$/.test(b[k])) throw new Bad('التاريخ غير صحيح');
    if ((k === 'def_customer' || k === 'def_supplier') && b[k] && !one('SELECT 1 x FROM parties WHERE id=?', Number(b[k]))) throw new Bad('الحساب الافتراضي غير موجود');
    setSet(k, typeof b[k] === 'boolean' ? (b[k] ? '1' : '0') : b[k]); }
    if (b.company_logo !== undefined) setSet('company_logo_v', b.company_logo ? String(Date.now()) : ''); });
  if (b.usd_rate) run('INSERT INTO rates(date,currency,rate) VALUES(?,?,?) ON CONFLICT(date,currency) DO UPDATE SET rate=excluded.rate', today(), 'USD', Number(b.usd_rate));
  audit(u, 'update', 'settings', '', Object.assign({}, b, b.company_logo ? { company_logo: '(صورة)' } : {})); return { ok: true };
});

/* المستندات */
const listQ = (table, q, extra, ps) => {
  const from = q.from || '1900-01-01', to = q.to || '9999-12-31';
  return all(`SELECT d.*, p.name party, pr.name project FROM ${table} d LEFT JOIN parties p ON p.id=d.party_id LEFT JOIN projects pr ON pr.id=d.project_id WHERE d.date BETWEEN ? AND ? ${extra || ''} ORDER BY d.date DESC, d.id DESC LIMIT 1000`, from, to, ...(ps || []));
};
/* البحث العام: الفواتير + الزبائن + الموردون (حسب صلاحيات المستخدم) */
route('GET', '/api/search', 'auth', (req, u, url) => {
  const q = String(url.searchParams.get('q') || '').trim().slice(0, 60); if (q.length < 2) return { q, invoices: [], parties: [], quotes: [] };
  const like = '%' + q.replace(/[%_]/g, '') + '%', types = [];
  if (can(u, 'sales')) types.push('sale', 'sale_return'); if (can(u, 'purchases')) types.push('purchase', 'purchase_return');
  const invoices = types.length ? all(`SELECT DISTINCT d.id, d.type, d.no, d.date, d.total, d.currency, d.status, pa.name party FROM invoices d LEFT JOIN parties pa ON pa.id=d.party_id
    LEFT JOIN invoice_lines l ON l.invoice_id=d.id WHERE d.type IN (${types.map(() => '?').join(',')}) AND (d.no LIKE ? OR pa.name LIKE ? OR pa.phone LIKE ? OR d.notes LIKE ? OR d.supplier_ref LIKE ? OR l.description LIKE ?)
    ORDER BY d.date DESC, d.id DESC LIMIT 60`, ...types, like, like, like, like, like, like) : [];
  const kinds = []; if (can(u, 'sales')) kinds.push('customer'); if (can(u, 'purchases')) kinds.push('supplier'); if (kinds.length) kinds.push('both');
  const parties = kinds.length ? all(`SELECT id, kind, name, phone, address FROM parties WHERE kind IN (${kinds.map(() => '?').join(',')}) AND (name LIKE ? OR phone LIKE ? OR address LIKE ?) ORDER BY name LIMIT 40`, ...kinds, like, like, like) : [];
  const quotes = can(u, 'sales') ? all(`SELECT d.id, d.no, d.date, d.total, d.currency, d.status, COALESCE(pa.name, d.customer_name) party FROM quotations d LEFT JOIN parties pa ON pa.id=d.party_id
    WHERE d.no LIKE ? OR pa.name LIKE ? OR d.customer_name LIKE ? OR d.customer_phone LIKE ? ORDER BY d.date DESC LIMIT 30`, like, like, like, like) : [];
  return { q, invoices, parties, quotes };
});
const INV_SEL = `SELECT d.*, COALESCE(d.cust_name, pa.name) party, pa.name account_name, COALESCE(d.cust_phone, pa.phone) party_phone, COALESCE(d.cust_address, pa.address) party_address, pr.name project, w.name warehouse, rp.name rep
  FROM invoices d LEFT JOIN parties pa ON pa.id=d.party_id LEFT JOIN projects pr ON pr.id=d.project_id LEFT JOIN warehouses w ON w.id=d.warehouse_id LEFT JOIN parties rp ON rp.id=d.rep_id`;
route('GET', '/api/invoices', 'auth', (req, u, url) => {
  const q = Object.fromEntries(url.searchParams); const types = String(q.type || 'sale').split(',').filter(t => INV_T[t]);
  if (!types.length) throw new Bad('نوع غير صحيح'); types.forEach(t => need(u, invPerm(t)));
  const ps = [q.from || '1900-01-01', q.to || '9999-12-31', ...types]; let ex = '';
  if (q.party_id) { ex += ' AND d.party_id=?'; ps.push(Number(q.party_id)); }
  if (q.project_id) { ex += ' AND d.project_id=?'; ps.push(Number(q.project_id)); }
  if (q.q) { ex += ' AND (d.no LIKE ? OR d.receipt_no LIKE ? OR pa.name LIKE ? OR d.cust_name LIKE ?)'; const l = '%' + String(q.q).replace(/[%_]/g, '') + '%'; ps.push(l, l, l, l); }
  const rows = all(`${INV_SEL} WHERE d.date BETWEEN ? AND ? AND d.type IN (${types.map(() => '?').join(',')}) ${ex} ORDER BY d.date DESC, d.id DESC LIMIT 2000`, ...ps);
  // الواصل من السندات المرتبطة بكل فاتورة، والمتبقي = الإجمالي (مع المصاريف المستحقة للمورد) − الواصل
  const paid = {}; if (rows.length) for (const v of all(`SELECT invoice_id, SUM(amount*rate) s FROM vouchers WHERE status='posted' AND invoice_id IN (${rows.map(() => '?').join(',')}) GROUP BY invoice_id`, ...rows.map(r => r.id))) paid[v.invoice_id] = v.s;
  rows.forEach(r => { const due = r2((r.total + (r.exp_pay === 'supplier' ? (r.expenses || 0) : 0)) * (r.rate || 1)); r.due_iqd = due; r.paid_iqd = r2(paid[r.id] || 0); r.remain_iqd = r.status === 'void' ? 0 : r2(Math.max(0, due - r.paid_iqd)); });
  return rows;
});
/* التنقل بين الفواتير: الأولى، السابقة، التالية، الأخيرة */
function navDoc(table, typeCol, type, id, dir) {
  const cur = id ? one(`SELECT id FROM ${table} WHERE id=?`, Number(id)) : null, t = [type];
  const r = dir === 'first' || (!cur && dir === 'next') ? one(`SELECT id FROM ${table} WHERE ${typeCol}=? ORDER BY id LIMIT 1`, ...t)
    : dir === 'last' || (!cur && dir === 'prev') ? one(`SELECT id FROM ${table} WHERE ${typeCol}=? ORDER BY id DESC LIMIT 1`, ...t)
    : dir === 'prev' ? one(`SELECT id FROM ${table} WHERE ${typeCol}=? AND id<? ORDER BY id DESC LIMIT 1`, type, cur.id)
    : one(`SELECT id FROM ${table} WHERE ${typeCol}=? AND id>? ORDER BY id LIMIT 1`, type, cur.id);
  return { id: r ? r.id : null };
}
route('GET', '/api/invoices/nav', 'auth', (req, u, url) => { const t = url.searchParams.get('type'); if (!INV_T[t]) throw new Bad('نوع غير صحيح'); need(u, invPerm(t)); return navDoc('invoices', 'type', t, url.searchParams.get('id'), url.searchParams.get('dir')); });
route('GET', '/api/invoices/:id', 'auth', (req, u, url, p) => {
  const d = one(`${INV_SEL} WHERE d.id=?`, Number(p.id));
  if (!d) throw new Bad('غير موجود', 404); need(u, invPerm(d.type));
  d.lines = all('SELECT l.*, i.unit item_unit, i.code item_code FROM invoice_lines l LEFT JOIN items i ON i.id=l.item_id WHERE l.invoice_id=? ORDER BY l.id', d.id);
  d.vouchers = all("SELECT id, no, type, date, amount, currency, rate, status, grp FROM vouchers WHERE invoice_id=? ORDER BY id", d.id);
  d.paid_now = r2(d.vouchers.filter(v => v.status === 'posted').reduce((s, v) => s + v.amount * v.rate, 0) / (d.rate || 1));
  d.installments = all('SELECT * FROM installments WHERE invoice_id=? ORDER BY seq', d.id);
  d.expenses_list = d.expenses_json ? JSON.parse(d.expenses_json) : [];
  if (d.return_of) d.return_of_no = (one('SELECT no FROM invoices WHERE id=?', d.return_of) || {}).no;
  d.returns = all("SELECT id, no, date, total FROM invoices WHERE return_of=? AND status='posted'", d.id);
  d.paid = d.paid_now;
  return d;
});
route('POST', '/api/invoices', 'auth', async (req, u) => {
  const b = await readJson(req); need(u, invPerm(b.type));
  if (b.pay_type === 'quote') {
    if ((b.type || 'sale') !== 'sale') throw new Bad('عرض السعر للمبيعات فقط');
    const qid = saveQuote(Object.assign({}, b, { party_id: Number(b.party_id) === Number(getSet('def_customer')) ? null : b.party_id, customer_name: b.cust_name || null, customer_phone: b.cust_phone || null, terms: b.terms || getSet('quote_terms'), status: 'draft' }), u);
    return { ok: true, quote_id: qid };
  }
  const id = noLock(() => createInvoice(b, u)); audit(u, 'create', 'invoice', id, { type: b.type, pay: b.pay_type, lines: b.lines && b.lines.length }); return { ok: true, id };
});
route('POST', '/api/invoices/:id/edit', 'void', async (req, u, url, p) => {
  const b = await readJson(req); const old = one('SELECT type, no FROM invoices WHERE id=?', Number(p.id)); if (!old) throw new Bad('غير موجود', 404); need(u, invPerm(old.type));
  const id = noLock(() => editInvoice(p.id, b, u)); audit(u, 'edit', 'invoice', old.no, { old_id: Number(p.id), new_id: id }); return { ok: true, id };
});
route('POST', '/api/invoices/:id/void', 'void', async (req, u, url, p) => { const b = await readJson(req); const x = one('SELECT type FROM invoices WHERE id=?', Number(p.id)); if (!x) throw new Bad('غير موجود', 404); need(u, invPerm(x.type)); const d = voidDoc('invoices', p.id, b.reason, u); audit(u, 'void', 'invoice', d.no, { reason: b.reason }); return { ok: true }; });
route('GET', '/api/quotations', 'sales', (req, u, url) => listQ('quotations', Object.fromEntries(url.searchParams)));
route('GET', '/api/quotations/:id', 'sales', (req, u, url, p) => { const d = one('SELECT d.*, pa.name party, pa.phone party_phone, pr.name project FROM quotations d LEFT JOIN parties pa ON pa.id=d.party_id LEFT JOIN projects pr ON pr.id=d.project_id WHERE d.id=?', Number(p.id)); if (!d) throw new Bad('غير موجود', 404); d.lines = JSON.parse(d.lines || '[]'); return d; });
function saveQuote(b, u) {
  if (!b.party_id && !b.customer_name) throw new Bad('اختر الزبون أو اكتب اسمه');
  const lines = cleanLines(b.lines); if (!lines.length) throw new Bad('أضف سطراً واحداً على الأقل');
  lines.forEach(l => { if (l.qty <= 0 || l.unit_price < 0) throw new Bad('الكمية والسعر غير صحيحين'); l.total = l.pack_unit ? r2(l.pack_count * l.pack_price) : r2(l.qty * l.unit_price); if (!l.description && l.item_id) l.description = (one('SELECT name FROM items WHERE id=?', l.item_id) || {}).name || ''; });
  const sub = r2(lines.reduce((s, l) => s + l.total, 0)); let disc = r2(b.discount); if (!disc && Number(b.discount_pct) > 0) disc = r2(sub * Number(b.discount_pct) / 100);
  if (disc < 0 || disc > sub) throw new Bad('الخصم غير صحيح');
  const cur = b.currency === 'USD' ? 'USD' : 'IQD';
  if (b.date && !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) throw new Bad('التاريخ غير صحيح');
  const row = { date: b.date || today(), valid_until: b.valid_until || null, party_id: b.party_id || null, customer_name: b.customer_name || null, customer_phone: b.customer_phone || null, project_id: b.project_id || null, currency: cur, rate: rateOf(cur, b.rate), lines: JSON.stringify(lines), subtotal: sub, discount: disc, total: r2(sub - disc), terms: b.terms || null, status: ['draft', 'sent', 'accepted', 'rejected'].includes(b.status) ? b.status : 'draft', updated_at: nowIso() };
  let id = Number(b.id) || 0;
  if (id) { const ex = one('SELECT status FROM quotations WHERE id=?', id); if (!ex) throw new Bad('غير موجود', 404); if (ex.status === 'invoiced') throw new Bad('عرض السعر محوّل إلى فاتورة ولا يُعدَّل');
    run(`UPDATE quotations SET ${Object.keys(row).map(k => k + '=?').join(',')} WHERE id=?`, ...Object.values(row), id); }
  else { row.no = nextNo('QT', row.date); row.created_by = u.username; row.created_at = nowIso(); id = Number(run(`INSERT INTO quotations(${Object.keys(row).join(',')}) VALUES(${Object.keys(row).map(() => '?').join(',')})`, ...Object.values(row)).lastInsertRowid); }
  audit(u, b.id ? 'update' : 'create', 'quotation', id, { status: row.status, total: row.total }); return id;
}
route('POST', '/api/quotations', 'sales', async (req, u) => { const b = await readJson(req); return { ok: true, id: saveQuote(b, u) }; });

const V_SEL = `SELECT d.*, pa.name party, tp.name to_party, pr.name project, a.name counter_name, c.name cash_name FROM vouchers d LEFT JOIN parties pa ON pa.id=d.party_id LEFT JOIN parties tp ON tp.id=d.to_party_id
  LEFT JOIN projects pr ON pr.id=d.project_id LEFT JOIN accounts a ON a.code=d.counter_account LEFT JOIN accounts c ON c.code=d.cash_account`;
route('GET', '/api/vouchers', 'gl', (req, u, url) => {
  const q = Object.fromEntries(url.searchParams); const ps = [q.from || '1900-01-01', q.to || '9999-12-31']; let ex = '';
  if (q.type) { ex += ' AND d.type=?'; ps.push(q.type); }
  if (q.party_id) { ex += ' AND (d.party_id=? OR d.to_party_id=?)'; ps.push(Number(q.party_id), Number(q.party_id)); }
  return all(`${V_SEL} WHERE d.date BETWEEN ? AND ? ${ex} ORDER BY d.date DESC, d.id DESC LIMIT 2000`, ...ps);
});
route('GET', '/api/vouchers/nav', 'gl', (req, u, url) => { const t = url.searchParams.get('type'); if (!V_T[t]) throw new Bad('نوع غير صحيح'); return navDoc('vouchers', 'type', t, url.searchParams.get('id'), url.searchParams.get('dir')); });
route('GET', '/api/vouchers/:id', 'gl', (req, u, url, p) => {
  const v = one(`${V_SEL} WHERE d.id=?`, Number(p.id)); if (!v) throw new Bad('غير موجود', 404);
  v.ref = v.party_id ? 'p:' + v.party_id : 'a:' + v.counter_account; v.to_ref = v.to_party_id ? 'p:' + v.to_party_id : 'a:' + v.cash_account;
  v.group = v.grp && !String(v.grp).startsWith('inv:') ? all(`${V_SEL} WHERE d.grp=? ORDER BY d.id`, v.grp) : [Object.assign({}, v)];
  if (v.invoice_id) v.invoice_no = (one('SELECT no FROM invoices WHERE id=?', v.invoice_id) || {}).no;
  return v;
});
route('POST', '/api/vouchers', 'gl', async (req, u) => {
  const b = await readJson(req); const ids = tx(() => createVoucherPair(b, u));
  audit(u, 'create', 'voucher', ids.join(','), { type: b.type, amount: b.amount, iqd: b.amount_iqd, usd: b.amount_usd, currency: b.currency }); return { ok: true, id: ids[0], ids };
});
/* تعديل سند: يُلغى السند (أو مجموعته بالعملتين) ويُعاد تسجيله بالرقم نفسه */
route('POST', '/api/vouchers/:id/edit', 'void', async (req, u, url, p) => {
  const b = await readJson(req);
  const ids = tx(() => {
    const v = one('SELECT * FROM vouchers WHERE id=?', Number(p.id)); if (!v) throw new Bad('غير موجود', 404); if (v.status === 'void') throw new Bad('السند ملغى');
    if (v.grp && String(v.grp).startsWith('inv:')) throw new Bad('هذا السند مرتبط بفاتورة — عدّل الفاتورة نفسها');
    const grp = v.grp ? all("SELECT * FROM vouchers WHERE grp=? AND status='posted'", v.grp) : [v];
    grp.forEach(x => { voidDocCore('vouchers', x.id, 'تعديل السند', u); run('UPDATE vouchers SET no=? WHERE id=?', x.no + '/م' + x.id, x.id); });
    b.type = v.type;
    return createVoucherPair(b, u, { no: v.no, created_by: v.created_by, created_at: v.created_at });
  });
  audit(u, 'edit', 'voucher', p.id, { new: ids }); return { ok: true, id: ids[0], ids };
});
route('POST', '/api/vouchers/:id/void', 'void', async (req, u, url, p) => {
  const b = await readJson(req);
  const n = tx(() => {
    const v = one('SELECT * FROM vouchers WHERE id=?', Number(p.id)); if (!v) throw new Bad('غير موجود', 404);
    const grp = b.group && v.grp && !String(v.grp).startsWith('inv:') ? all("SELECT id FROM vouchers WHERE grp=? AND status='posted'", v.grp) : [v];
    grp.forEach(x => voidDocCore('vouchers', x.id, b.reason, u));
    if (v.grp && String(v.grp).startsWith('inst:')) { const iid = Number(String(v.grp).split(':')[1]); run("UPDATE installments SET paid=MAX(0, paid-?), status='open' WHERE id=?", r2(v.amount), iid); }
    return grp.length;
  });
  audit(u, 'void', 'voucher', p.id, { reason: b.reason, n }); return { ok: true, n };
});
/* رصيد حساب (جهة أو حساب أستاذ) بالدينار والدولار — يظهر في السندات والفواتير */
function refBalance(ref, to) {
  const s = String(ref || ''), d = to || '9999-12-31';
  const q = /^p:\d+$/.test(s) ? ['l.party_id=?', Number(s.slice(2))] : /^a:\d+$/.test(s) ? ['l.account_code LIKE ?', s.slice(2) + '%'] : null;
  if (!q) throw new Bad('اختر الحساب');
  const r = one(`SELECT COALESCE(SUM(l.debit-l.credit),0) b, COALESCE(SUM(CASE WHEN l.currency='USD' THEN l.fc_debit-l.fc_credit END),0) u, COALESCE(SUM(CASE WHEN l.currency='IQD' THEN l.debit-l.credit END),0) i
    FROM journal_lines l JOIN journals j ON j.id=l.journal_id WHERE j.status='posted' AND j.date<=? AND ${q[0]}`, d, q[1]);
  return { total: r2(r.b), usd: r2(r.u), iqd: r2(r.i) };
}
route('GET', '/api/balance', 'auth', (req, u, url) => { const ref = url.searchParams.get('ref') || ''; need(u, ref.startsWith('p:') ? 'reports.sales' : 'reports'); return refBalance(ref, url.searchParams.get('to')); });

route('GET', '/api/journals', 'gl', (req, u, url) => { const q = Object.fromEntries(url.searchParams); return all(`SELECT j.*, (SELECT SUM(debit) FROM journal_lines WHERE journal_id=j.id) total FROM journals j WHERE j.date BETWEEN ? AND ? ${q.kind ? 'AND j.kind=?' : ''} ORDER BY j.date DESC, j.id DESC LIMIT 1000`, q.from || '1900-01-01', q.to || '9999-12-31', ...(q.kind ? [q.kind] : [])); });
route('GET', '/api/journals/:id', 'gl', (req, u, url, p) => { const j = one('SELECT * FROM journals WHERE id=?', Number(p.id)); if (!j) throw new Bad('غير موجود', 404); j.lines = all('SELECT l.*, a.name account_name, pa.name party, pr.name project FROM journal_lines l JOIN accounts a ON a.code=l.account_code LEFT JOIN parties pa ON pa.id=l.party_id LEFT JOIN projects pr ON pr.id=l.project_id WHERE journal_id=? ORDER BY l.id', j.id); return j; });
route('POST', '/api/journals', 'gl', async (req, u) => { const b = await readJson(req); const id = createManualJournal(b, u); audit(u, 'create', 'journal', id, { memo: b.memo }); return { ok: true, id }; });
route('POST', '/api/journals/:id/void', 'void', async (req, u, url, p) => {
  const b = await readJson(req); const j = one('SELECT * FROM journals WHERE id=?', Number(p.id)); if (!j) throw new Bad('غير موجود', 404);
  if (!['manual', 'opening'].includes(j.kind)) throw new Bad('هذا القيد ناتج عن مستند — ألغِ المستند نفسه');
  if (j.status === 'void') throw new Bad('ملغى مسبقاً'); checkDate(j.date); voidJournal(j.id, b.reason); audit(u, 'void', 'journal', j.no, { reason: b.reason }); return { ok: true };
});

route('GET', '/api/stock', 'store', (req, u, url) => { const q = Object.fromEntries(url.searchParams); return all(`SELECT d.*, w.name warehouse, t.name to_warehouse, pr.name project FROM stock_docs d LEFT JOIN warehouses w ON w.id=d.warehouse_id LEFT JOIN warehouses t ON t.id=d.to_warehouse_id LEFT JOIN projects pr ON pr.id=d.project_id WHERE d.date BETWEEN ? AND ? ORDER BY d.date DESC, d.id DESC LIMIT 1000`, q.from || '1900-01-01', q.to || '9999-12-31'); });
route('GET', '/api/stock/:id', 'store', (req, u, url, p) => { const d = one('SELECT d.*, w.name warehouse, t.name to_warehouse, pr.name project FROM stock_docs d LEFT JOIN warehouses w ON w.id=d.warehouse_id LEFT JOIN warehouses t ON t.id=d.to_warehouse_id LEFT JOIN projects pr ON pr.id=d.project_id WHERE d.id=?', Number(p.id)); if (!d) throw new Bad('غير موجود', 404); d.lines = all('SELECT m.*, i.name item, i.unit FROM stock_moves m JOIN items i ON i.id=m.item_id WHERE m.ref_type=? AND m.ref_id=? ORDER BY m.id', 'stock', d.id); return d; });
route('POST', '/api/stock', 'store', async (req, u) => { const b = await readJson(req); const id = createStockDoc(b, u); audit(u, 'create', 'stock', id, { type: b.type }); return { ok: true, id }; });
route('POST', '/api/stock/:id/void', 'void', async (req, u, url, p) => { const b = await readJson(req); const d = voidDoc('stock_docs', p.id, b.reason, u); audit(u, 'void', 'stock', d.no, { reason: b.reason }); return { ok: true }; });
route('GET', '/api/stock-level', 'auth', (req, u, url) => { const q = Object.fromEntries(url.searchParams); const s = stockState(Number(q.item_id), q.warehouse_id ? Number(q.warehouse_id) : null); return Object.assign(s, { avg: r2(avgCost(Number(q.item_id))) }); });

route('GET', '/api/reports/:name', 'auth', (req, u, url, p) => {
  const fn = REPORTS[p.name]; if (!fn) throw new Bad('تقرير غير معروف', 404);
  need(u, REPORT_PERM[p.name] || 'reports');
  return fn(Object.fromEntries(url.searchParams));
});

/* =====================================================================
 * واجهة v2: كشف الحساب، أرصدة العملاء، الأقساط، الموظفون، الشركاء، الدمج، مركز التقارير
 * ===================================================================== */
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const KIND_AR = { manual: 'قيد يدوي', opening: 'رصيد افتتاحي', sale: 'مبيعات', purchase: 'مشتريات', receipt: 'سند قبض', payment: 'سند صرف', transfer: 'سند', stock: 'مخزن', payroll: 'رواتب' };
/* كشف حساب لجهة أو لحساب أستاذ: الحركات مع المستخدم ونوع العملية ورقم الوصل */
function statementOf(ref, from, to) {
  const s = String(ref || ''); let name, cond, arg, isParty = false;
  if (/^p:\d+$/.test(s)) { const p = party(s.slice(2)); name = p.name; cond = 'l.party_id=?'; arg = p.id; isParty = true; }
  else if (/^a:\d+$/.test(s)) { const a = one('SELECT * FROM accounts WHERE code=?', s.slice(2)); if (!a) throw new Bad('الحساب غير موجود'); name = a.code + ' – ' + a.name; cond = 'l.account_code LIKE ?'; arg = a.code + '%'; }
  else throw new Bad('اختر الحساب');
  from = from || '1900-01-01'; to = to || today();
  const op = one(`SELECT COALESCE(SUM(l.debit-l.credit),0) b, COALESCE(SUM(CASE WHEN l.currency='USD' THEN l.fc_debit-l.fc_credit END),0) u FROM journal_lines l JOIN journals j ON j.id=l.journal_id WHERE ${LIVE} AND ${cond} AND j.date<?`, arg, from);
  const rows = all(`SELECT j.id jid, j.no, j.date, j.kind, j.ref_type, j.ref_id, j.memo jmemo, j.created_by user, l.memo, l.debit, l.credit, l.currency, l.rate, l.fc_debit, l.fc_credit, l.account_code,
      CASE j.ref_type WHEN 'invoice' THEN (SELECT COALESCE(receipt_no, no) FROM invoices WHERE id=j.ref_id) WHEN 'voucher' THEN (SELECT COALESCE(receipt_no, no) FROM vouchers WHERE id=j.ref_id) ELSE j.no END doc_no,
      CASE j.ref_type WHEN 'invoice' THEN (SELECT type FROM invoices WHERE id=j.ref_id) WHEN 'voucher' THEN (SELECT type FROM vouchers WHERE id=j.ref_id) END doc_type
    FROM journal_lines l JOIN journals j ON j.id=l.journal_id WHERE ${LIVE} AND ${cond} AND j.date BETWEEN ? AND ? ORDER BY j.date, j.id, l.id`, arg, from, to);
  const DT = { sale: 'فاتورة بيع', purchase: 'فاتورة شراء', sale_return: 'مرتجع مبيعات', purchase_return: 'مرتجع مشتريات', receipt: 'سند قبض', payment: 'سند صرف', transfer: 'سند' };
  let b = r2(op.b), u = r2(op.u);
  rows.forEach(r => { b = r2(b + r.debit - r.credit); if (r.currency === 'USD') u = r2(u + r.fc_debit - r.fc_credit); r.balance = b; r.usdBalance = u; r.kind_ar = DT[r.doc_type] || KIND_AR[r.kind] || r.kind; });
  return { ref: s, name, isParty, from, to, opening: r2(op.b), openingUsd: r2(op.u), rows, closing: b, closingUsd: u,
    totals: { debit: r2(rows.reduce((x, r) => x + r.debit, 0)), credit: r2(rows.reduce((x, r) => x + r.credit, 0)), usd: r2(rows.filter(r => r.currency === 'USD').reduce((x, r) => x + r.fc_debit - r.fc_credit, 0)) } };
}
route('GET', '/api/statement', 'auth', (req, u, url) => {
  const q = Object.fromEntries(url.searchParams); need(u, String(q.ref || '').startsWith('p:') ? 'reports.sales' : 'reports');
  const st = statementOf(q.ref, q.from, q.to);
  if (q.detail) for (const r of st.rows) if (r.ref_type === 'invoice') r.lines = all('SELECT description, qty, unit_price, total, pack_unit, pack_count FROM invoice_lines WHERE invoice_id=? ORDER BY id', r.ref_id);
  return st;
});
/* أرصدة العملاء والموردين مع آخر تسديد وآخر فاتورة */
function partyBalances(q) {
  const kind = ['customer', 'supplier', 'employee', 'other', 'all'].includes(q.kind) ? q.kind : 'customer', to = q.to || today();
  const ps = [to]; let ex = kind === 'all' ? '' : kind === 'customer' || kind === 'supplier' ? " AND p.kind IN (?, 'both')" : ' AND p.kind=?'; if (kind !== 'all') ps.push(kind);
  if (q.region) { ex += ' AND p.region=?'; ps.push(q.region); }
  if (q.rep_id) { ex += ' AND p.rep_id=?'; ps.push(Number(q.rep_id)); }
  if (q.category) { ex += ' AND p.category=?'; ps.push(q.category); }
  if (q.q) { ex += ' AND (p.name LIKE ? OR p.phone LIKE ?)'; const l = '%' + String(q.q).replace(/[%_]/g, '') + '%'; ps.push(l, l); }
  const rows = all(`SELECT p.id, p.kind, p.name, p.phone, p.region, p.category, p.currency, r.name rep, p.credit_limit,
      COALESCE(SUM(CASE WHEN j.id IS NOT NULL THEN l.debit-l.credit END),0) bal,
      COALESCE(SUM(CASE WHEN j.id IS NOT NULL AND l.currency='USD' THEN l.fc_debit-l.fc_credit END),0) usd,
      COALESCE(SUM(CASE WHEN j.id IS NOT NULL AND l.currency='IQD' THEN l.debit-l.credit END),0) iqd
    FROM parties p LEFT JOIN parties r ON r.id=p.rep_id LEFT JOIN journal_lines l ON l.party_id=p.id LEFT JOIN journals j ON j.id=l.journal_id AND ${LIVE} AND j.date<=?
    WHERE p.active=1 ${ex} GROUP BY p.id ORDER BY p.name`, ...ps);
  const sgn = kind === 'supplier' ? -1 : 1;
  rows.forEach(r => {
    r.bal = r2(sgn * r.bal); r.usd = r2(sgn * r.usd); r.iqd = r2(sgn * r.iqd);
    const lp = one("SELECT MAX(date) d FROM vouchers WHERE status='posted' AND (party_id=? OR to_party_id=?) AND type IN ('receipt','payment','transfer')", r.id, r.id).d;
    const li = one("SELECT MAX(date) d FROM invoices WHERE status='posted' AND party_id=? AND type IN ('sale','purchase')", r.id).d;
    r.last_pay = lp; r.last_inv = li; r.pay_days = lp ? daysBetween(lp, to) : null; r.inv_days = li ? daysBetween(li, to) : null;
  });
  return { kind, to, rows: q.nonzero ? rows.filter(r => Math.abs(r.bal) > 0.009 || Math.abs(r.usd) > 0.009) : rows };
}
route('GET', '/api/party-balances', 'reports.sales', (req, u, url) => partyBalances(Object.fromEntries(url.searchParams)));

/* ---------- الأقساط والمتأخرون ---------- */
route('GET', '/api/installments', 'sales', (req, u, url) => {
  const q = Object.fromEntries(url.searchParams), t = today();
  const st = q.status === 'all' ? '' : q.status === 'late' ? " AND s.status='open' AND s.amount-s.paid>0.004 AND s.due_date<?" : q.status === 'paid' ? " AND s.amount-s.paid<=0.004" : " AND s.status='open' AND s.amount-s.paid>0.004 AND s.due_date<=?";
  const ps = q.status === 'late' || !q.status || q.status === 'due' ? [t] : [];
  const rows = all(`SELECT s.*, i.no inv_no, i.date inv_date, p.name party, p.phone FROM installments s JOIN invoices i ON i.id=s.invoice_id LEFT JOIN parties p ON p.id=s.party_id WHERE s.status<>'void' ${st} ${q.party_id ? 'AND s.party_id=' + Number(q.party_id) : ''} ORDER BY s.due_date, s.id LIMIT 2000`, ...ps);
  rows.forEach(r => { r.remain = r2(r.amount - r.paid); r.late = r.remain > 0.004 && r.due_date < t ? daysBetween(r.due_date, t) : 0; });
  return { today: t, rows };
});
route('POST', '/api/installments/:id/pay', 'gl', async (req, u, url, pr) => {
  const b = await readJson(req);
  const vid = tx(() => {
    const s = one('SELECT s.*, i.no inv_no, i.rate, i.project_id FROM installments s JOIN invoices i ON i.id=s.invoice_id WHERE s.id=?', Number(pr.id)); if (!s) throw new Bad('القسط غير موجود', 404);
    if (s.status === 'void') throw new Bad('القسط ملغى');
    const rem = r2(s.amount - s.paid), amt = r2(b.amount || rem); if (!(amt > 0) || amt > rem + 0.009) throw new Bad('المبلغ أكبر من المتبقي من القسط');
    const id = voucherCore({ type: 'receipt', date: b.date || today(), currency: s.currency, rate: b.rate, amount: amt, party_id: s.party_id, cash_account: b.cash_account || null, project_id: s.project_id, invoice_id: s.invoice_id, grp: 'inst:' + s.id, mtype: 'قسط', memo: `القسط ${s.seq} من فاتورة ${s.inv_no}` }, u);
    run('UPDATE installments SET paid=paid+? WHERE id=?', amt, s.id); return id;
  });
  audit(u, 'pay', 'installment', pr.id, b); return { ok: true, voucher_id: vid };
});

/* ---------- الموظفون: المبالغ المضافة، الرواتب، الحضور ---------- */
route('GET', '/api/emp-adds', 'gl', (req, u, url) => { const m = url.searchParams.get('month') || today().slice(0, 7); return all("SELECT a.*, p.name emp FROM emp_adds a JOIN parties p ON p.id=a.emp_id WHERE substr(a.date,1,7)=? ORDER BY a.date DESC, a.id DESC", m); });
route('POST', '/api/emp-adds', 'gl', async (req, u) => {
  const b = await readJson(req); const e = one("SELECT * FROM parties WHERE id=? AND kind='employee'", Number(b.emp_id)); if (!e) throw new Bad('اختر الموظف');
  if (!['bonus', 'deduction'].includes(b.kind)) throw new Bad('النوع: مكافأة أو استقطاع'); const amt = r2(b.amount); if (!(amt > 0)) throw new Bad('المبلغ مطلوب');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : today();
  const id = Number(run('INSERT INTO emp_adds(emp_id,date,kind,amount,notes,created_by) VALUES(?,?,?,?,?,?)', e.id, date, b.kind, amt, b.notes || null, u.username).lastInsertRowid);
  audit(u, 'create', 'emp_add', id, b); return { ok: true, id };
});
route('POST', '/api/emp-adds/:id/delete', 'gl', async (req, u, url, pr) => { const a = one('SELECT * FROM emp_adds WHERE id=?', Number(pr.id)); if (!a) throw new Bad('غير موجود', 404); if (a.payroll_id) throw new Bad('دخل في رواتب مرحّلة — ألغِ الرواتب أولاً'); run('DELETE FROM emp_adds WHERE id=?', a.id); audit(u, 'delete', 'emp_add', a.id); return { ok: true }; });
function payrollPreview(month) {
  return all("SELECT id, name, job, salary FROM parties WHERE kind='employee' AND active=1 ORDER BY name").map(e => {
    const ad = all('SELECT kind, SUM(amount) s FROM emp_adds WHERE emp_id=? AND substr(date,1,7)=? AND payroll_id IS NULL GROUP BY kind', e.id, month);
    const bonus = r2((ad.find(x => x.kind === 'bonus') || {}).s), ded = r2((ad.find(x => x.kind === 'deduction') || {}).s), salary = r2(e.salary);
    const days = (one('SELECT COUNT(DISTINCT date) n FROM attendance WHERE emp_id=? AND substr(date,1,7)=?', e.id, month) || {}).n || 0;
    return { emp_id: e.id, name: e.name, job: e.job, salary, bonus, deduction: ded, net: r2(salary + bonus - ded), days };
  });
}
route('GET', '/api/payroll', 'gl', (req, u, url) => {
  const m = url.searchParams.get('month') || today().slice(0, 7); if (!/^\d{4}-\d{2}$/.test(m)) throw new Bad('الشهر غير صحيح');
  return { month: m, preview: payrollPreview(m), runs: all('SELECT id, month, date, total, status, created_by, journal_id FROM payrolls ORDER BY id DESC LIMIT 36') };
});
route('POST', '/api/payroll', 'gl', async (req, u) => {
  const b = await readJson(req); const m = String(b.month || ''); if (!/^\d{4}-\d{2}$/.test(m)) throw new Bad('الشهر غير صحيح');
  const id = tx(() => {
    if (one("SELECT 1 x FROM payrolls WHERE month=? AND status='posted'", m)) throw new Bad('رواتب هذا الشهر مرحّلة مسبقاً — ألغِها أولاً لإعادة الاحتساب');
    const rows = payrollPreview(m).filter(r => r.net > 0); if (!rows.length) throw new Bad('لا توجد رواتب للاحتساب — أدخل رواتب الموظفين في بياناتهم');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : today(), total = r2(rows.reduce((s, r) => s + r.net, 0));
    const pid = Number(run('INSERT INTO payrolls(month,date,total,lines,status,created_by,created_at) VALUES(?,?,?,?,?,?,?)', m, date, total, JSON.stringify(rows), 'posted', u.username, nowIso()).lastInsertRowid);
    const memo = 'رواتب شهر ' + m, jl = [{ account: getSet('acc_salaries') || '311', debit: total, memo }];
    rows.forEach(r => { const p = one('SELECT * FROM parties WHERE id=?', r.emp_id); jl.push({ account: partyAccount(p), credit: r.net, party_id: p.id, memo: memo + ' – ' + p.name }); });
    const jid = postJournal({ date, kind: 'payroll', ref_type: 'payroll', ref_id: pid, memo, lines: jl }, u);
    run('UPDATE payrolls SET journal_id=? WHERE id=?', jid, pid); run('UPDATE emp_adds SET payroll_id=? WHERE substr(date,1,7)=? AND payroll_id IS NULL', pid, m);
    return pid;
  });
  audit(u, 'create', 'payroll', id, { month: m }); return { ok: true, id };
});
route('POST', '/api/payroll/:id/void', 'void', async (req, u, url, pr) => { const b = await readJson(req); const d = voidDoc('payrolls', pr.id, b.reason, u); audit(u, 'void', 'payroll', d.month, b); return { ok: true }; });
route('GET', '/api/attendance', 'gl', (req, u, url) => {
  const m = url.searchParams.get('month') || today().slice(0, 7);
  return { month: m, rows: all('SELECT a.*, p.name emp FROM attendance a JOIN parties p ON p.id=a.emp_id WHERE substr(a.date,1,7)=? ORDER BY a.date DESC, p.name', m),
    summary: all("SELECT p.id, p.name, COUNT(DISTINCT a.date) days FROM parties p LEFT JOIN attendance a ON a.emp_id=p.id AND substr(a.date,1,7)=? WHERE p.kind='employee' AND p.active=1 GROUP BY p.id ORDER BY p.name", m) };
});
route('POST', '/api/attendance', 'gl', async (req, u) => {
  const b = await readJson(req); const e = one("SELECT id FROM parties WHERE id=? AND kind='employee'", Number(b.emp_id)); if (!e) throw new Bad('اختر الموظف');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) throw new Bad('التاريخ مطلوب');
  const tm = v => /^\d{2}:\d{2}$/.test(v || '') ? v : null;
  if (b.id) run('UPDATE attendance SET date=?, time_in=?, time_out=?, notes=? WHERE id=?', b.date, tm(b.time_in), tm(b.time_out), b.notes || null, Number(b.id));
  else run('INSERT INTO attendance(emp_id,date,time_in,time_out,notes,created_by) VALUES(?,?,?,?,?,?)', e.id, b.date, tm(b.time_in), tm(b.time_out), b.notes || null, u.username);
  return { ok: true };
});
route('POST', '/api/attendance/:id/delete', 'gl', async (req, u, url, pr) => { run('DELETE FROM attendance WHERE id=?', Number(pr.id)); return { ok: true }; });

/* ---------- الشركاء (لتوزيع الأرباح) ---------- */
route('POST', '/api/partners', 'admin', async (req, u) => {
  const b = await readJson(req); if (!String(b.name || '').trim()) throw new Bad('اسم الشريك مطلوب');
  const sh = Number(b.share); if (!(sh >= 0 && sh <= 100)) throw new Bad('النسبة بين 0 و 100');
  const others = (one('SELECT COALESCE(SUM(share),0) s FROM partners WHERE active=1 AND id<>?', Number(b.id) || 0) || {}).s;
  if (b.active !== false && others + sh > 100.0001) throw new Bad('مجموع نسب الشركاء يتجاوز 100%');
  const id = upsert('partners', ['name', 'share', 'notes', 'active'], { id: b.id, name: String(b.name).trim(), share: sh, notes: b.notes || null, active: b.active === false ? 0 : 1 });
  audit(u, 'save', 'partner', id, b); return { ok: true, id };
});

/* ---------- دمج المواد ودمج الحسابات (للمدير) ---------- */
route('POST', '/api/merge/items', 'admin', async (req, u) => {
  const b = await readJson(req); const from = Number(b.from), to = Number(b.to); if (!from || !to || from === to) throw new Bad('اختر مادتين مختلفتين');
  const A = one('SELECT * FROM items WHERE id=?', from), B = one('SELECT * FROM items WHERE id=?', to); if (!A || !B) throw new Bad('المادة غير موجودة');
  if (A.stock !== B.stock) throw new Bad('لا يمكن دمج مادة مخزنية مع خدمة');
  tx(() => { run('UPDATE invoice_lines SET item_id=? WHERE item_id=?', to, from); run('UPDATE stock_moves SET item_id=? WHERE item_id=?', to, from); run("UPDATE items SET active=0, notes=COALESCE(notes,'')||? WHERE id=?", ' (دُمجت في: ' + B.name + ')', from); });
  audit(u, 'merge', 'item', from + '>' + to, { from: A.name, to: B.name }); return { ok: true };
});
route('POST', '/api/merge/parties', 'admin', async (req, u) => {
  const b = await readJson(req); const from = Number(b.from), to = Number(b.to); if (!from || !to || from === to) throw new Bad('اختر حسابين مختلفين');
  const A = one('SELECT * FROM parties WHERE id=?', from), B = one('SELECT * FROM parties WHERE id=?', to); if (!A || !B) throw new Bad('الحساب غير موجود');
  if (partyAccount(A) !== partyAccount(B)) throw new Bad('الحسابان على حسابي أستاذ مختلفين (زبون/مورد/موظف) — لا يُدمجان');
  tx(() => {
    run('UPDATE journal_lines SET party_id=? WHERE party_id=?', to, from); run('UPDATE invoices SET party_id=? WHERE party_id=?', to, from); run('UPDATE invoices SET rep_id=? WHERE rep_id=?', to, from);
    run('UPDATE vouchers SET party_id=? WHERE party_id=?', to, from); run('UPDATE vouchers SET to_party_id=? WHERE to_party_id=?', to, from); run('UPDATE quotations SET party_id=? WHERE party_id=?', to, from);
    run('UPDATE projects SET customer_id=? WHERE customer_id=?', to, from); run('UPDATE installments SET party_id=? WHERE party_id=?', to, from); run('UPDATE parties SET rep_id=? WHERE rep_id=?', to, from);
    run('UPDATE emp_adds SET emp_id=? WHERE emp_id=?', to, from); run('UPDATE attendance SET emp_id=? WHERE emp_id=?', to, from);
    run("UPDATE parties SET active=0, notes=COALESCE(notes,'')||? WHERE id=?", ' (دُمج في: ' + B.name + ')', from);
  });
  audit(u, 'merge', 'party', from + '>' + to, { from: A.name, to: B.name }); return { ok: true };
});
/* جرد وتعديل أرصدة المواد: الرصيد الحالي لكل مادة في المخزن */
route('GET', '/api/stock-count', 'store', (req, u, url) => {
  const wh = Number(url.searchParams.get('warehouse_id')) || (one('SELECT id FROM warehouses WHERE active=1 ORDER BY id') || {}).id;
  return { warehouse_id: wh, rows: all(`SELECT i.id, i.code, i.barcode, i.name, i.unit, i.category, i.grp, i.shelf, i.pack_unit, i.pack_qty, i.active,
      COALESCE((SELECT SUM(qty) FROM stock_moves m WHERE m.item_id=i.id AND m.void=0 AND m.warehouse_id=?),0) qty FROM items i WHERE i.stock=1 ORDER BY i.grp, i.name`, wh)
    .map(r => Object.assign(r, { qty: Math.round(r.qty * 1000) / 1000 })) };
});
route('POST', '/api/items/shelves', 'store', async (req, u) => { const b = await readJson(req); tx(() => (b.rows || []).forEach(r => run('UPDATE items SET shelf=?, active=? WHERE id=?', String(r.shelf || '').trim() || null, r.active === false || r.active === 0 ? 0 : 1, Number(r.id)))); return { ok: true }; });

/* ---------- مركز التقارير: تقارير المبيعات، المشتريات، المواد، الحسابات، الأرباح، الخاصة ----------
 * كل تقرير يُرجع: cols = [[المفتاح، العنوان، النوع]] (t نص، d تاريخ، n مبلغ يُجمع، q كمية تُجمع، u دولار يُجمع، x رقم لا يُجمع، p نسبة)
 * والصفوف rows، واختيارياً chart = {label, value} لرسم مخطط. */
const RP = {};
const rp = (key, tab, t, perm, params, fn) => { RP[key] = { key, tab, t, perm, params, fn }; };
const rng = q => [q.from || '1900-01-01', q.to || today()];
const inList = a => a.map(() => '?').join(',');
function invQ(q, types, extra) {
  const [f, t] = rng(q); const ps = [f, t, ...types]; let ex = extra || '';
  if (q.party_id) { ex += ' AND i.party_id=?'; ps.push(Number(q.party_id)); }
  if (q.rep_id) { ex += ' AND i.rep_id=?'; ps.push(Number(q.rep_id)); }
  if (q.user) { ex += ' AND i.created_by=?'; ps.push(q.user); }
  if (q.warehouse_id) { ex += ' AND i.warehouse_id=?'; ps.push(Number(q.warehouse_id)); }
  return all(`SELECT i.*, COALESCE(i.cust_name, p.name) party, rp.name rep, i.total*i.rate tiqd, i.subtotal*i.rate siqd, i.discount*i.rate diqd,
      (SELECT COALESCE(SUM(v.amount*v.rate),0) FROM vouchers v WHERE v.invoice_id=i.id AND v.status='posted') paid_iqd
    FROM invoices i LEFT JOIN parties p ON p.id=i.party_id LEFT JOIN parties rp ON rp.id=i.rep_id
    WHERE i.status='posted' AND i.date BETWEEN ? AND ? AND i.type IN (${inList(types)}) ${ex} ORDER BY i.date, i.id`, ...ps);
}
function lineQ(q, types) {
  const [f, t] = rng(q); const ps = [f, t, ...types]; let ex = '';
  if (q.party_id) { ex += ' AND i.party_id=?'; ps.push(Number(q.party_id)); }
  if (q.rep_id) { ex += ' AND i.rep_id=?'; ps.push(Number(q.rep_id)); }
  if (q.item_id) { ex += ' AND l.item_id=?'; ps.push(Number(q.item_id)); }
  if (q.category) { ex += ' AND COALESCE(it.category,\'\')=?'; ps.push(q.category); }
  return all(`SELECT i.id inv_id, i.no, i.date, i.type, i.currency, i.rate, COALESCE(i.cust_name, p.name) party, rp.name rep, i.project_id, pr.name project, l.item_id, COALESCE(it.name, l.description) item, it.code, COALESCE(it.category,'بدون فئة') category, COALESCE(it.grp,'') grp, it.stock,
      l.description, l.qty, l.unit_price, l.total, l.notes, l.pack_unit, l.pack_count, COALESCE(l.unit_cost,0) unit_cost,
      l.total*i.rate gross, l.total*i.rate*(CASE WHEN i.subtotal>0 THEN (i.subtotal-i.discount)/i.subtotal ELSE 1 END) net, COALESCE(l.unit_cost,0)*l.qty cost
    FROM invoice_lines l JOIN invoices i ON i.id=l.invoice_id LEFT JOIN items it ON it.id=l.item_id LEFT JOIN parties p ON p.id=i.party_id LEFT JOIN parties rp ON rp.id=i.rep_id LEFT JOIN projects pr ON pr.id=i.project_id
    WHERE i.status='posted' AND i.date BETWEEN ? AND ? AND i.type IN (${inList(types)}) ${ex} ORDER BY i.date, i.id, l.id`, ...ps);
}
/* تجميع: keyFn يُرجع مفتاح المجموعة، sums أسماء الحقول المجموعة */
function grp(rows, keyFn, base, sums) {
  const m = new Map();
  rows.forEach(r => { const k = keyFn(r); let g = m.get(k); if (!g) { g = Object.assign({ n: 0 }, base(r)); sums.forEach(s => g[s] = 0); m.set(k, g); } g.n++; sums.forEach(s => g[s] += Number(r[s]) || 0); });
  return [...m.values()].map(g => { sums.forEach(s => g[s] = r2(g[s])); return g; });
}
const PT_AR = { cash: 'نقدي', credit: 'آجل', partial: 'واصل جزئي', installment: 'أقساط' };
const invCols = [['no', 'رقم الفاتورة', 't'], ['receipt_no', 'رقم الوصل', 't'], ['date', 'التاريخ', 'd'], ['party', 'الاسم', 't'], ['pay', 'الدفع', 't'], ['rep', 'المندوب', 't'], ['siqd', 'الإجمالي', 'n'], ['diqd', 'الخصم', 'n'], ['tiqd', 'الصافي', 'n'], ['paid_iqd', 'الواصل', 'n'], ['remain', 'الباقي', 'n'], ['created_by', 'المستخدم', 't']];
const invMap = rows => rows.map(r => Object.assign(r, { pay: PT_AR[r.pay_type] || '', remain: r2(r.tiqd - r.paid_iqd), siqd: r2(r.siqd), diqd: r2(r.diqd), tiqd: r2(r.tiqd), paid_iqd: r2(r.paid_iqd) }));
const lineCols = [['no', 'الفاتورة', 't'], ['date', 'التاريخ', 'd'], ['party', 'الاسم', 't'], ['item', 'المادة', 't'], ['qty', 'الكمية', 'q'], ['unit_price', 'السعر', 'x'], ['gross', 'المبلغ (د.ع)', 'n'], ['notes', 'ملاحظات المادة', 't']];
/* الفواتير غير المسددة: رصيد الجهة يُوزَّع على أحدث فواتيرها */
function unpaidInv(kind, to, partyId) {
  const t = kind === 'supplier' ? 'purchase' : 'sale', sign = kind === 'supplier' ? -1 : 1, out = [];
  const ps = all(`SELECT p.id, p.name, p.phone, COALESCE(SUM(l.debit-l.credit),0) bal FROM parties p JOIN journal_lines l ON l.party_id=p.id JOIN journals j ON j.id=l.journal_id AND ${LIVE} AND j.date<=?
    WHERE p.kind IN (?, 'both') ${partyId ? 'AND p.id=' + Number(partyId) : ''} GROUP BY p.id`, to, kind).filter(p => sign * p.bal > 0.009);
  for (const p of ps) {
    let open = sign * p.bal;
    for (const inv of all("SELECT id, no, receipt_no, date, due_date, total, rate, pay_type FROM invoices WHERE party_id=? AND type=? AND status='posted' AND date<=? ORDER BY date DESC, id DESC", p.id, t, to)) {
      if (open <= 0.009) break; const tot = r2(inv.total * inv.rate), x = r2(Math.min(open, tot)); open = r2(open - x);
      out.push({ party_id: p.id, party: p.name, phone: p.phone, id: inv.id, no: inv.no, receipt_no: inv.receipt_no, date: inv.date, due_date: inv.due_date, total: tot, remain: x, pay: PT_AR[inv.pay_type] || '', days: daysBetween(inv.date, to) });
    }
    if (open > 0.009) out.push({ party_id: p.id, party: p.name, phone: p.phone, id: null, no: 'رصيد سابق', date: '', total: null, remain: r2(open), days: null });
  }
  return out.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}
const dayChart = (rows, key, val) => ({ label: key, value: val });

/* ===== تقارير المبيعات ===== */
const S = ['sale'], SR = ['sale_return'];
rp('s_inv', 'sales', 'مبيعات فواتير', 'reports.sales', ['range', 'party', 'rep', 'user'], q => ({ cols: invCols, rows: invMap(invQ(q, S)) }));
rp('s_inv_d', 'sales', 'مبيعات فواتير تفصيلي', 'reports.sales', ['range', 'party', 'item'], q => ({ cols: lineCols, rows: lineQ(q, S) }));
rp('s_cust', 'sales', 'مبيعات عملاء', 'reports.sales', ['range'], q => ({ cols: [['party', 'العميل', 't'], ['n', 'عدد الفواتير', 'q'], ['siqd', 'الإجمالي', 'n'], ['diqd', 'الخصم', 'n'], ['tiqd', 'الصافي', 'n'], ['paid_iqd', 'الواصل', 'n']],
  rows: grp(invQ(q, S), r => r.party_id + '|' + r.party, r => ({ party: r.party }), ['siqd', 'diqd', 'tiqd', 'paid_iqd']).sort((a, b) => b.tiqd - a.tiqd) }));
rp('s_rep', 'sales', 'مبيعات مندوبين', 'reports.sales', ['range'], q => ({ cols: [['rep', 'المندوب', 't'], ['n', 'عدد الفواتير', 'q'], ['tiqd', 'صافي المبيعات', 'n'], ['diqd', 'الخصم', 'n']],
  rows: grp(invQ(q, S), r => r.rep || '—', r => ({ rep: r.rep || 'بدون مندوب' }), ['tiqd', 'diqd']).sort((a, b) => b.tiqd - a.tiqd) }));
rp('s_disc', 'sales', 'تقرير خصومات الفواتير', 'reports.sales', ['range', 'party'], q => ({ cols: [['no', 'الفاتورة', 't'], ['date', 'التاريخ', 'd'], ['party', 'العميل', 't'], ['siqd', 'الإجمالي', 'n'], ['diqd', 'الخصم', 'n'], ['pct', 'النسبة', 'p'], ['created_by', 'المستخدم', 't']],
  rows: invQ(q, S, ' AND i.discount>0').map(r => Object.assign(r, { siqd: r2(r.siqd), diqd: r2(r.diqd), pct: r.subtotal ? Math.round(r.discount / r.subtotal * 1000) / 10 : 0 })) }));
const prodRows = (q, T) => grp(lineQ(q, T), r => r.item_id || r.item, r => ({ code: r.code, item: r.item, category: r.category }), ['qty', 'gross', 'net']).map(g => Object.assign(g, { avg: g.qty ? r2(g.gross / g.qty) : 0 })).sort((a, b) => b.gross - a.gross);
const prodCols = [['code', 'الرمز', 't'], ['item', 'المادة', 't'], ['category', 'الفئة', 't'], ['qty', 'الكمية', 'q'], ['avg', 'متوسط السعر', 'x'], ['gross', 'المبلغ', 'n'], ['net', 'بعد الخصم', 'n']];
rp('s_prod', 'sales', 'مبيعات منتجات', 'reports.sales', ['range', 'party', 'category'], q => ({ cols: prodCols, rows: prodRows(q, S) }));
rp('s_daily', 'sales', 'مخطط يومي للمبيعات', 'reports.sales', ['range'], q => ({ cols: [['date', 'اليوم', 'd'], ['n', 'عدد الفواتير', 'q'], ['tiqd', 'المبيعات', 'n']], rows: grp(invQ(q, S), r => r.date, r => ({ date: r.date }), ['tiqd']), chart: { label: 'date', value: 'tiqd' } }));
rp('s_monthly', 'sales', 'مخطط شهري للمبيعات', 'reports.sales', ['range'], q => ({ cols: [['m', 'الشهر', 't'], ['n', 'عدد الفواتير', 'q'], ['tiqd', 'المبيعات', 'n']], rows: grp(invQ(q, S), r => r.date.slice(0, 7), r => ({ m: r.date.slice(0, 7) }), ['tiqd']), chart: { label: 'm', value: 'tiqd' } }));
rp('s_cat', 'sales', 'مبيعات أصناف', 'reports.sales', ['range'], q => ({ cols: [['category', 'الصنف / الفئة', 't'], ['qty', 'الكمية', 'q'], ['gross', 'المبلغ', 'n'], ['net', 'بعد الخصم', 'n']], rows: grp(lineQ(q, S), r => r.category, r => ({ category: r.category }), ['qty', 'gross', 'net']).sort((a, b) => b.gross - a.gross) }));
rp('s_ret', 'sales', 'مرتجع فواتير', 'reports.sales', ['range', 'party'], q => ({ cols: invCols.filter(c => c[0] !== 'remain' && c[0] !== 'paid_iqd').concat([['paid_iqd', 'المدفوع للزبون', 'n']]), rows: invMap(invQ(q, SR)) }));
rp('s_ret_d', 'sales', 'مرتجع فواتير تفصيلي', 'reports.sales', ['range', 'party', 'item'], q => ({ cols: lineCols, rows: lineQ(q, SR) }));
rp('s_shop', 'sales', 'طلب تسوق المباع لفترة', 'reports.sales', ['range'], q => {
  const sold = grp(lineQ(q, S).filter(r => r.stock), r => r.item_id, r => ({ item_id: r.item_id, code: r.code, item: r.item }), ['qty']);
  return { cols: [['code', 'الرمز', 't'], ['item', 'المادة', 't'], ['qty', 'المباع في الفترة', 'q'], ['stock', 'الرصيد الحالي', 'q'], ['need', 'المطلوب شراؤه', 'q']],
    rows: sold.map(r => { const s = stockState(r.item_id).qty; return Object.assign(r, { stock: s, need: Math.max(0, r2(r.qty - s)) }); }).sort((a, b) => b.need - a.need) };
});
rp('s_adj', 'sales', 'التصحيح المخزني', 'reports.store', ['range'], q => { const [f, t] = rng(q);
  return { cols: [['no', 'المستند', 't'], ['date', 'التاريخ', 'd'], ['item', 'المادة', 't'], ['wh', 'المخزن', 't'], ['qty', 'الفرق', 'q'], ['value', 'القيمة', 'n'], ['memo', 'البيان', 't']],
    rows: all("SELECT d.no, d.date, d.memo, i.name item, w.name wh, m.qty, m.qty*m.unit_cost value FROM stock_docs d JOIN stock_moves m ON m.ref_type='stock' AND m.ref_id=d.id JOIN items i ON i.id=m.item_id LEFT JOIN warehouses w ON w.id=m.warehouse_id WHERE d.status='posted' AND d.type IN ('adjust','loss') AND d.date BETWEEN ? AND ? ORDER BY d.date, d.id", f, t).map(r => Object.assign(r, { value: r2(r.value) })) }; });
rp('s_unpaid_net', 'sales', 'صافي الفواتير غير المسددة', 'reports.sales', ['to'], q => ({ cols: [['party', 'العميل', 't'], ['phone', 'الهاتف', 't'], ['n', 'عدد الفواتير', 'q'], ['remain', 'المبلغ غير المسدد', 'n']],
  rows: grp(unpaidInv('customer', q.to || today()), r => r.party_id, r => ({ party: r.party, phone: r.phone }), ['remain']).sort((a, b) => b.remain - a.remain) }));
rp('s_unpaid', 'sales', 'الفواتير غير المسددة', 'reports.sales', ['to', 'party'], q => ({ cols: [['no', 'الفاتورة', 't'], ['date', 'التاريخ', 'd'], ['party', 'العميل', 't'], ['pay', 'الدفع', 't'], ['total', 'مبلغ الفاتورة', 'n'], ['remain', 'غير المسدد', 'n'], ['days', 'العمر (يوم)', 'x']], rows: unpaidInv('customer', q.to || today(), q.party_id) }));
rp('s_items_d', 'sales', 'مبيعات المواد تفصيلي', 'reports.sales', ['range', 'item', 'category'], q => ({ cols: [['item', 'المادة', 't'], ['no', 'الفاتورة', 't'], ['date', 'التاريخ', 'd'], ['party', 'العميل', 't'], ['qty', 'الكمية', 'q'], ['unit_price', 'السعر', 'x'], ['gross', 'المبلغ', 'n']], rows: lineQ(q, S).sort((a, b) => String(a.item).localeCompare(String(b.item), 'ar')) }));
rp('s_rep_items', 'sales', 'مبيعات المندوبين للمواد', 'reports.sales', ['range', 'rep'], q => ({ cols: [['rep', 'المندوب', 't'], ['item', 'المادة', 't'], ['qty', 'الكمية', 'q'], ['gross', 'المبلغ', 'n']], rows: grp(lineQ(q, S), r => (r.rep || '') + '|' + (r.item_id || r.item), r => ({ rep: r.rep || 'بدون مندوب', item: r.item }), ['qty', 'gross']).sort((a, b) => a.rep.localeCompare(b.rep, 'ar') || b.gross - a.gross) }));
rp('s_rep_items_d', 'sales', 'مبيعات المندوبين للمواد تفصيلي', 'reports.sales', ['range', 'rep'], q => ({ cols: [['rep', 'المندوب', 't'], ['no', 'الفاتورة', 't'], ['date', 'التاريخ', 'd'], ['party', 'العميل', 't'], ['item', 'المادة', 't'], ['qty', 'الكمية', 'q'], ['gross', 'المبلغ', 'n']], rows: lineQ(q, S).map(r => Object.assign(r, { rep: r.rep || 'بدون مندوب' })).sort((a, b) => a.rep.localeCompare(b.rep, 'ar')) }));
rp('s_quotes', 'sales', 'عروض الأسعار', 'sales', ['range'], q => { const [f, t] = rng(q); return { cols: [['no', 'الرقم', 't'], ['date', 'التاريخ', 'd'], ['party', 'الزبون', 't'], ['total', 'المبلغ', 'x'], ['currency', 'العملة', 't'], ['status', 'الحالة', 't']],
  rows: all("SELECT q.id, q.no, q.date, COALESCE(p.name, q.customer_name) party, q.total, q.currency, CASE q.status WHEN 'invoiced' THEN 'محوّل لفاتورة' WHEN 'accepted' THEN 'موافق عليه' WHEN 'rejected' THEN 'مرفوض' WHEN 'sent' THEN 'مرسل' ELSE 'مسودة' END status FROM quotations q LEFT JOIN parties p ON p.id=q.party_id WHERE q.date BETWEEN ? AND ? ORDER BY q.date DESC", f, t), link: 'quote' }; });

/* ===== تقارير المشتريات ===== */
const P = ['purchase'], PR = ['purchase_return'];
rp('p_prod', 'purch', 'مشتريات منتجات', 'purchases', ['range', 'party', 'category'], q => ({ cols: prodCols, rows: prodRows(q, P) }));
rp('p_inv', 'purch', 'مشتريات فواتير', 'purchases', ['range', 'party', 'user'], q => ({ cols: invCols.map(c => c[0] === 'receipt_no' ? ['supplier_ref', 'فاتورة المورد', 't'] : c).concat([['exp', 'المصاريف', 'n']]), rows: invMap(invQ(q, P)).map(r => Object.assign(r, { exp: r2((r.expenses || 0) * r.rate) })) }));
rp('p_disc', 'purch', 'تقرير خصومات الفواتير', 'purchases', ['range', 'party'], q => ({ cols: [['no', 'الفاتورة', 't'], ['date', 'التاريخ', 'd'], ['party', 'المورد', 't'], ['siqd', 'الإجمالي', 'n'], ['diqd', 'الخصم', 'n'], ['pct', 'النسبة', 'p']],
  rows: invQ(q, P, ' AND i.discount>0').map(r => Object.assign(r, { siqd: r2(r.siqd), diqd: r2(r.diqd), pct: r.subtotal ? Math.round(r.discount / r.subtotal * 1000) / 10 : 0 })) }));
rp('p_sup', 'purch', 'مشتريات موردين', 'purchases', ['range'], q => ({ cols: [['party', 'المورد', 't'], ['n', 'عدد الفواتير', 'q'], ['siqd', 'الإجمالي', 'n'], ['diqd', 'الخصم', 'n'], ['tiqd', 'الصافي', 'n'], ['paid_iqd', 'المدفوع', 'n']],
  rows: grp(invQ(q, P), r => r.party_id, r => ({ party: r.party }), ['siqd', 'diqd', 'tiqd', 'paid_iqd']).sort((a, b) => b.tiqd - a.tiqd) }));
rp('p_inv_d', 'purch', 'مشتريات فواتير تفصيلي', 'purchases', ['range', 'party', 'item'], q => ({ cols: lineCols.concat([['unit_cost', 'كلفة الوحدة (د.ع)', 'x']]), rows: lineQ(q, P) }));
rp('p_cat', 'purch', 'مشتريات أصناف', 'purchases', ['range'], q => ({ cols: [['category', 'الصنف / الفئة', 't'], ['qty', 'الكمية', 'q'], ['gross', 'المبلغ', 'n']], rows: grp(lineQ(q, P), r => r.category, r => ({ category: r.category }), ['qty', 'gross']).sort((a, b) => b.gross - a.gross) }));
rp('p_ret_d', 'purch', 'مرتجع مشتريات تفصيلي', 'purchases', ['range', 'party', 'item'], q => ({ cols: lineCols, rows: lineQ(q, PR) }));
rp('p_items_d', 'purch', 'مشتريات المواد تفصيلي', 'purchases', ['range', 'item', 'category'], q => ({ cols: [['item', 'المادة', 't'], ['no', 'الفاتورة', 't'], ['date', 'التاريخ', 'd'], ['party', 'المورد', 't'], ['qty', 'الكمية', 'q'], ['unit_price', 'السعر', 'x'], ['gross', 'المبلغ', 'n'], ['unit_cost', 'الكلفة مع المصاريف', 'x']], rows: lineQ(q, P).sort((a, b) => String(a.item).localeCompare(String(b.item), 'ar')) }));

/* ===== تقارير المواد ===== */
const usdRate = () => Number(getSet('usd_rate')) || 1;
function stockRows(wh) {
  return all(`SELECT i.*, COALESCE(SUM(CASE WHEN m.void=0 ${wh ? 'AND m.warehouse_id=' + Number(wh) : ''} THEN m.qty END),0) qty FROM items i LEFT JOIN stock_moves m ON m.item_id=i.id WHERE i.stock=1 GROUP BY i.id ORDER BY i.category, i.name`)
    .map(r => Object.assign(r, { qty: Math.round(r.qty * 1000) / 1000 }));
}
const lastBuy = id => (one("SELECT l.unit_price*i.rate p FROM invoice_lines l JOIN invoices i ON i.id=l.invoice_id WHERE i.type='purchase' AND i.status='posted' AND l.item_id=? ORDER BY i.date DESC, i.id DESC LIMIT 1", id) || {}).p || 0;
const lastCost = id => (one('SELECT unit_cost c FROM stock_moves WHERE item_id=? AND void=0 AND qty>0 ORDER BY date DESC, id DESC LIMIT 1', id) || {}).c || 0;
function priceOf(r, kind) {
  const conv = v => v == null ? 0 : r.sale_currency === 'USD' ? v * usdRate() : v;
  return kind === 'r' ? conv(r.sale_price) : kind === 'w' ? conv(r.price_wholesale) : kind === 'a' ? conv(r.price_agent) : kind === 'last' ? lastBuy(r.id) : kind === 'cost' ? lastCost(r.id) : kind === 'avg' ? avgCost(r.id) : kind === 'usd' ? (r.sale_currency === 'USD' ? r.sale_price || 0 : (r.sale_price || 0) / usdRate()) : 0;
}
rp('m_stock', 'items', 'جرد عام', 'reports.store', ['wh', 'price', 'mode'], q => {
  const price = q.price || 'none', mode = q.mode || 'unit';
  const pc = price === 'none' ? [] : [['price', price === 'usd' ? 'السعر $' : 'السعر', 'x'], [price === 'usd' ? 'valueu' : 'value', 'القيمة', price === 'usd' ? 'u' : 'n']];
  const fin = rs => rs.map(r => { const p = price === 'none' ? 0 : priceOf(r, price); return Object.assign(r, { price: Math.round(p * 100) / 100, value: r2(p * r.qty), valueu: r2(p * r.qty) }); });
  if (mode === 'wh' || mode === 'full') {
    const rows = [];
    M_WH().forEach(w => fin(stockRows(w.id)).filter(r => mode === 'full' || r.qty).forEach(r => rows.push(Object.assign({}, r, { wh: w.name }))));
    return { cols: [['wh', 'المخزن', 't'], ['code', 'الرمز', 't'], ['name', 'المادة', 't'], ['category', 'الفئة', 't'], ['qty', 'الكمية', 'q'], ['unit', 'الوحدة', 't']].concat(pc), rows };
  }
  const rows = fin(stockRows(q.warehouse_id));
  if (mode === 'cat') return { cols: [['category', 'الصنف / الفئة', 't'], ['n', 'عدد المواد', 'q'], ['qty', 'الكمية', 'q']].concat(pc.length ? [[pc[1][0], 'القيمة', pc[1][2]]] : []), rows: grp(rows, r => r.category || 'بدون فئة', r => ({ category: r.category || 'بدون فئة' }), ['qty', 'value', 'valueu']) };
  if (mode === 'pack') return { cols: [['code', 'الرمز', 't'], ['name', 'المادة', 't'], ['packs', 'التعبئة', 'x'], ['pack_unit', 'وحدة التعبئة', 't'], ['rest', 'المتبقي بالوحدة', 'x'], ['qty', 'الكمية بالوحدة', 'q'], ['unit', 'الوحدة', 't']].concat(pc),
    rows: rows.map(r => Object.assign(r, { packs: r.pack_qty > 1 ? Math.floor(r.qty / r.pack_qty) : null, rest: r.pack_qty > 1 ? r2(r.qty - Math.floor(r.qty / r.pack_qty) * r.pack_qty) : null })) };
  return { cols: [['code', 'الرمز', 't'], ['barcode', 'الباركود', 't'], ['name', 'المادة', 't'], ['category', 'الفئة', 't'], ['shelf', 'الرف', 't'], ['qty', 'الكمية', 'q'], ['unit', 'الوحدة', 't']].concat(pc), rows };
});
const M_WH = () => all('SELECT * FROM warehouses WHERE active=1 ORDER BY id');
rp('m_pack', 'items', 'تقرير تعبئة', 'reports.store', ['wh'], q => ({ cols: [['name', 'المادة', 't'], ['pack_unit', 'وحدة التعبئة', 't'], ['pack_qty', 'العدد في التعبئة', 'x'], ['qty', 'الرصيد بالوحدة', 'q'], ['packs', 'عدد التعبئات', 'x'], ['rest', 'المتبقي', 'x']],
  rows: stockRows(q.warehouse_id).filter(r => r.pack_unit).map(r => Object.assign(r, { packs: Math.floor(r.qty / r.pack_qty), rest: r2(r.qty - Math.floor(r.qty / r.pack_qty) * r.pack_qty) })) }));
const priceCols = [['code', 'الرمز', 't'], ['name', 'المادة', 't'], ['unit', 'الوحدة', 't'], ['sale_price', 'سعر المفرد', 'x'], ['price_wholesale', 'سعر الجملة', 'x'], ['price_agent', 'سعر الوكيل', 'x'], ['cur', 'العملة', 't']];
const itemsAll = () => all('SELECT * FROM items WHERE active=1 ORDER BY category, name').map(r => Object.assign(r, { cur: r.sale_currency === 'USD' ? 'دولار' : 'دينار' }));
rp('m_prices', 'items', 'تقرير أسعار البيع', 'reports.store', [], () => ({ cols: priceCols, rows: itemsAll() }));
rp('m_moves', 'items', 'حركة مادة لفترة معينة', 'reports.store', ['range', 'item!'], q => {
  const it = one('SELECT * FROM items WHERE id=?', Number(q.item_id)); if (!it) throw new Bad('اختر المادة'); const [f, t] = rng(q);
  const op = one('SELECT COALESCE(SUM(qty),0) q FROM stock_moves WHERE item_id=? AND void=0 AND date<?', it.id, f).q;
  let bal = op; const rows = all(`SELECT m.*, w.name wh, CASE m.ref_type WHEN 'invoice' THEN (SELECT (CASE type WHEN 'sale' THEN 'بيع ' WHEN 'purchase' THEN 'شراء ' WHEN 'sale_return' THEN 'مرتجع بيع ' ELSE 'مرتجع شراء ' END)||no FROM invoices WHERE id=m.ref_id) ELSE (SELECT no FROM stock_docs WHERE id=m.ref_id) END doc
    FROM stock_moves m LEFT JOIN warehouses w ON w.id=m.warehouse_id WHERE m.item_id=? AND m.void=0 AND m.date BETWEEN ? AND ? ORDER BY m.date, m.id`, it.id, f, t)
    .map(r => { bal += r.qty; return { date: r.date, doc: r.doc, wh: r.wh, inq: r.qty > 0 ? r.qty : null, outq: r.qty < 0 ? -r.qty : null, cost: r2(r.unit_cost), balance: Math.round(bal * 1000) / 1000 }; });
  return { title: 'حركة المادة: ' + it.name, cols: [['date', 'التاريخ', 'd'], ['doc', 'المستند', 't'], ['wh', 'المخزن', 't'], ['inq', 'وارد', 'q'], ['outq', 'صادر', 'q'], ['cost', 'كلفة الوحدة', 'x'], ['balance', 'الرصيد', 'x']], rows: [{ date: '', doc: 'رصيد أول المدة', balance: op }].concat(rows) };
});
rp('m_stagnant', 'items', 'المواد الراكدة', 'reports.store', ['range'], q => { const [f, t] = rng(q);
  return { cols: [['code', 'الرمز', 't'], ['name', 'المادة', 't'], ['qty', 'الرصيد', 'q'], ['last', 'آخر بيع', 'd'], ['value', 'القيمة بالكلفة', 'n']],
    rows: stockRows().filter(r => r.qty > 0 && !one("SELECT 1 x FROM invoice_lines l JOIN invoices i ON i.id=l.invoice_id WHERE i.type='sale' AND i.status='posted' AND l.item_id=? AND i.date BETWEEN ? AND ? LIMIT 1", r.id, f, t))
      .map(r => Object.assign(r, { last: (one("SELECT MAX(i.date) d FROM invoice_lines l JOIN invoices i ON i.id=l.invoice_id WHERE i.type='sale' AND i.status='posted' AND l.item_id=?", r.id) || {}).d, value: r2(avgCost(r.id) * r.qty) })) }; });
rp('m_reorder', 'items', 'حد الطلب', 'reports.store', ['wh'], q => ({ cols: [['code', 'الرمز', 't'], ['name', 'المادة', 't'], ['qty', 'الرصيد', 'q'], ['min_qty', 'حد الطلب', 'x'], ['need', 'النقص', 'q']], rows: stockRows(q.warehouse_id).filter(r => r.min_qty != null && r.qty <= r.min_qty).map(r => Object.assign(r, { need: r2(r.min_qty - r.qty) })) }));
rp('m_reorder_wh', 'items', 'حد الطلب لكل مخزن', 'reports.store', [], () => { const rows = []; M_WH().forEach(w => stockRows(w.id).filter(r => r.min_qty != null && r.qty <= r.min_qty).forEach(r => rows.push({ wh: w.name, name: r.name, qty: r.qty, min_qty: r.min_qty, need: r2(r.min_qty - r.qty) })));
  return { cols: [['wh', 'المخزن', 't'], ['name', 'المادة', 't'], ['qty', 'الرصيد', 'q'], ['min_qty', 'حد الطلب', 'x'], ['need', 'النقص', 'q']], rows }; });
rp('m_transfers', 'items', 'نقل مخزني', 'reports.store', ['range'], q => { const [f, t] = rng(q);
  return { cols: [['no', 'المستند', 't'], ['date', 'التاريخ', 'd'], ['fromw', 'من مخزن', 't'], ['tow', 'إلى مخزن', 't'], ['item', 'المادة', 't'], ['qty', 'الكمية', 'q']],
    rows: all("SELECT d.no, d.date, w.name fromw, t.name tow, i.name item, -m.qty qty FROM stock_docs d JOIN stock_moves m ON m.ref_type='stock' AND m.ref_id=d.id AND m.qty<0 JOIN items i ON i.id=m.item_id LEFT JOIN warehouses w ON w.id=d.warehouse_id LEFT JOIN warehouses t ON t.id=d.to_warehouse_id WHERE d.type='transfer' AND d.status='posted' AND d.date BETWEEN ? AND ? ORDER BY d.date", f, t) }; });
rp('m_negative', 'items', 'الكميات السالبة', 'reports.store', [], () => { const rows = []; M_WH().forEach(w => stockRows(w.id).filter(r => r.qty < 0).forEach(r => rows.push({ wh: w.name, code: r.code, name: r.name, qty: r.qty }))); return { cols: [['wh', 'المخزن', 't'], ['code', 'الرمز', 't'], ['name', 'المادة', 't'], ['qty', 'الكمية', 'q']], rows }; });
rp('m_opening', 'items', 'الأرصدة الأولية للمواد', 'reports.store', [], () => ({ cols: [['no', 'المستند', 't'], ['date', 'التاريخ', 'd'], ['wh', 'المخزن', 't'], ['item', 'المادة', 't'], ['qty', 'الكمية', 'q'], ['cost', 'كلفة الوحدة', 'x'], ['value', 'القيمة', 'n']],
  rows: all("SELECT d.no, d.date, w.name wh, i.name item, m.qty, m.unit_cost cost, m.qty*m.unit_cost value FROM stock_docs d JOIN stock_moves m ON m.ref_type='stock' AND m.ref_id=d.id JOIN items i ON i.id=m.item_id LEFT JOIN warehouses w ON w.id=m.warehouse_id WHERE d.type='opening' AND d.status='posted' ORDER BY d.date, i.name").map(r => Object.assign(r, { value: r2(r.value) })) }));
rp('m_pprices', 'items', 'تقرير أسعار المنتجات', 'reports.store', [], () => ({ cols: [['code', 'الرمز', 't'], ['name', 'المادة', 't'], ['avg', 'متوسط الكلفة', 'x'], ['last', 'آخر سعر شراء', 'x'], ['r', 'سعر المفرد (د.ع)', 'x'], ['w', 'سعر الجملة (د.ع)', 'x'], ['margin', 'هامش المفرد', 'p']],
  rows: itemsAll().map(r => { const a = r2(avgCost(r.id)), sp = priceOf(r, 'r'); return { code: r.code, name: r.name, avg: a, last: r2(lastBuy(r.id)), r: r2(sp), w: r2(priceOf(r, 'w')), margin: sp && a ? Math.round((sp - a) / sp * 1000) / 10 : null }; }) }));
rp('m_menu', 'items', 'تقرير منيو المنتجات', 'reports.store', [], () => ({ cols: [['category', 'الفئة', 't'], ['name', 'المنتج', 't'], ['unit', 'الوحدة', 't'], ['sale_price', 'السعر', 'x'], ['cur', 'العملة', 't']], rows: itemsAll() }));
rp('m_expired', 'items', 'منتجات منتهية الصلاحية (اكسباير)', 'reports.store', [], () => ({ cols: [['name', 'المادة', 't'], ['expiry', 'تاريخ الانتهاء', 'd'], ['qty', 'الرصيد', 'q'], ['days', 'منتهية منذ (يوم)', 'x']], rows: stockRows().filter(r => r.expiry && r.expiry <= today()).map(r => Object.assign(r, { days: daysBetween(r.expiry, today()) })) }));
rp('m_expiring', 'items', 'منتجات ستصبح اكسباير', 'reports.store', ['days'], q => { const n = Number(q.days) || 30; const lim = new Date(Date.parse(today()) + n * 864e5).toISOString().slice(0, 10);
  return { cols: [['name', 'المادة', 't'], ['expiry', 'تاريخ الانتهاء', 'd'], ['qty', 'الرصيد', 'q'], ['days', 'المتبقي (يوم)', 'x']], rows: stockRows().filter(r => r.expiry && r.expiry > today() && r.expiry <= lim).map(r => Object.assign(r, { days: daysBetween(today(), r.expiry) })) }; });
rp('m_required', 'items', 'حساب الكميات المطلوبة', 'reports.store', ['wh'], q => ({ cols: [['code', 'الرمز', 't'], ['name', 'المادة', 't'], ['qty', 'الرصيد', 'q'], ['min_qty', 'حد الطلب', 'x'], ['need', 'الكمية المطلوبة', 'q'], ['last', 'آخر سعر شراء', 'x'], ['est', 'الكلفة التقديرية', 'n']],
  rows: stockRows(q.warehouse_id).filter(r => r.min_qty != null && r.qty < r.min_qty).map(r => { const need = r2(r.min_qty - r.qty), l = r2(lastBuy(r.id)); return { code: r.code, name: r.name, qty: r.qty, min_qty: r.min_qty, need, last: l, est: r2(need * l) }; }) }));
rp('m_between', 'items', 'جرد المواد بين تاريخين', 'reports.store', ['range', 'wh'], q => { const [f, t] = rng(q), w = q.warehouse_id ? ' AND warehouse_id=' + Number(q.warehouse_id) : '';
  return { cols: [['code', 'الرمز', 't'], ['name', 'المادة', 't'], ['open', 'رصيد أول المدة', 'q'], ['inq', 'الوارد', 'q'], ['outq', 'الصادر', 'q'], ['close', 'رصيد آخر المدة', 'q']],
    rows: all(`SELECT i.code, i.name, COALESCE(SUM(CASE WHEN m.date<? THEN m.qty END),0) open, COALESCE(SUM(CASE WHEN m.date BETWEEN ? AND ? AND m.qty>0 THEN m.qty END),0) inq, COALESCE(SUM(CASE WHEN m.date BETWEEN ? AND ? AND m.qty<0 THEN -m.qty END),0) outq
      FROM items i LEFT JOIN stock_moves m ON m.item_id=i.id AND m.void=0 AND m.date<=? ${w.replace('warehouse_id', 'm.warehouse_id')} WHERE i.stock=1 GROUP BY i.id ORDER BY i.name`, f, f, t, f, t, t).map(r => Object.assign(r, { close: r2(r.open + r.inq - r.outq) })).filter(r => r.open || r.inq || r.outq) }; });

/* ===== تقارير الحسابات ===== */
rp('a_stmt', 'acc', 'كشف حساب', 'reports.sales', ['special'], () => ({ special: 'statement' }));
rp('a_stmt_d', 'acc', 'كشف حساب تفصيلي', 'reports.sales', ['range', 'ref!'], q => { const st = statementOf(q.ref, q.from, q.to);
  const rows = [{ date: '', doc_no: '', kind_ar: 'رصيد سابق', memo: '', debit: null, credit: null, balance: st.opening }];
  st.rows.forEach(r => { rows.push({ date: r.date, doc_no: r.doc_no, kind_ar: r.kind_ar, memo: r.memo || r.jmemo, debit: r.debit || null, credit: r.credit || null, balance: r.balance, user: r.user });
    if (r.ref_type === 'invoice') all('SELECT description, qty, unit_price, total FROM invoice_lines WHERE invoice_id=? ORDER BY id', r.ref_id).forEach(l => rows.push({ memo: '   • ' + l.description + ' × ' + l.qty + ' @ ' + l.unit_price + ' = ' + l.total, sub: 1 })); });
  return { title: 'كشف حساب تفصيلي: ' + st.name, cols: [['date', 'التاريخ', 'd'], ['doc_no', 'رقم الوصل', 't'], ['kind_ar', 'نوع العملية', 't'], ['memo', 'البيان', 't'], ['debit', 'مدين', 'n'], ['credit', 'دائن', 'n'], ['balance', 'الرصيد', 'x'], ['user', 'المستخدم', 't']], rows }; });
rp('a_cashbook', 'acc', 'القاصة اليومية', 'reports', ['range', 'cash'], q => { const f = q.from || today(), t = q.to || today(), c = q.cash || getSet('acc_cash_iqd');
  const st = statementOf('a:' + c, f, t);
  return { title: 'القاصة اليومية: ' + st.name, cols: [['date', 'التاريخ', 'd'], ['doc_no', 'المستند', 't'], ['kind_ar', 'نوع العملية', 't'], ['memo', 'البيان', 't'], ['inn', 'وارد', 'n'], ['out', 'صادر', 'n'], ['balance', 'الرصيد', 'x'], ['user', 'المستخدم', 't']],
    rows: [{ memo: 'رصيد أول المدة', balance: st.opening }].concat(st.rows.map(r => ({ date: r.date, doc_no: r.doc_no, kind_ar: r.kind_ar, memo: r.memo || r.jmemo, inn: r.debit || null, out: r.credit || null, balance: r.balance, user: r.user }))) }; });
rp('a_match', 'acc', 'المطابقة اليومية', 'reports', ['range'], q => { const f = q.from || today(), t = q.to || today();
  const rows = all(`SELECT j.date, a.code, a.name box, SUM(CASE WHEN j.kind='sale' THEN l.debit-l.credit ELSE 0 END) sales, SUM(CASE WHEN j.kind='receipt' THEN l.debit ELSE 0 END) receipts,
      SUM(CASE WHEN j.kind IN ('payment','purchase') THEN l.credit ELSE 0 END) payments, SUM(CASE WHEN j.kind NOT IN ('sale','receipt','payment','purchase') THEN l.debit-l.credit ELSE 0 END) other, SUM(l.debit-l.credit) net
    FROM journal_lines l JOIN journals j ON j.id=l.journal_id JOIN accounts a ON a.code=l.account_code WHERE ${LIVE} AND l.account_code LIKE '18%' AND j.date BETWEEN ? AND ? GROUP BY j.date, a.code ORDER BY j.date, a.code`, f, t);
  return { cols: [['date', 'التاريخ', 'd'], ['box', 'الصندوق', 't'], ['receipts', 'المقبوضات', 'n'], ['payments', 'المدفوعات', 'n'], ['other', 'حركات أخرى', 'n'], ['net', 'الصافي', 'n']], rows: rows.map(r => Object.assign(r, { receipts: r2(r.receipts + r.sales), payments: r2(r.payments), other: r2(r.other), net: r2(r.net) })) }; });
rp('a_debt_amt', 'acc', 'تقرير مبلغ دين محدد', 'reports.sales', ['amount'], q => { const a = Number(q.amount) || 0;
  return { cols: [['name', 'العميل', 't'], ['phone', 'الهاتف', 't'], ['region', 'المنطقة', 't'], ['bal', 'الرصيد (د.ع)', 'n'], ['usd', 'بالدولار', 'u']], rows: partyBalances({ kind: 'customer' }).rows.filter(r => r.bal >= a && r.bal > 0.009).sort((x, y) => y.bal - x.bal) }; });
rp('a_late', 'acc', 'تقرير المتأخرين', 'reports.sales', ['days'], q => { const n = Number(q.days) || 30;
  return { cols: [['name', 'العميل', 't'], ['phone', 'الهاتف', 't'], ['bal', 'الرصيد', 'n'], ['last_pay', 'آخر تسديد', 'd'], ['pay_days', 'منذ (يوم)', 'x'], ['rep', 'المندوب', 't']],
    rows: partyBalances({ kind: 'customer' }).rows.filter(r => r.bal > 0.009 && (r.pay_days == null ? (r.inv_days == null || r.inv_days >= n) : r.pay_days >= n)).sort((a, b) => (b.pay_days || 9999) - (a.pay_days || 9999)) }; });
rp('a_vouchers', 'acc', 'تقرير السندات', 'gl', ['range', 'vtype'], q => { const [f, t] = rng(q); const VT = { receipt: 'قبض', payment: 'صرف', transfer: 'سند' };
  return { cols: [['no', 'الرقم', 't'], ['receipt_no', 'رقم الوصل', 't'], ['date', 'التاريخ', 'd'], ['tt', 'النوع', 't'], ['from', 'من / إلى', 't'], ['mtype', 'نوع الحركة', 't'], ['memo', 'البيان', 't'], ['iqd', 'المبلغ (د.ع)', 'n'], ['usd', 'بالدولار', 'u'], ['created_by', 'المستخدم', 't']],
    rows: all(`SELECT v.*, COALESCE(p.name, a.name) pname, COALESCE(tp.name, c.name) cname FROM vouchers v LEFT JOIN parties p ON p.id=v.party_id LEFT JOIN accounts a ON a.code=v.counter_account LEFT JOIN parties tp ON tp.id=v.to_party_id LEFT JOIN accounts c ON c.code=v.cash_account
      WHERE v.status='posted' AND v.date BETWEEN ? AND ? ${q.vtype ? 'AND v.type=?' : ''} ORDER BY v.date, v.id`, f, t, ...(q.vtype ? [q.vtype] : []))
      .map(v => ({ id: v.id, no: v.no, receipt_no: v.receipt_no, date: v.date, tt: VT[v.type], from: v.type === 'transfer' ? v.pname + ' ← ' + v.cname : v.pname, mtype: v.mtype, memo: v.memo, iqd: r2(v.amount * v.rate), usd: v.currency === 'USD' ? v.amount : null, created_by: v.created_by })), link: 'voucher' }; });
rp('a_due', 'acc', 'فواتير مستحقة التسديد', 'reports.sales', ['to'], q => { const t = q.to || today();
  const inv = unpaidInv('customer', t).filter(r => r.id && r.due_date && r.due_date <= t && r.pay !== 'أقساط').map(r => Object.assign(r, { kind: 'فاتورة', late: daysBetween(r.due_date, t) }));
  const inst = all("SELECT s.*, i.no, p.name party, p.phone FROM installments s JOIN invoices i ON i.id=s.invoice_id LEFT JOIN parties p ON p.id=s.party_id WHERE s.status='open' AND s.amount-s.paid>0.004 AND s.due_date<=?", t)
    .map(s => ({ kind: 'قسط ' + s.seq, no: s.no, party: s.party, phone: s.phone, due_date: s.due_date, remain: r2((s.amount - s.paid) * (s.currency === 'USD' ? usdRate() : 1)), late: daysBetween(s.due_date, t), id: s.invoice_id }));
  return { cols: [['kind', 'النوع', 't'], ['no', 'الفاتورة', 't'], ['party', 'العميل', 't'], ['phone', 'الهاتف', 't'], ['due_date', 'تاريخ الاستحقاق', 'd'], ['remain', 'المستحق', 'n'], ['late', 'متأخر (يوم)', 'x']], rows: inv.concat(inst).sort((a, b) => a.due_date.localeCompare(b.due_date)), link: 'invoice' }; });
rp('a_debt_ratio', 'acc', 'تقرير نسبة الديون', 'reports.sales', ['to'], q => { const rows = partyBalances({ kind: 'customer', to: q.to }).rows.filter(r => r.bal > 0.009), tot = rows.reduce((s, r) => s + r.bal, 0) || 1;
  return { cols: [['name', 'العميل', 't'], ['bal', 'الرصيد', 'n'], ['pct', 'النسبة من مجموع الديون', 'p']], rows: rows.map(r => Object.assign(r, { pct: Math.round(r.bal / tot * 1000) / 10 })).sort((a, b) => b.bal - a.bal) }; });
rp('a_debts_to', 'acc', 'تقرير الديون لغاية', 'reports.sales', ['to', 'pkind'], q => ({ cols: [['name', 'الاسم', 't'], ['phone', 'الهاتف', 't'], ['iqd', 'بالدينار', 'n'], ['usd', 'بالدولار', 'u'], ['bal', 'الرصيد الكلي (د.ع)', 'n']], rows: partyBalances({ kind: q.pkind || 'customer', to: q.to, nonzero: 1 }).rows }));
rp('a_opening', 'acc', 'الأرصدة الأولية للحسابات', 'reports', [], () => ({ cols: [['date', 'التاريخ', 'd'], ['account', 'الحساب', 't'], ['party', 'الجهة', 't'], ['debit', 'مدين', 'n'], ['credit', 'دائن', 'n'], ['usd', 'بالدولار', 'x']],
  rows: all("SELECT j.date, l.account_code||' – '||a.name account, p.name party, l.debit, l.credit, CASE WHEN l.currency='USD' THEN l.fc_debit-l.fc_credit END usd FROM journal_lines l JOIN journals j ON j.id=l.journal_id JOIN accounts a ON a.code=l.account_code LEFT JOIN parties p ON p.id=l.party_id WHERE j.status='posted' AND j.kind='opening' ORDER BY j.date, j.id, l.id") }));
rp('a_exp', 'acc', 'تقرير المصاريف', 'reports', ['range'], q => { const [f, t] = rng(q);
  return { cols: [['code', 'الرمز', 't'], ['name', 'المصروف', 't'], ['amount', 'المبلغ', 'n']], rows: all(`SELECT a.code, a.name, SUM(l.debit-l.credit) amount FROM journal_lines l JOIN journals j ON j.id=l.journal_id JOIN accounts a ON a.code=l.account_code WHERE ${LIVE} AND a.type='expense' AND j.date BETWEEN ? AND ? AND a.code<>? GROUP BY a.code ORDER BY a.code`, f, t, getSet('acc_cogs')).map(r => Object.assign(r, { amount: r2(r.amount) })).filter(r => r.amount) }; });
rp('a_exp_d', 'acc', 'تقرير المصاريف تفصيلي', 'reports', ['range'], q => { const [f, t] = rng(q);
  return { cols: [['date', 'التاريخ', 'd'], ['no', 'القيد', 't'], ['name', 'المصروف', 't'], ['memo', 'البيان', 't'], ['project', 'المشروع', 't'], ['amount', 'المبلغ', 'n'], ['user', 'المستخدم', 't']],
    rows: all(`SELECT j.date, j.no, j.created_by user, a.name, COALESCE(l.memo, j.memo) memo, pr.name project, l.debit-l.credit amount FROM journal_lines l JOIN journals j ON j.id=l.journal_id JOIN accounts a ON a.code=l.account_code LEFT JOIN projects pr ON pr.id=l.project_id WHERE ${LIVE} AND a.type='expense' AND a.code<>? AND j.date BETWEEN ? AND ? ORDER BY j.date, j.id`, getSet('acc_cogs'), f, t).map(r => Object.assign(r, { amount: r2(r.amount) })) }; });
rp('a_sup_points', 'acc', 'نقاط المجهزين', 'purchases', ['range'], q => { const g = grp(invQ(q, P), r => r.party_id, r => ({ party: r.party }), ['tiqd']), rt = grp(invQ(q, PR), r => r.party, r => ({ party: r.party }), ['tiqd']);
  const rows = g.map(r => { const ret = (rt.find(x => x.party === r.party) || {}).tiqd || 0; return { party: r.party, n: r.n, total: r.tiqd, returns: ret, net: r2(r.tiqd - ret), points: Math.round((r.tiqd - ret) / 100000) }; }).sort((a, b) => b.net - a.net);
  rows.forEach((r, i) => r.rank = i + 1);
  return { cols: [['rank', 'الترتيب', 'x'], ['party', 'المجهّز', 't'], ['n', 'عدد الفواتير', 'q'], ['total', 'المشتريات', 'n'], ['returns', 'المرتجع', 'n'], ['net', 'الصافي', 'n'], ['points', 'النقاط (لكل 100 ألف)', 'q']], rows }; });
const mtypes = (q, type) => { const [f, t] = rng(q); return { cols: [['mtype', 'نوع الحركة', 't'], ['n', 'عدد السندات', 'q'], ['iqd', 'المبلغ (د.ع)', 'n']],
  rows: all("SELECT COALESCE(NULLIF(mtype,''),'غير محدد') mtype, COUNT(*) n, SUM(amount*rate) iqd FROM vouchers WHERE status='posted' AND type=? AND date BETWEEN ? AND ? GROUP BY 1 ORDER BY iqd DESC", type, f, t).map(r => Object.assign(r, { iqd: r2(r.iqd) })) }; };
rp('a_exp_types', 'acc', 'أنواع حركة المصاريف', 'gl', ['range'], q => mtypes(q, 'payment'));
rp('a_rev_types', 'acc', 'أنواع حركة الإيرادات', 'gl', ['range'], q => mtypes(q, 'receipt'));

/* ===== تقارير الأرباح ===== */
const SL = () => ['sale', 'sale_return'];
const profLines = q => lineQ(q, SL()).map(r => { const s = r.type === 'sale_return' ? -1 : 1; return Object.assign(r, { net: r2(s * r.net), gross: r2(s * r.gross), cost: r2(s * r.cost), qty: s * r.qty }); }).map(r => Object.assign(r, { profit: r2(r.net - r.cost) }));
const margin = r => Object.assign(r, { profit: r2(r.net - r.cost), margin: r.net ? Math.round((r.net - r.cost) / r.net * 1000) / 10 : null });
const profCols = first => first.concat([['net', 'صافي المبيعات', 'n'], ['cost', 'الكلفة', 'n'], ['profit', 'الربح', 'n'], ['margin', 'الهامش', 'p']]);
rp('pr_inv', 'profit', 'تقرير أرباح فواتير', 'reports', ['range', 'party'], q => ({ cols: profCols([['no', 'الفاتورة', 't'], ['date', 'التاريخ', 'd'], ['party', 'العميل', 't']]), rows: grp(profLines(q), r => r.inv_id, r => ({ id: r.inv_id, no: r.no, date: r.date, party: r.party }), ['net', 'cost']).map(margin), link: 'invoice' }));
rp('pr_cust', 'profit', 'تقرير أرباح عملاء', 'reports', ['range'], q => ({ cols: profCols([['party', 'العميل', 't']]), rows: grp(profLines(q), r => r.party, r => ({ party: r.party }), ['net', 'cost']).map(margin).sort((a, b) => b.profit - a.profit) }));
rp('pr_grp', 'profit', 'تقرير أرباح مجموعات', 'reports', ['range'], q => ({ cols: profCols([['category', 'المجموعة / الفئة', 't'], ['qty', 'الكمية', 'q']]), rows: grp(profLines(q), r => r.category, r => ({ category: r.category }), ['qty', 'net', 'cost']).map(margin).sort((a, b) => b.profit - a.profit) }));
rp('pr_items', 'profit', 'تقرير أرباح مواد', 'reports', ['range', 'category'], q => ({ cols: profCols([['item', 'المادة', 't'], ['qty', 'الكمية', 'q']]).map(c => c[0] === 'net' ? ['gross', 'المبيعات', 'n'] : c),
  rows: grp(profLines(q), r => r.item_id || r.item, r => ({ item: r.item }), ['qty', 'gross', 'cost']).map(r => Object.assign(r, { profit: r2(r.gross - r.cost), margin: r.gross ? Math.round((r.gross - r.cost) / r.gross * 1000) / 10 : null })).sort((a, b) => b.profit - a.profit) }));
rp('pr_cc_exp', 'profit', 'تقرير أرباح مراكز الكلف (مجموعات – مصاريف)', 'reports', ['range'], q => { const [f, t] = rng(q);
  const rows = all(`SELECT pr.code, pr.name, SUM(CASE WHEN a.type='revenue' THEN l.credit-l.debit ELSE 0 END) revenue, SUM(CASE WHEN a.type='expense' AND l.account_code=? THEN l.debit-l.credit ELSE 0 END) materials,
      SUM(CASE WHEN a.type='expense' AND l.account_code<>? THEN l.debit-l.credit ELSE 0 END) expenses FROM journal_lines l JOIN journals j ON j.id=l.journal_id JOIN accounts a ON a.code=l.account_code JOIN projects pr ON pr.id=l.project_id
      WHERE ${LIVE} AND j.date BETWEEN ? AND ? GROUP BY pr.id ORDER BY pr.code`, getSet('acc_cogs'), getSet('acc_cogs'), f, t).map(r => ({ code: r.code, name: r.name, revenue: r2(r.revenue), materials: r2(r.materials), expenses: r2(r.expenses), profit: r2(r.revenue - r.materials - r.expenses) }));
  return { cols: [['code', 'الرمز', 't'], ['name', 'مركز الكلفة / المشروع', 't'], ['revenue', 'الإيرادات', 'n'], ['materials', 'كلفة المواد', 'n'], ['expenses', 'المصاريف', 'n'], ['profit', 'الربح', 'n']], rows }; });
rp('pr_cc_items', 'profit', 'تقرير أرباح مراكز الكلف (منتجات – نوع حركة)', 'reports', ['range'], q => ({ cols: profCols([['project', 'مركز الكلفة', 't'], ['item', 'المنتج', 't'], ['qty', 'الكمية', 'q']]),
  rows: grp(profLines(q).filter(r => r.project_id), r => r.project_id + '|' + (r.item_id || r.item), r => ({ project: r.project, item: r.item }), ['qty', 'net', 'cost']).map(margin) }));
rp('pr_cc_inv', 'profit', 'تقرير أرباح مراكز الكلف (فواتير – نوع حركة)', 'reports', ['range'], q => ({ cols: profCols([['project', 'مركز الكلفة', 't'], ['no', 'الفاتورة', 't'], ['date', 'التاريخ', 'd']]),
  rows: grp(profLines(q).filter(r => r.project_id), r => r.inv_id, r => ({ id: r.inv_id, project: r.project, no: r.no, date: r.date }), ['net', 'cost']).map(margin), link: 'invoice' }));
const monthly = (f, t) => all(`SELECT substr(j.date,1,7) m, SUM(CASE WHEN a.type='revenue' THEN l.credit-l.debit ELSE 0 END) rev, SUM(CASE WHEN a.type='expense' THEN l.debit-l.credit ELSE 0 END) exp
  FROM journal_lines l JOIN journals j ON j.id=l.journal_id JOIN accounts a ON a.code=l.account_code WHERE ${LIVE} AND j.date BETWEEN ? AND ? GROUP BY m ORDER BY m`, f, t).map(r => ({ m: r.m, rev: r2(r.rev), exp: r2(r.exp), net: r2(r.rev - r.exp) }));
rp('pr_budget', 'profit', 'تقرير الموازنة', 'reports', ['range'], q => { const [f, t] = q.from ? rng(q) : [today().slice(0, 4) + '-01-01', today()];
  return { cols: [['m', 'الشهر', 't'], ['rev', 'الإيرادات', 'n'], ['exp', 'المصروفات', 'n'], ['net', 'الصافي', 'n']], rows: monthly(f, t), chart: { label: 'm', value: 'net' } }; });
rp('pr_partners', 'profit', 'توزيع أرباح الشركاء', 'reports', ['range'], q => { const inc = REPORTS.income({ from: q.from || today().slice(0, 4) + '-01-01', to: q.to || today() });
  const ps = all('SELECT * FROM partners WHERE active=1 ORDER BY id'); if (!ps.length) throw new Bad('أضف الشركاء ونسبهم من الإعدادات ← إضافة شركاء');
  return { title: 'توزيع أرباح الشركاء — صافي الربح ' + Math.round(inc.net).toLocaleString('en-US'), cols: [['name', 'الشريك', 't'], ['share', 'النسبة', 'p'], ['amount', 'حصته من الربح', 'n']], rows: ps.map(p => ({ name: p.name, share: p.share, amount: r2(inc.net * p.share / 100) })) }; });
rp('pr_items_disc', 'profit', 'أرباح مواد ما بعد الخصم', 'reports', ['range', 'category'], q => ({ cols: profCols([['item', 'المادة', 't'], ['qty', 'الكمية', 'q']]), rows: grp(profLines(q), r => r.item_id || r.item, r => ({ item: r.item }), ['qty', 'net', 'cost']).map(margin).sort((a, b) => b.profit - a.profit) }));
rp('pr_net', 'profit', 'تقرير صافي الأرباح', 'reports', ['range'], q => { const f = q.from || today().slice(0, 4) + '-01-01', t = q.to || today(), inc = REPORTS.income({ from: f, to: t }), cogs = (inc.rows.find(a => a.code === getSet('acc_cogs')) || {}).amount || 0;
  const rows = [{ item: 'الإيرادات', amount: inc.revenue }, { item: 'كلفة البضاعة المباعة والمواد', amount: -cogs }, { item: 'مجمل الربح', amount: r2(inc.revenue - cogs), b: 1 }, { item: 'المصاريف الأخرى', amount: -r2(inc.expense - cogs) }, { item: inc.net >= 0 ? 'صافي الربح' : 'صافي الخسارة', amount: inc.net, b: 1 }];
  return { cols: [['item', 'البيان', 't'], ['amount', 'المبلغ (د.ع)', 'x']], rows, nototal: 1 }; });
rp('pr_monthly', 'profit', 'مخطط شهري للأرباح', 'reports', ['range'], q => { const [f, t] = q.from ? rng(q) : [today().slice(0, 4) + '-01-01', today()]; return { cols: [['m', 'الشهر', 't'], ['rev', 'الإيرادات', 'n'], ['exp', 'المصروفات', 'n'], ['net', 'صافي الربح', 'n']], rows: monthly(f, t), chart: { label: 'm', value: 'net' } }; });
rp('pr_daily', 'profit', 'مخطط يومي للأرباح', 'reports', ['range'], q => { const f = q.from || today().slice(0, 7) + '-01', t = q.to || today();
  return { cols: [['date', 'اليوم', 'd'], ['net', 'المبيعات', 'n'], ['cost', 'الكلفة', 'n'], ['profit', 'الربح', 'n']], rows: grp(profLines({ from: f, to: t }), r => r.date, r => ({ date: r.date }), ['net', 'cost']).map(margin), chart: { label: 'date', value: 'profit' } }; });

/* ===== التقرير اليومي للمستخدم والوارد اليومي ===== */
rp('d_user', 'sales', 'تقرير يومي للمستخدم', 'auth', ['day', 'user'], q => { const d = q.day || today(), us = q.user;
  const ex = us ? ' AND created_by=?' : '', ps = us ? [d, us] : [d];
  const inv = all(`SELECT type, pay_type, COUNT(*) n, SUM(total*rate) t, SUM(COALESCE(paid,0)*rate) p FROM invoices WHERE status='posted' AND date=? ${ex} GROUP BY type, pay_type`, ...ps);
  const vs = all(`SELECT type, COUNT(*) n, SUM(amount*rate) t FROM vouchers WHERE status='posted' AND date=? AND (grp IS NULL OR grp NOT LIKE 'inv:%') ${ex} GROUP BY type`, ...ps);
  const T = { sale: 'مبيعات', purchase: 'مشتريات', sale_return: 'مرتجع مبيعات', purchase_return: 'مرتجع مشتريات' }, VT = { receipt: 'سندات قبض', payment: 'سندات صرف', transfer: 'سندات' };
  const rows = inv.map(r => ({ item: T[r.type] + ' – ' + (PT_AR[r.pay_type] || ''), n: r.n, total: r2(r.t), cash: r2(['sale', 'purchase_return'].includes(r.type) ? r.p : -r.p) }))
    .concat(vs.map(r => ({ item: VT[r.type], n: r.n, total: r2(r.t), cash: r.type === 'receipt' ? r2(r.t) : r.type === 'payment' ? -r2(r.t) : 0 })));
  return { title: 'التقرير اليومي ' + (us ? 'للمستخدم ' + us : 'لكل المستخدمين') + ' — ' + d, cols: [['item', 'البيان', 't'], ['n', 'العدد', 'q'], ['total', 'المبلغ', 'n'], ['cash', 'أثره على الصندوق', 'n']], rows }; });
rp('d_in', 'sales', 'الوارد اليومي', 'sales', ['day'], q => { const d = q.day || today();
  return { title: 'الوارد اليومي — ' + d, cols: [['no', 'السند', 't'], ['receipt_no', 'رقم الوصل', 't'], ['party', 'من', 't'], ['box', 'إلى الصندوق', 't'], ['mtype', 'نوع الحركة', 't'], ['memo', 'البيان', 't'], ['iqd', 'المبلغ (د.ع)', 'n'], ['usd', 'بالدولار', 'u'], ['created_by', 'المستخدم', 't']],
    rows: all("SELECT v.id, v.no, v.receipt_no, COALESCE(p.name, a.name) party, c.name box, v.mtype, v.memo, v.amount*v.rate iqd, CASE WHEN v.currency='USD' THEN v.amount END usd, v.created_by FROM vouchers v LEFT JOIN parties p ON p.id=v.party_id LEFT JOIN accounts a ON a.code=v.counter_account LEFT JOIN accounts c ON c.code=v.cash_account WHERE v.status='posted' AND v.type='receipt' AND v.date=? ORDER BY v.id", d).map(r => Object.assign(r, { iqd: r2(r.iqd) })), link: 'voucher' }; });

route('GET', '/api/rpt', 'auth', (req, u) => Object.values(RP).filter(r => r.perm === 'auth' || (r.perm === 'admin' ? u.role === 'admin' : can(u, r.perm))).map(r => ({ key: r.key, tab: r.tab, t: r.t, params: r.params })));
route('GET', '/api/rpt/:key', 'auth', (req, u, url, p) => {
  const r = RP[p.key]; if (!r) throw new Bad('تقرير غير معروف', 404); if (r.perm !== 'auth') need(u, r.perm);
  const q = Object.fromEntries(url.searchParams);
  if (r.key === 'd_user' && u.role !== 'admin' && !can(u, 'reports')) q.user = u.username;
  for (const k of ['from', 'to', 'day']) if (q[k] && !/^\d{4}-\d{2}-\d{2}$/.test(q[k])) throw new Bad('التاريخ غير صحيح');
  const out = r.fn(q); return Object.assign({ key: r.key, title: r.t }, out, out.title ? { title: out.title } : {});
});

/* النسخ الاحتياطي */
function backup(tag) {
  const f = path.join(BACKUPS, `accounting-${new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)}${tag ? '-' + tag : ''}.db`);
  db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
  const files = fs.readdirSync(BACKUPS).filter(x => x.endsWith('.db')).sort();
  while (files.length > 60) fs.unlinkSync(path.join(BACKUPS, files.shift()));
  if (getSet('backup_dir')) try { fs.copyFileSync(f, path.join(getSet('backup_dir'), path.basename(f))); } catch (_) {}
  return f;
}
route('POST', '/api/backup', 'admin', (req, u) => { const f = backup('manual'); audit(u, 'backup', 'system', path.basename(f)); return { ok: true, file: path.basename(f) }; });
route('GET', '/api/backups', 'admin', () => fs.readdirSync(BACKUPS).filter(x => x.endsWith('.db')).sort().reverse().map(f => ({ file: f, size: fs.statSync(path.join(BACKUPS, f)).size })));
setInterval(() => { const d = today(); if (getSet('last_backup') !== d) { try { backup('auto'); setSet('last_backup', d); } catch (e) { console.error('backup failed', e.message); } } }, 30 * 60e3).unref();

/* الملفات الثابتة */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const PUB = path.join(ROOT, 'public');
function serveStatic(res, p) {
  const f = path.normalize(path.join(PUB, p === '/' ? 'index.html' : p));
  if (f !== PUB && !f.startsWith(PUB + path.sep)) return send(res, 403, {});
  fs.readFile(f, (e, buf) => {
    if (e) return send(res, 404, { error: 'not_found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(buf);
  });
}
const server = http.createServer(async (req, res) => {
  try {
    // عنوان مشوّه (مثل %E0%A4%A) كان يرمي استثناءً خارج try فيوقف البرنامج كله — يُرد عليه بـ 400
    let url, p;
    try { url = new URL(req.url, 'http://x'); p = decodeURIComponent(url.pathname); } catch (_) { return send(res, 400, { error: 'bad_url' }); }
    if (p.includes('\0')) return send(res, 400, { error: 'bad_url' });
    if (p.startsWith('/api/')) {
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = r.re.exec(p); if (!m) continue;
        const params = {}; r.keys.forEach((k, i) => params[k] = m[i + 1]);
        let u = null;
        if (r.perm) { u = authUser(req); if (!u) return send(res, 401, { error: 'unauthorized', message: 'انتهت الجلسة — سجّل الدخول مجدداً' }); need(u, r.perm); }
        const out = await r.handler(req, u, url, params);
        if (out && out.__raw) { res.writeHead(200, { 'Content-Type': out.type, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'" }); return res.end(out.__raw); }
        return send(res, 200, out === undefined ? { ok: true } : out);
      }
      return send(res, 404, { error: 'not_found' });
    }
    if (req.method !== 'GET') return send(res, 405, {});
    return serveStatic(res, p);
  } catch (e) {
    if (e instanceof Bad) return send(res, e.status, { error: 'bad', message: e.message });
    // أخطاء قيود قاعدة البيانات: رسالة مفهومة بدل نص SQL
    const msg = String(e && e.message || '');
    if (/UNIQUE constraint failed/i.test(msg)) return send(res, 409, { error: 'duplicate', message: 'القيمة مستخدمة مسبقاً (رمز أو اسم مكرر)' });
    if (/FOREIGN KEY constraint failed/i.test(msg)) return send(res, 409, { error: 'in_use', message: 'لا يمكن تنفيذ العملية: السجل مرتبط بسجلات أخرى' });
    console.error(req.method, String(req.url || '').split('?')[0], e);
    // التفاصيل الداخلية (SQL، المسارات) تُسجَّل في سجل الخادم ولا تُرسل للمتصفح
    if (res.headersSent) return res.end();
    return send(res, 500, { error: 'server_error', message: 'حدث خطأ في الخادم — حاول مجدداً أو راجع مدير النظام' });
  }
});
process.on('unhandledRejection', e => console.error('unhandled rejection:', e));
if (require.main === module) {
  server.listen(config.port, '0.0.0.0', () => {
    const os = require('os');
    console.log('\n ALTAKA-ALWATANIYAH — برنامج الحسابات');
    console.log(' يعمل على: http://localhost:' + config.port);
    Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).forEach(i => console.log(' في الشبكة: http://' + i.address + ':' + config.port));
    console.log(' البيانات: ' + DATA + '\n');
  });
}
module.exports = { server, db, REPORTS };
