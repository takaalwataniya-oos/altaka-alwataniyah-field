'use strict';
/* =====================================================================
 * مركز التقارير: تبويبات المبيعات، المشتريات، المواد، الحسابات، الأرباح، الخاصة
 * ===================================================================== */
const RTABS = [['sales', 'تقارير المبيعات'], ['purch', 'تقارير المشتريات'], ['items', 'تقارير المواد'], ['acc', 'تقارير الحسابات'], ['profit', 'تقارير الأرباح'], ['special', 'تقارير خاصة']];
const RCOL = ['#1c2b25', '#1f5fa8', '#2d6a0f', '#c0392b', '#c98a12', '#7a3db8'];
const SPECIAL = [['#/r/trial', 'ميزان المراجعة', 'reports'], ['#/r/income', 'قائمة الدخل', 'reports'], ['#/r/balance', 'الميزانية العمومية', 'reports'], ['#/r/cash', 'أرصدة الصناديق والمصارف', 'reports'],
  ['#/r/projects', 'تكاليف وأرباح المشاريع', 'reports.sales'], ['#/r/inventory', 'أرصدة المخزون بالكلفة', 'reports.store'], ['#/r/itemcard', 'بطاقة مادة', 'reports.store'], ['#/journals', 'القيود اليومية', 'gl'], ['#/accounts', 'دليل الحسابات', 'gl'], ['#/dash', 'لوحة القيادة', 'reports.sales'], ['#/r/audit', 'سجل التدقيق', 'admin']];
let RCAT = null;
const rcat = async () => RCAT || (RCAT = await api('/api/rpt'));
const rRange = () => LS.get('rptRng', { from: today().slice(0, 7) + '-01', to: today() });
window.openReport = (key, extra) => { if (key === 'a_stmt') return go('#/stmt'); LS.set('rptX', extra || {}); go('#/rpt/' + key); };
V2.reports = async tab => {
  setTitle('التقارير'); const cat = await rcat(); tab = tab || LS.get('rptTab', 'sales'); const R = rRange();
  const months = []; for (let i = 0; i < 12; i++) { const d = new Date(today() + 'T00:00:00Z'); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - i); months.push(d.toISOString().slice(0, 7)); }
  $('#view').innerHTML = `<div class="win"><div class="tbar"><div class="fl"><label>الشهر</label><select id="rM"><option value="">—</option>${months.map(m => `<option>${m}</option>`).join('')}<option value="y">السنة الحالية</option></select></div>
    <div class="fl"><label>من تاريخ</label><input type="date" id="rF" value="${R.from}"></div><div class="fl"><label>إلى تاريخ</label><input type="date" id="rT" value="${R.to}"></div><span class="sp" style="flex:1"></span><button class="fk exit" onclick="go('#/')">خروج</button></div>
   <div class="st"><div class="sd">${RTABS.map(([k, t]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div><div class="sc"><div class="rbtns" id="rB"></div></div></div></div>`;
  const draw = t => { LS.set('rptTab', t); $$('.st .sd button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    const list = t === 'special' ? SPECIAL.filter(s => ok2(s[2])).map((s, i) => `<button class="rbtn" style="--c:${RCOL[i % RCOL.length]}" data-h="${s[0]}">${s[1]}</button>`) : cat.filter(r => r.tab === t).map((r, i) => `<button class="rbtn" style="--c:${RCOL[i % RCOL.length]}" data-k="${r.key}">${r.t}</button>`);
    $('#rB').innerHTML = list.join('') || '<p class="mut">لا توجد تقارير متاحة لصلاحياتك في هذا القسم</p>';
    $$('#rB [data-k]').forEach(b => b.onclick = () => { saveR(); b.dataset.k === 'm_stock' ? countDlg() : openReport(b.dataset.k); });
    $$('#rB [data-h]').forEach(b => b.onclick = () => { saveR(); go(b.dataset.h); }); };
  const saveR = () => LS.set('rptRng', { from: $('#rF').value, to: $('#rT').value });
  $('#rM').onchange = e => { const m = e.target.value; if (!m) return; if (m === 'y') { $('#rF').value = today().slice(0, 4) + '-01-01'; $('#rT').value = today(); } else { $('#rF').value = m + '-01'; const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)); $('#rT').value = d.toISOString().slice(0, 10); } saveR(); };
  $('#rF').onchange = saveR; $('#rT').onchange = saveR;
  $$('.st .sd button').forEach(b => b.onclick = () => draw(b.dataset.t)); draw(tab);
  setKeys({ exit: () => go('#/') });
};
/* خيارات الجرد (أرصدة المواد الحالية) */
window.countDlg = () => {
  const modes = [['pack', 'الجرد بوحدات التعبئة'], ['unit', 'الجرد بالوحدة الافتراضية للجرد'], ['cat', 'جرد أصناف (مجموعات)'], ['wh', 'جرد مخازن'], ['full', 'جرد تفصيلي شامل']];
  const prices = [['none', 'بدون سعر'], ['r', 'سعر المفرد'], ['w', 'سعر الجملة'], ['a', 'سعر الوكيل'], ['last', 'آخر سعر شراء'], ['cost', 'سعر الكلفة'], ['avg', 'معدل الكلفة'], ['usd', 'بيع عملة ثانوية ($)']];
  let mode = 'unit';
  dlg(`<h3>جرد حسب</h3><div class="row" style="align-items:flex-start"><div style="flex:1"><h4 style="margin:4px 0">نوع الجرد</h4>${modes.map(([k, t]) => `<button class="rbtn" style="display:block;width:100%;margin-bottom:5px" data-m="${k}">${t}</button>`).join('')}</div>
    <div style="flex:1"><h4 style="margin:4px 0">اختيار السعر</h4>${prices.map(([k, t], i) => `<button class="rbtn" style="display:block;width:100%;margin-bottom:5px;--c:${k === 'usd' ? '#1f6fb2' : '#c0392b'}" data-p="${k}">${t}</button>`).join('')}</div></div>
    <div class="row" style="margin-top:8px"><div class="f"><label>المخزن</label><select id="cdW"><option value="">كل المخازن</option>${whOpts()}</select></div></div><button class="pmx" onclick="closeDlg()">خروج</button>`);
  const mark = () => $$('#dlg [data-m]').forEach(b => b.classList.toggle('inv', b.dataset.m === mode)); mark();
  $$('#dlg [data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; mark(); });
  $$('#dlg [data-p]').forEach(b => b.onclick = () => { const w = $('#cdW').value; closeDlg(); openReport('m_stock', { mode, price: b.dataset.p, warehouse_id: w }); });
};
/* عارض التقرير */
const PARAM_UI = {
  range: () => { const R = rRange(); return `<div class="f s"><label>من</label><input type="date" data-p="from" value="${R.from}"></div><div class="f s"><label>إلى</label><input type="date" data-p="to" value="${R.to}"></div>`; },
  to: () => `<div class="f s"><label>لغاية تاريخ</label><input type="date" data-p="to" value="${rRange().to}"></div>`,
  day: () => `<div class="f s"><label>اليوم</label><input type="date" data-p="day" value="${today()}"></div>`,
  party: () => `<div class="f"><label>الحساب</label><input data-p="party_id" data-pick="1"></div>`,
  rep: () => `<div class="f s"><label>المندوب</label><select data-p="rep_id"><option value="">الكل</option>${M.parties.filter(p => p.kind === 'employee').map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></div>`,
  user: () => `<div class="f s"><label>المستخدم</label><input data-p="user" dir="ltr" placeholder="الكل" ${!isAdmin() && !P('reports') ? `value="${esc(M.user.username)}" disabled` : ''}></div>`,
  item: () => `<div class="f"><label>المادة</label><select data-p="item_id"><option value="">الكل</option>${M.items.map(i => `<option value="${i.id}">${esc(i.name)}</option>`).join('')}</select></div>`,
  'item!': () => `<div class="f"><label>المادة *</label><select data-p="item_id">${M.items.filter(i => i.stock).map(i => `<option value="${i.id}">${esc(i.name)}</option>`).join('')}</select></div>`,
  category: () => `<div class="f s"><label>الفئة</label><input data-p="category" list="catl"><datalist id="catl">${[...new Set(M.items.map(i => i.category).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>`,
  wh: () => `<div class="f s"><label>المخزن</label><select data-p="warehouse_id"><option value="">الكل</option>${whOpts()}</select></div>`,
  price: () => `<div class="f s"><label>السعر</label><select data-p="price">${[['none', 'بدون سعر'], ['r', 'المفرد'], ['w', 'الجملة'], ['a', 'الوكيل'], ['last', 'آخر شراء'], ['cost', 'الكلفة'], ['avg', 'معدل الكلفة'], ['usd', 'بالدولار']].map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>`,
  mode: () => `<div class="f s"><label>نوع الجرد</label><select data-p="mode">${[['unit', 'بالوحدة'], ['pack', 'بالتعبئة'], ['cat', 'أصناف'], ['wh', 'مخازن'], ['full', 'تفصيلي شامل']].map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>`,
  days: () => `<div class="f s"><label>عدد الأيام</label><input data-p="days" type="number" value="30"></div>`,
  amount: () => `<div class="f s"><label>الدين أكبر من</label><input data-p="amount" dir="ltr" value="1000000"></div>`,
  cash: () => `<div class="f"><label>الصندوق</label><select data-p="cash">${accOpts(set('acc_cash_iqd'), a => /^18/.test(a.code))}</select></div>`,
  vtype: () => `<div class="f s"><label>النوع</label><select data-p="vtype"><option value="">الكل</option><option value="receipt">قبض</option><option value="payment">صرف</option><option value="transfer">سند</option></select></div>`,
  pkind: () => `<div class="f s"><label>النوع</label><select data-p="pkind"><option value="customer">زبائن</option><option value="supplier">موردون</option><option value="employee">موظفون</option><option value="all">الكل</option></select></div>`,
  'ref!': () => `<div class="f"><label>الحساب *</label><input data-p="ref" data-pick="2"></div>`,
  special: () => ''
};
V2.rpt = async key => {
  const cat = await rcat(), R = cat.find(r => r.key === key); if (!R) throw new Error('التقرير غير متاح لصلاحياتك');
  setTitle(R.t); const X = LS.get('rptX', {}); LS.del('rptX');
  $('#view').innerHTML = `<div class="win"><div class="tbar">${R.params.map(p => (PARAM_UI[p] || (() => ''))()).join('')}<button class="fk pri" id="rGo">عرض <small>F5</small></button><span style="flex:1"></span>
    <button class="fk" id="rPr">طباعة <small>F2</small></button><button class="fk" id="rCsv">تصدير Excel</button><button class="fk" onclick="go('#/reports')">التقارير</button><button class="fk exit" onclick="go('#/')">خروج</button></div><div class="wb rr" id="rOut"><p class="mut">جارٍ التحميل…</p></div></div>`;
  $$('[data-pick]').forEach(el => picker(el, el.dataset.pick === '2' ? { accounts: true } : { kinds: R.key.startsWith('p_') ? ['supplier', 'both'] : ['customer', 'both'] }));
  Object.entries(X).forEach(([k, v]) => { const el = $(`[data-p="${k}"]`); if (el && v != null) el.value = v; });
  let D = null;
  const load = async () => {
    const q = new URLSearchParams(); $$('[data-p]').forEach(el => { const v = el.dataset.pick ? el.dataset.v : el.value; if (v) q.set(el.dataset.p, el.dataset.pick === '1' ? String(v).slice(2) : v); });
    if (q.get('from') || q.get('to')) LS.set('rptRng', { from: q.get('from') || rRange().from, to: q.get('to') || rRange().to });
    if (R.params.includes('ref!') && !q.get('ref')) return $('#rOut').innerHTML = '<p class="mut">اختر الحساب</p>';
    $('#rOut').innerHTML = '<p class="mut">جارٍ التحميل…</p>';
    try { D = await api('/api/rpt/' + key + '?' + q); } catch (e) { return $('#rOut').innerHTML = `<div class="warnbox">${esc(e.message)}</div>`; }
    if (D.special === 'statement') return go('#/stmt');
    setTitle(D.title || R.t);
    const sums = {}; D.cols.forEach(([k, , t]) => { if ('nqu'.includes(t) && !D.nototal) sums[k] = D.rows.reduce((s, r) => s + (Number(r[k]) || 0), 0); });
    const cell = (r, [k, , t]) => { const v = r[k]; if (v == null || v === '') return '<td></td>'; if (t === 'n') return `<td class="n ${v < 0 ? 'red' : ''}">${iqd(v)}</td>`; if (t === 'u') return `<td class="n">${num(v, 2)}</td>`; if (t === 'q' || t === 'x') return `<td class="n ${v < 0 ? 'red' : ''}">${num(v)}</td>`; if (t === 'p') return `<td class="n">${num(v, 1)}%</td>`; if (t === 'd') return `<td>${fmtD(v)}</td>`; return `<td>${esc(v)}</td>`; };
    let chart = '';
    if (D.chart && D.rows.length) { const vals = D.rows.map(r => Number(r[D.chart.value]) || 0), mx = Math.max(1, ...vals.map(Math.abs));
      chart = `<div class="chart">${D.rows.map((r, i) => `<div class="cb" title="${esc(r[D.chart.label])}: ${num(vals[i])}"><i class="${vals[i] < 0 ? 'neg' : ''}" style="height:${Math.abs(vals[i]) / mx * 150}px"></i>${esc(String(r[D.chart.label]).slice(-5))}</div>`).join('')}</div>`; }
    const link = D.link;
    $('#rOut').innerHTML = `<div class="rh"><h3>${esc(D.title || R.t)}</h3><span class="mut">${D.rows.length} سطر${q.get('from') ? ' · ' + fmtD(q.get('from')) + ' – ' + fmtD(q.get('to')) : ''}</span></div>${chart}
      <div class="tw" style="max-height:62vh"><table id="rTb"><tr>${D.cols.map(([, t, ty]) => `<th class="${'nquxp'.includes(ty) ? 'n' : ''}">${esc(t)}</th>`).join('')}</tr>
      ${D.rows.map((r, i) => `<tr class="${link && r.id ? 'click' : ''} ${r.b ? 'tot' : ''} ${r.sub ? 'mut' : ''}" data-i="${i}">${D.cols.map(c => cell(r, c)).join('')}</tr>`).join('') || `<tr><td colspan=${D.cols.length} class="mut">لا توجد بيانات</td></tr>`}
      ${Object.keys(sums).length && D.rows.length ? `<tr class="tot">${D.cols.map(([k, , t], i) => k in sums ? (t === 'u' ? `<td class="n">${num(sums[k], 2)}</td>` : `<td class="n">${t === 'n' ? iqd(sums[k]) : num(sums[k])}</td>`) : i === 0 ? '<td>المجموع</td>' : '<td></td>').join('')}</tr>` : ''}</table></div>`;
    if (link) $$('#rTb tr[data-i]').forEach(tr => { const r = D.rows[tr.dataset.i]; if (r.id) tr.onclick = () => go(link === 'invoice' ? '#/invoice/' + r.id : link === 'voucher' ? '#/voucher/' + r.id : '#/quote/' + r.id); });
  };
  const printR = () => { if (!D) return; doPrint(letterhead(D.title || R.t, '—', fmtD(today())) + ($('#rTb') ? `<p class="mut">${esc($$('[data-p="from"]').length ? 'الفترة: ' + fmtD($('[data-p="from"]').value) + ' – ' + fmtD($('[data-p="to"]').value) : '')}</p>` + $('#rTb').outerHTML.replace(/class="click[^"]*"/g, '') : '')); };
  $('#rGo').onclick = load; $('#rPr').onclick = printR; $('#rCsv').onclick = () => { if (!$('#rTb')) return; csv([...$('#rTb').rows].map(r => [...r.cells].map(c => c.innerText.trim())), D && D.title || R.t); };
  setKeys({ search: load, print: printR, exit: () => go('#/reports') });
  $$('.tbar select[data-p]').forEach(s => s.onchange = load);
  if (!R.params.includes('ref!')) load(); else $('#rOut').innerHTML = '<p class="mut">اختر الحساب ثم «عرض»</p>';
};
