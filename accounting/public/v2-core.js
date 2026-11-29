'use strict';
/* =====================================================================
 * واجهة v2 — الشاشة الرئيسية بالمربعات، القوائم المنبثقة، النوافذ، اختصارات المفاتيح
 * ===================================================================== */
window.V2 = {};
/* أيقونات خطية بسيطة */
const ICONS = {
  sales: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 7H6"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  report: '<path d="M9 2h6a1 1 0 0 1 1 1v2H8V3a1 1 0 0 1 1-1z"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M8 12h8M8 16h5"/>',
  wallet: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20"/><circle cx="16" cy="15" r="1.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  move: '<path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M22 20a7 7 0 0 0-4-6.3"/>',
  badge: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M8 17a4 4 0 0 1 8 0"/>',
  power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/>',
  invoice: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h8M9 17h6"/>',
  ret: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  day: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  cashin: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M8 13l4 4 4-4"/>',
  cashout: '<circle cx="12" cy="12" r="9"/><path d="M12 17V7M8 11l4-4 4 4"/>',
  swap: '<path d="M7 3v18M3 7l4-4 4 4M17 21V3M13 17l4 4 4-4"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  pie: '<path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5V21h16"/>',
  tag: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/>',
  check: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 12l3 3 5-6"/>',
  warn: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>',
  layers: '<path d="M12 2l10 5-10 5L2 7z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L21 2M17 6l3 3M15 8l2 2"/>',
  dollar: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c0-1.4-1.3-2.5-3-2.5s-3 1-3 2.3 1.3 2 3 2.4 3 1.1 3 2.5-1.3 2.3-3 2.3-3-1.1-3-2.5M12 5.5v1.5M12 17v1.5"/>',
  db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  money: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h8"/>'
};
const ic = (n, s) => `<svg viewBox="0 0 24 24" width="${s || 26}" height="${s || 26}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ICONS.grid}</svg>`;
window.logoUrl = () => set('company_logo_v') ? '/api/logo?v=' + set('company_logo_v') : '';
const ok2 = p => !p || (p === 'admin' ? isAdmin() : P(p));
const setOn = k => set(k) === '1';

/* رجوع: الصفحة السابقة داخل البرنامج، وإلا الشاشة الرئيسية */
window.goBack = () => { if (Number(sessionStorage.getItem('acc.nav') || 0) > 0) history.back(); else go('#/'); };
window.addEventListener('hashchange', () => { const pe = document.getElementById('pe'); if (pe) pe.remove(); const n = Number(sessionStorage.getItem('acc.nav') || 0) + 1; sessionStorage.setItem('acc.nav', n); document.body.classList.toggle('at-home', (location.hash || '#/') === '#/'); });

/* ---------- الشاشة الرئيسية ---------- */
const HOME_TILES = [
  ['sales', 'المبيعات', 'sales', () => menuSales()],
  ['cart', 'المشتريات', 'purchases', () => menuPurchases()],
  ['grid', 'الحسابات', null, () => menuAccounts()],
  ['report', 'التقارير', null, () => go('#/reports')],
  ['wallet', 'الأقساط والمتأخرين', 'sales', () => go('#/installments')],
  ['gear', 'إعدادات متقدمة', 'admin', () => go('#/sys')],
  ['move', 'النقل المخزني', 'store', () => menuTransfer()],
  ['user', 'العملاء', 'sales', () => go('#/customer')],
  ['box', 'المواد', 'store', () => menuItems()],
  ['users', 'المستخدمين', 'admin', () => go('#/users2')],
  ['badge', 'الموظفين', 'gl', () => menuEmployees()],
  ['power', 'إغلاق النظام', null, () => logout(), 'exit']
];
let clockT = null;
function pgHome() {
  setTitle('الشاشة الرئيسية'); document.body.classList.add('at-home');
  const logo = logoUrl();
  $('#view').innerHTML = `<div class="home">
    <div class="hero"><div class="quick">
      <button title="بحث عام" onclick="$('#gsQ').focus()">${ic('search', 18)}</button><button title="سعر صرف الدولار" onclick="rateDlg()">${ic('dollar', 18)}</button><button title="كلمة المرور" onclick="go('#/password')">${ic('key', 18)}</button>
      <button title="دليل الحسابات" onclick="go('#/accounts')" ${P('gl') ? '' : 'disabled'}>${ic('book', 18)}</button><button title="القيود اليومية" onclick="go('#/journals')" ${P('gl') ? '' : 'disabled'}>${ic('list', 18)}</button><button title="لوحة القيادة" onclick="go('#/dash')" ${P('reports.sales') ? '' : 'disabled'}>${ic('pie', 18)}</button>
      <button title="نسخة احتياطية" onclick="backupNow()" ${isAdmin() ? '' : 'disabled'}>${ic('db', 18)}</button><button title="عروض الأسعار" onclick="go('#/quotes')" ${P('sales') ? '' : 'disabled'}>${ic('tag', 18)}</button><button title="المشاريع ومراكز الكلفة" onclick="go('#/projects')" ${P('projects') ? '' : 'disabled'}>${ic('layers', 18)}</button></div>
      ${logo ? `<img src="${esc(logo)}" alt="">` : `<svg viewBox="0 0 64 64" width="110" height="110"><rect width="64" height="64" rx="14" fill="#0f3d2e"/><circle cx="32" cy="26" r="10" fill="#8cc63f"/><path d="M14 50h36M18 42h28" stroke="#8cc63f" stroke-width="4" stroke-linecap="round"/></svg>`}
      <div class="nm"><b>${esc(set('company_ar') || 'برنامج الحسابات')}</b><small>${esc(set('company_activity') || 'برنامج الحسابات المتكامل')}</small></div></div>
    <div class="tiles">${HOME_TILES.map((t, i) => `<button class="tile ${t[4] || ''} ${ok2(t[2]) ? '' : 'off'}" data-i="${i}"><span>${t[1]}</span>${ic(t[0], 24)}</button>`).join('')}</div>
    <div class="homefoot"><div class="clock"><b id="hClock"></b><div id="hDate"></div><span>${esc(M.user.name)}</span></div><div class="mut" style="font-size:13px">${esc(M.user.roleName || '')}${M.user.job ? ' · ' + esc(M.user.job) : ''}</div></div></div>`;
  $$('.tile').forEach(b => b.onclick = () => { const t = HOME_TILES[b.dataset.i]; if (!ok2(t[2])) return toast('ليست لديك صلاحية لهذا القسم'); t[3](); });
  const tick = () => { const e = $('#hClock'); if (!e) return clearInterval(clockT); const d = new Date(); e.textContent = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }); $('#hDate').textContent = d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }); };
  clearInterval(clockT); tick(); clockT = setInterval(tick, 15000);
  refreshBell();
}
window.pgHome = pgHome;
V2.dash = () => pgDash();
window.backupNow = async () => { try { const r = await post('/api/backup'); toast('تمت النسخة الاحتياطية: ' + r.file); } catch (e) { toast(e.message); } };
window.rateDlg = () => { dlg(`<h3>سعر صرف الدولار</h3><div class="f"><label>دولار واحد = (دينار)</label><input id="rtV" dir="ltr" inputmode="decimal" value="${esc(set('usd_rate'))}" ${isAdmin() ? '' : 'disabled'}></div>
  <div class="row" style="margin-top:12px">${isAdmin() ? '<button class="btn pri" id="rtS">حفظ</button>' : '<span class="mut">تعديل السعر لمدير النظام</span>'}<button class="btn" onclick="closeDlg()">إغلاق</button></div>`);
  if ($('#rtS')) $('#rtS').onclick = async () => { try { await post('/api/settings', { usd_rate: $('#rtV').value }); await loadMeta(); closeDlg(); toast('حُفظ سعر الصرف'); } catch (e) { toast(e.message); } }; };
async function refreshBell() { try { const m = await api('/api/meta'); M.alerts = m.alerts; } catch (_) {} const n = (M.alerts || {}).total || 0; const b = $('#bellN'); if (b) b.textContent = n ? n : ''; }
window.showAlerts = () => { const a = M.alerts || {}; dlg(`<h3>التنبيهات</h3><table>
  <tr class="click" onclick="closeDlg();openReport('m_reorder')"><td>مواد وصلت حد الطلب</td><td class="n"><b>${a.low || 0}</b></td></tr>
  <tr class="click" onclick="closeDlg();go('#/installments')"><td>أقساط مستحقة أو متأخرة</td><td class="n"><b>${a.inst || 0}</b></td></tr>
  <tr class="click" onclick="closeDlg();openReport('m_expiring')"><td>مواد تنتهي صلاحيتها خلال 30 يوماً أو انتهت</td><td class="n"><b>${a.exp || 0}</b></td></tr></table><div class="row" style="margin-top:12px"><button class="btn" onclick="closeDlg()">إغلاق</button></div>`); };

/* ---------- القائمة المنبثقة ---------- */
function popMenu(title, items, opt) {
  opt = opt || {}; closeDlg();
  const o = document.createElement('div'); o.className = 'ov pmo'; o.id = 'dlg';
  const tile = (t, i) => `<button class="pmt ${t.big ? 'big' : ''} ${ok2(t.perm) ? '' : 'off'}" data-i="${i}" style="${t.c ? '--c:' + t.c : ''}">${ic(t.i || 'grid', t.big ? 40 : 26)}<span>${t.t}</span>${t.sub ? `<small>${t.sub}</small>` : ''}</button>`;
  const all = items.concat(opt.more || []);
  o.innerHTML = `<div class="pm" role="dialog" aria-label="${esc(title)}"><div class="pmh"><span>${esc(title)}</span><button onclick="closeDlg()" aria-label="إغلاق">×</button></div>
    <div class="pmgrid">${items.map(tile).join('')}</div>
    ${opt.more && opt.more.some(t => ok2(t.perm)) ? `<div class="pmsub"><h5>${esc(opt.moreTitle || 'أدوات إضافية')}</h5><div class="pmgrid">${opt.more.map((t, i) => ok2(t.perm) ? tile(t, items.length + i) : '').join('')}</div></div>` : ''}
    <button class="pmx" onclick="closeDlg()">خروج</button></div>`;
  o.addEventListener('mousedown', e => { if (e.target === o) closeDlg(); });
  document.body.appendChild(o);
  o.querySelectorAll('.pmt').forEach(b => b.onclick = () => { const t = all[b.dataset.i]; if (!ok2(t.perm)) return toast('ليست لديك صلاحية'); closeDlg(); t.f(); });
  const f = o.querySelector('.pmt:not(.off)'); if (f) f.focus();
}
window.menuSales = () => popMenu('المبيعات', [
  { t: 'فاتورة مبيعات', sub: 'Sales Invoice', i: 'invoice', big: 1, perm: 'sales', f: () => go('#/inv/sale/new') },
  { t: 'تقرير يومي للمستخدم', i: 'report', c: '#c98a12', f: () => openReport('d_user') },
  { t: 'إرجاع مبيعات', i: 'ret', c: '#c0392b', perm: 'sales', f: () => go('#/inv/sale_return/new') },
  { t: 'الوارد اليومي', i: 'cashin', c: '#5b3e1d', f: () => openReport('d_in') }
], { moreTitle: 'سجلات', more: [{ t: 'سجل فواتير البيع', i: 'list', perm: 'sales', f: () => go('#/invlist/sale') }, { t: 'سجل المرتجعات', i: 'list', perm: 'sales', f: () => go('#/invlist/sale_return') }, { t: 'عروض الأسعار', i: 'tag', perm: 'sales', f: () => go('#/quotes') }] });
window.menuPurchases = () => popMenu('المشتريات', [
  { t: 'فاتورة مشتريات', sub: 'Purchase Invoice', i: 'cart', big: 1, perm: 'purchases', f: () => go('#/inv/purchase/new') }
], { moreTitle: 'سجلات', more: [{ t: 'سجل فواتير الشراء', i: 'list', perm: 'purchases', f: () => go('#/invlist/purchase') }, { t: 'مرتجع مشتريات', i: 'ret', perm: 'purchases', f: () => go('#/inv/purchase_return/new') }, { t: 'الموردون', i: 'users', perm: 'purchases', f: () => go('#/parties/supplier') }] });
window.menuAccounts = () => popMenu('الحسابات', [
  { t: 'كشف حساب', i: 'report', c: '#c98a12', perm: 'reports.sales', f: () => go('#/stmt') },
  { t: 'سند قبض', i: 'cashin', c: '#2d6a0f', perm: 'gl', f: () => go('#/vch/receipt/new') },
  { t: 'سند صرف', i: 'cashout', c: '#c0392b', perm: 'gl', f: () => go('#/vch/payment/new') },
  { t: 'سند', i: 'swap', c: '#1f6fb2', perm: 'gl', f: () => go('#/vch/transfer/new') },
  { t: 'أرصدة العملاء', i: 'pie', c: '#2d6a0f', perm: 'reports.sales', f: () => go('#/balances') },
  { t: 'إضافة حساب', i: 'plus', perm: null, f: () => addAccountDlg() }
], { moreTitle: 'أدوات المحاسب', more: [{ t: 'دليل الحسابات', i: 'book', perm: 'gl', f: () => go('#/accounts') }, { t: 'القيود اليومية', i: 'list', perm: 'gl', f: () => go('#/journals') }, { t: 'قيد يدوي', i: 'edit', perm: 'gl', f: () => go('#/journal/new') },
  { t: 'سجل السندات', i: 'list', perm: 'gl', f: () => go('#/vchlist') }, { t: 'أرصدة الصناديق', i: 'money', perm: 'reports', f: () => go('#/r/cash') }, { t: 'المشاريع ومراكز الكلفة', i: 'layers', perm: 'projects', f: () => go('#/projects') }] });
window.menuTransfer = () => popMenu('النقل المخزني', [
  { t: 'نقل بين المخازن', i: 'move', big: 1, perm: 'store', f: () => go('#/stockdoc/new/transfer') },
  { t: 'صرف مواد لمشروع', i: 'cashout', perm: 'store', f: () => go('#/stockdoc/new/issue') },
  { t: 'إرجاع من مشروع', i: 'ret', perm: 'store', f: () => go('#/stockdoc/new/return') },
  { t: 'سجل حركات المخزن', i: 'list', perm: 'store', f: () => go('#/stock') }
]);
window.menuItems = () => popMenu('المواد', [
  { t: 'إضافة مادة', i: 'plus', c: '#2d6a0f', perm: 'store', f: () => go('#/item/new') },
  { t: 'إدارة أسعار المواد', i: 'tag', c: '#c98a12', perm: 'store', f: () => go('#/prices') },
  { t: 'التصحيح المخزني', i: 'check', c: '#1f6fb2', perm: 'store', f: () => go('#/stockdoc/new/adjust') },
  { t: 'جرد وتعديل المخازن', i: 'layers', c: '#1f6fb2', perm: 'store', f: () => go('#/count') },
  { t: 'خسائر المواد', i: 'warn', c: '#c0392b', perm: 'store', f: () => go('#/stockdoc/new/loss') },
  { t: 'الاكسباير', i: 'clock', c: '#c0392b', perm: 'reports.store', f: () => openReport('m_expiring') },
  { t: 'قائمة العروض', i: 'tag', c: '#7a3db8', perm: 'sales', f: () => go('#/quotes') },
  { t: 'أرصدة المواد الحالية', i: 'pie', c: '#c0392b', perm: 'reports.store', f: () => countDlg() },
  { t: 'الأرصدة الأولية للمواد', i: 'db', c: '#2d6a0f', perm: 'store', f: () => go('#/stockdoc/new/opening') },
  { t: 'تعديلات الجرد المخزني', i: 'edit', c: '#7a3db8', perm: 'reports.store', f: () => openReport('s_adj') },
  { t: 'أرباح المواد', i: 'heart', c: '#c0392b', perm: 'reports', f: () => openReport('pr_items') },
  { t: 'قائمة المواد', i: 'list', perm: 'store', f: () => go('#/items') },
  { t: 'المخازن', i: 'box', perm: 'store', f: () => go('#/warehouses') }
]);
window.menuEmployees = () => popMenu('الموظفين', [
  { t: 'حساب رواتب الموظفين', i: 'money', c: '#2d6a0f', perm: 'gl', f: () => go('#/payroll') },
  { t: 'المبالغ المضافة', i: 'plus', c: '#c0392b', perm: 'gl', f: () => go('#/empadds') },
  { t: 'بيانات الموظفين', i: 'badge', c: '#c98a12', perm: 'gl', f: () => go('#/employees') },
  { t: 'الحضور والانصراف', i: 'clock', c: '#1f6fb2', perm: 'gl', f: () => go('#/attendance') }
]);

/* ---------- اختيار حساب بالبحث (زبائن، موردون، موظفون، حسابات الأستاذ) ---------- */
const PKN = { customer: 'زبون', supplier: 'مورد', both: 'زبون ومورد', employee: 'موظف', other: 'جهة' };
function refName(ref) {
  const s = String(ref || ''); if (s.startsWith('p:')) { const p = M.parties.find(x => x.id == s.slice(2)); return p ? p.name : ''; }
  if (s.startsWith('a:')) { const a = M.accounts.find(x => x.code === s.slice(2)); return a ? a.code + ' – ' + a.name : ''; } return '';
}
/* opt: kinds (أنواع الجهات), accounts (true = حسابات الأستاذ التفصيلية، أو دالة تصفية), onPick */
function picker(el, opt) {
  opt = opt || {}; if (!el) return;
  const wrap = document.createElement('div'); wrap.className = 'pick'; el.parentNode.insertBefore(wrap, el); wrap.appendChild(el);
  el.autocomplete = 'off'; el.placeholder = el.placeholder || 'اكتب للبحث…';
  const list = document.createElement('div'); list.className = 'pl hidden'; wrap.appendChild(list);
  const src = () => {
    const ps = M.parties.filter(p => p.active && (!opt.kinds || opt.kinds.includes(p.kind))).map(p => ({ v: 'p:' + p.id, t: p.name, s: (PKN[p.kind] || '') + (p.phone ? ' · ' + p.phone : ''), k: p.name + ' ' + (p.phone || '') + ' ' + (p.barcode || '') }));
    const ac = opt.accounts ? M.accounts.filter(a => a.active && !a.is_group && (typeof opt.accounts !== 'function' || opt.accounts(a))).map(a => ({ v: 'a:' + a.code, t: a.code + ' – ' + a.name, s: 'حساب', k: a.code + ' ' + a.name })) : [];
    return ps.concat(ac);
  };
  let items = [], idx = -1;
  const show = () => { const q = el.value.trim(); items = src().filter(x => !q || x.k.includes(q)).slice(0, 60); idx = items.length ? 0 : -1;
    list.innerHTML = items.map((x, i) => `<div data-i="${i}" class="${i === idx ? 'on' : ''}">${esc(x.t)}<small>${esc(x.s)}</small></div>`).join('') || '<div class="mut">لا نتائج</div>'; list.classList.remove('hidden'); };
  const pick = x => { el.value = x.t; el.dataset.v = x.v; list.classList.add('hidden'); opt.onPick && opt.onPick(x.v); };
  el.addEventListener('focus', show); el.addEventListener('input', () => { el.dataset.v = ''; show(); });
  el.addEventListener('keydown', e => {
    if (list.classList.contains('hidden')) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(0, Math.min(items.length - 1, idx + (e.key === 'ArrowDown' ? 1 : -1))); list.querySelectorAll('div').forEach((d, i) => d.classList.toggle('on', i === idx)); const on = list.querySelector('.on'); on && on.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && idx >= 0 && items[idx]) { e.preventDefault(); pick(items[idx]); }
    else if (e.key === 'Escape') { list.classList.add('hidden'); e.stopPropagation(); }
  });
  list.addEventListener('mousedown', e => { const d = e.target.closest('[data-i]'); if (d) { e.preventDefault(); pick(items[d.dataset.i]); } });
  el.addEventListener('blur', () => setTimeout(() => { list.classList.add('hidden'); if (!el.dataset.v) el.value = ''; }, 150));
  el.setRef = v => { el.dataset.v = v || ''; el.value = refName(v); };
  if (el.dataset.v) el.value = refName(el.dataset.v);
}
window.picker = picker;

/* ---------- اختصارات المفاتيح للنوافذ: F1 حفظ، F2 طباعة، F3 حذف، F4 جديد، F5 بحث، Esc خروج ---------- */
let KEYS = null;
/* الاختصارات تخص النافذة التي سجّلتها فقط (تُهمل بعد الانتقال لنافذة أخرى) */
window.setKeys = k => { KEYS = Object.assign({ _h: location.hash }, k); };
document.addEventListener('keydown', e => {
  if (!KEYS || KEYS._h !== location.hash || $('#dlg') || $('#pe')) return;
  const map = { F1: 'save', F2: 'print', F3: 'del', F4: 'new', F5: 'search', F6: 'item', F8: 'pay' };
  const a = map[e.key]; if (a && KEYS[a]) { e.preventDefault(); KEYS[a](); }
  else if (e.key === 'Escape' && KEYS.exit && !e.target.closest('.pick')) { e.preventDefault(); KEYS.exit(); }
});
/* أزرار شريط المفاتيح أسفل النافذة */
const fk = (id, label, key, cls, dis) => `<button class="fk ${cls || ''}" id="${id}" ${dis ? 'disabled' : ''}>${label}${key ? ` <small>${key}</small>` : ''}</button>`;
window.fk = fk;
/* نافذة تأكيد بسيطة */
window.confirmDlg = (title, msg, yes) => new Promise(res => { dlg(`<h3>${esc(title)}</h3><p>${msg}</p><div class="row" style="margin-top:12px"><button class="btn pri" id="cfY">${esc(yes || 'نعم')}</button><button class="btn" id="cfN">إلغاء</button></div>`);
  $('#cfY').onclick = () => { closeDlg(); res(true); }; $('#cfN').onclick = () => { closeDlg(); res(false); }; $('#cfY').focus(); });
/* واتساب: رقم عراقي محلي يتحول إلى دولي */
window.waLink = (phone, text) => { let p = String(phone || '').replace(/\D/g, ''); if (!p) return null; if (p.startsWith('0')) p = (set('wa_cc') || '964') + p.slice(1); return 'https://wa.me/' + p + '?text=' + encodeURIComponent(text || ''); };
const fmtD = d => d ? String(d).replace(/-/g, '/') : '';
window.fmtD = fmtD;
