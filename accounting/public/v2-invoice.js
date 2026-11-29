'use strict';
/* =====================================================================
 * نافذة الفاتورة: مبيعات، مشتريات، مرتجع مبيعات، مرتجع مشتريات
 * ===================================================================== */
const IT = {
  sale: { t: 'فاتورة مبيعات', perm: 'sales', kinds: ['customer', 'both'], sale: 1 },
  purchase: { t: 'فاتورة مشتريات', perm: 'purchases', kinds: ['supplier', 'both'], sale: 0 },
  sale_return: { t: 'مرتجع مبيعات', perm: 'sales', kinds: ['customer', 'both'], sale: 1, ret: 1 },
  purchase_return: { t: 'مرتجع مشتريات', perm: 'purchases', kinds: ['supplier', 'both'], sale: 0, ret: 1 }
};
window.IT = IT;
const PAYS = { cash: 'نقدي', credit: 'آجل', partial: 'واصل جزئي', quote: 'عرض سعر', installment: 'أقساط' };
const reps = () => M.parties.filter(p => p.kind === 'employee' && p.active && (p.is_rep || !M.parties.some(x => x.kind === 'employee' && x.is_rep)));
const repOpts = sel => '<option value="">—</option>' + reps().map(p => `<option value="${p.id}" ${p.id == sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
const tierOpts = sel => Object.entries(TIERS).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');
const itemById = id => M.items.find(i => i.id == id);
const ICACHE = {};
async function itemInfo(id, partyId) {
  const k = id + ':' + (partyId || ''); if (ICACHE[k]) return ICACHE[k];
  try { ICACHE[k] = await api(`/api/last-price?item_id=${id}${partyId ? '&party_id=' + partyId : ''}`); } catch (_) { ICACHE[k] = {}; } return ICACHE[k];
}

/* فتح فاتورة جديدة مع بيانات مسبقة (مرتجع، تعديل، قائمة معلقة، تحويل عرض سعر) */
window.openInv = (type, preset) => { window.__invPreset = preset || null; go(`#/inv/${type}/new`); };
V2.inv = async (type, id) => { const pr = window.__invPreset; window.__invPreset = null; return pgInv(IT[type] ? type : 'sale', id && id !== 'new' ? Number(id) : null, id && id !== 'new' ? null : pr); };
async function pgInv(type, id, preset) {
  const T = IT[type]; if (!P(T.perm)) throw new Error('ليست لديك صلاحية');
  const isSale = !!T.sale, dc = Number(set('def_customer')) || null;
  const doc = id ? await api('/api/invoices/' + id) : null;
  if (doc && doc.type !== type) return go(`#/inv/${doc.type}/${doc.id}`);
  if (doc && !doc.pay_type) doc.pay_type = 'credit'; /* فواتير ما قبل التحديث: التسديد كان بسندات منفصلة */
  let mode = doc ? 'view' : 'new';
  const u = M.user;
  const d = doc || Object.assign({
    type, date: today(), currency: (isSale ? set('def_sale_cur') : set('def_pur_cur')) || 'IQD', rate: set('usd_rate'),
    party_id: isSale && !T.ret ? dc : null, warehouse_id: u.warehouse_id || (isSale ? set('def_wh_sale') : set('def_wh_pur')) || (M.warehouses.find(w => w.active) || {}).id,
    price_tier: u.price_tier || set('def_tier') || 'r', rep_id: u.rep_id || null, pay_type: T.ret ? 'credit' : isSale ? (set('def_pay_sale') || 'cash') : (set('def_pay_pur') || 'credit'),
    lines: [], discount: 0, discount_pct: null, paid: null, expenses_list: [], distribute: 1, exp_pay: 'cash'
  }, preset || {});
  if (!doc && !isSale && !d.party_id && set('def_supplier')) d.party_id = Number(set('def_supplier'));
  setTitle(T.t + (doc ? ' ' + doc.no : ''));
  const hideCost = setOn('opt_hide_cost') && !isAdmin();
  const V = $('#view');
  const ro = () => mode === 'view';
  const dis = () => ro() ? 'disabled' : '';
  const accLabel = isSale ? 'الحساب' : 'اسم المورد';
  V.innerHTML = `<div class="win">
   <div class="wb"><div class="fgrid">
    <div class="fl"><label>رقم الفاتورة</label><div class="navs"><button id="nvF" title="الأولى">|◀</button><button id="nvP" title="السابقة">◀</button><span id="nvN">${esc(doc ? doc.no : 'جديدة')}</span><button id="nvX" title="التالية">▶</button><button id="nvL" title="الأخيرة">▶|</button></div></div>
    <div class="fl"><label>${isSale ? 'رقم الوصل' : 'رقم فاتورة الشراء'}</label><input id="fRn" value="${esc(isSale ? (d.receipt_no || '') : (d.supplier_ref || ''))}" ${dis()}></div>
    <div class="fl"><label>تاريخ الفاتورة</label><input id="fD" type="date" value="${esc(d.date)}" ${dis()}></div>
    <div class="fl"><label>عملة الفاتورة</label><select id="fC" ${dis()}><option value="IQD" ${d.currency !== 'USD' ? 'selected' : ''}>دينار</option><option value="USD" ${d.currency === 'USD' ? 'selected' : ''}>دولار</option></select></div>
    <div class="fl" id="rateBox"><label>سعر الصرف</label><input id="fR" dir="ltr" inputmode="decimal" value="${esc(d.currency === 'USD' ? d.rate : set('usd_rate'))}" ${dis()}></div>
    <div class="fl req"><label>${accLabel}</label><div class="ib"><input id="fA" data-v="${d.party_id ? 'p:' + d.party_id : ''}" ${dis()}><button class="btn sm" id="fAadd" title="إضافة حساب" ${dis()}>+</button></div></div>
    ${isSale ? `<div class="fl"><label>اسم الزبون</label><input id="fN" value="${esc(d.cust_name || '')}" placeholder="للبيع النقدي" ${dis()}></div>` : ''}
    <div class="fl"><label>${isSale ? 'هاتف' : 'رقم الهاتف'}</label><input id="fPh" dir="ltr" value="${esc(d.cust_phone || (doc ? doc.party_phone : '') || '')}" ${dis()}></div>
    <div class="fl"><label>${isSale ? 'عنوان' : 'عنوان المورد'}</label><input id="fAd" value="${esc(d.cust_address || (doc ? doc.party_address : '') || '')}" ${dis()}></div>
    <div class="fl"><label>المخزن الافتراضي</label><select id="fW" ${dis()}>${whOpts(d.warehouse_id)}</select></div>
    ${isSale ? `<div class="fl"><label>سعر البيع</label><select id="fTier" ${dis()}>${tierOpts(d.price_tier || 'r')}</select></div><div class="fl"><label>المندوب</label><select id="fRep" ${dis()}>${repOpts(d.rep_id)}</select></div>` : ''}
    <div class="fl"><label>مركز الكلفة</label><select id="fPr" ${dis()}>${projOpts(d.project_id)}</select></div>
    <div class="fl w2"><label>الملاحظات</label><input id="fNo" value="${esc(d.notes || '')}" ${dis()}></div>
    <div class="fl"><label>الرصيد</label><span id="fBal" class="mut" style="direction:ltr">—</span></div>
    ${doc ? `<div class="fl"><label>الحالة</label><span class="vtag ${doc.status === 'void' ? 'void' : ''}">${doc.status === 'void' ? 'ملغاة' : 'مرحّلة'}</span>${doc.return_of_no ? ` <span class="mut">مرتجع من ${esc(doc.return_of_no)}</span>` : ''}</div>` : ''}
   </div></div>
   <div class="tbar">
    <button class="fk" id="tbS">${ic('search', 16)} بحث <small>F5</small></button>
    ${!T.ret ? `<button class="fk" id="tbR" ${doc && doc.status === 'posted' ? '' : 'disabled'}>${ic('ret', 16)} مرتجع</button>` : ''}
    <button class="fk" id="tbH" ${dis()}>تعليق</button><button class="fk" id="tbHL">القوائم المعلقة</button>
    <span class="bc"><input id="fBc" placeholder="أدخل الباركود Barcode" ${dis()}></span>
    <button class="fk" id="tbAdd" ${dis()}>${ic('plus', 16)} إضافة مادة <small>F6</small></button>
    <button class="fk" id="tbInfo" title="معلومات المادة">ⓘ معلومات المادة</button>
   </div>
   <div class="igw"><table class="ig" id="IG"><thead><tr><th class="rn">#</th><th style="min-width:250px">اسم المادة</th>${isSale && !hideCost ? '<th style="width:120px">إجمالي الكلفة</th>' : ''}<th style="width:90px">الكمية</th><th style="width:110px">الوحدة</th><th style="width:120px">السعر</th><th style="width:130px">صافي المبلغ</th>${!isSale && type === 'purchase' ? '<th style="width:120px">الكلفة مع المصاريف</th>' : ''}<th style="min-width:150px">ملاحظات المادة</th><th style="width:40px">حذف</th></tr></thead><tbody></tbody></table></div>
   <div class="tots">
    <div class="tb">
     <div class="fl"><label>${isSale ? 'طريقة الدفع' : 'نوع التسديد'}</label><select id="fPay" ${dis()}>${Object.entries(PAYS).filter(([k]) => (isSale && !T.ret) || ['cash', 'credit', 'partial'].includes(k)).filter(([k]) => !(T.ret && k === 'partial')).map(([k, v]) => `<option value="${k}" ${d.pay_type === k ? 'selected' : ''}>${T.ret && k === 'cash' ? 'نقدي (إرجاع المبلغ)' : T.ret && k === 'credit' ? 'على الحساب' : v}</option>`).join('')}</select></div>
     <div id="instBox" class="hidden"><div class="fl"><label>عدد الأقساط</label><input id="fIn" type="number" min="1" max="120" value="${d.installments && d.installments.length || 3}" ${dis()}></div><div class="fl" style="margin-top:6px"><label>أول قسط</label><input id="fIs" type="date" value="${d.installments && d.installments[0] ? d.installments[0].due_date : ''}" ${dis()}></div></div>
     <div class="fl"><label>الصندوق</label><select id="fBox" ${dis()}>${accOpts(d.cash_account || '', a => /^18/.test(a.code))}</select></div>
     ${type === 'purchase' ? `<div class="fl"><label>المصاريف</label><div class="ib"><input id="fExT" class="mut" readonly value="0"><button class="btn sm" id="fExB" ${dis()}>+ إضافة مصاريف</button></div></div>
      <label class="switch"><input type="checkbox" id="fDist" ${d.distribute !== 0 ? 'checked' : ''} ${dis()}> توزيع المصاريف على الفاتورة</label>
      <div class="fl"><label>دفع المصاريف</label><select id="fExP" ${dis()}><option value="cash" ${d.exp_pay !== 'supplier' ? 'selected' : ''}>من الصندوق</option><option value="supplier" ${d.exp_pay === 'supplier' ? 'selected' : ''}>على حساب المورد</option></select></div>` : ''}
     ${(doc && doc.created_by) ? `<div class="mut" style="font-size:12.5px">المستخدم: ${esc(doc.created_by)}${doc.updated_by ? ' · عدّلها: ' + esc(doc.updated_by) : ''}</div>` : ''}
    </div>
    <div class="tb">
     <div class="fl"><label>${isSale ? 'إجمالي البيع' : 'مبلغ القائمة'}</label><input id="fSub" readonly dir="ltr"></div>
     <div class="fl"><label>مبلغ الخصم</label><input id="fDs" dir="ltr" inputmode="decimal" value="${d.discount || ''}" ${dis()}></div>
     <div class="fl"><label>نسبة الخصم %</label><input id="fDp" dir="ltr" inputmode="decimal" value="${d.discount_pct || ''}" ${dis()}></div>
     <div class="fl"><label>رسوم / ضريبة</label><input id="fTx" dir="ltr" inputmode="decimal" value="${d.tax || ''}" ${dis()}></div>
     <div class="fl"><label>${isSale ? 'صافي البيع' : 'الصافي'}</label><input id="fNet" readonly dir="ltr"></div>
    </div>
    <div class="tb">
     <div class="tbig"><small>صافي المبلغ</small><span id="fBig">0</span></div>
     <div class="fl"><label>${T.ret ? 'المبلغ المُرجَع' : isSale ? 'المبلغ الواصل' : 'المبلغ المدفوع'}</label><input id="fPaid" dir="ltr" inputmode="decimal" value="${doc ? (doc.paid_now || 0) : (d.paid || '')}" ${dis()}></div>
     <div class="tbig blue"><small>المبلغ الباقي</small><span id="fRem">0</span></div>
     <div class="mut" id="fSec" style="font-size:12.5px;text-align:center"></div>
    </div>
   </div>
   ${doc ? docExtras(doc) : ''}
   <div class="fbar">${fk('bSave', ro() ? 'تعديل' : 'حفظ', 'F1', 'pri', doc && (doc.status === 'void' || !P('void')))}${fk('bPrint', 'طباعة', 'F2', '', !doc)}${fk('bDel', 'حذف', 'F3', 'red', !doc || doc.status === 'void' || !P('void'))}${fk('bNew', 'جديد', 'F4')}${fk('bSrch', 'بحث', 'F5')}
     ${doc && doc.status === 'posted' && P('gl') && !T.ret ? fk('bVch', isSale ? 'سند قبض' : 'سند صرف', '') : ''}${type === 'purchase' ? fk('bExp', 'مصاريف إضافية', '', '', ro()) : ''}${fk('bExit', 'خروج', 'Esc', 'exit')}</div>
  </div>`;
  /* ---- الحساب (زبون/مورد) ---- */
  const fA = $('#fA');
  picker(fA, { kinds: T.kinds, onPick: v => onParty(v) });
  let curParty = d.party_id;
  const showBal = async () => { if (!curParty || !P('reports.sales')) return $('#fBal').textContent = '—'; try { const b = await api('/api/balance?ref=p:' + curParty); $('#fBal').textContent = iqd(b.total) + ' د.ع' + (b.usd ? ' · ' + num(b.usd, 2) + ' $' : ''); $('#fBal').className = b.total > 0 ? 'red' : 'grn'; } catch (_) {} };
  async function onParty(v) {
    const pid = Number(String(v).slice(2)); if (!pid) return;
    if (setOn('opt_warn_change_cust') && curParty && curParty !== pid && rows().some(r => r.item_id || r.description) && !(await confirmDlg('تغيير الحساب', 'تغيير الزبون بعد إدخال المواد؟'))) return fA.setRef('p:' + curParty);
    curParty = pid; const p = M.parties.find(x => x.id === pid) || {};
    if (pid !== dc) { $('#fPh').value = p.phone || ''; $('#fAd').value = p.address || ''; if ($('#fN')) $('#fN').value = ''; }
    if (isSale) { if (p.price_tier) { $('#fTier').value = p.price_tier; setTier(); } if (p.rep_id && $('#fRep')) $('#fRep').value = p.rep_id; if (p.discount_pct && !$('#fDs').value) { $('#fDp').value = p.discount_pct; } }
    if (p.currency && !rows().some(r => r.item_id)) { $('#fC').value = p.currency; curUpd(); }
    calc(); showBal();
  }
  $('#fAadd').onclick = () => addAccountDlg(isSale ? 'customer' : 'supplier', id2 => { fA.setRef('p:' + id2); onParty('p:' + id2); });
  /* ---- العملة ---- */
  const curUpd = () => { $('#rateBox').style.visibility = $('#fC').value === 'USD' ? 'visible' : 'hidden'; if (!doc) $('#fBox').value = u.cash_account && /دولار/.test((M.accounts.find(a => a.code === u.cash_account) || {}).name || '') === ($('#fC').value === 'USD') ? u.cash_account : set($('#fC').value === 'USD' ? 'acc_cash_usd' : 'acc_cash_iqd'); calc(); };
  $('#fC').onchange = curUpd;
  /* ---- أسطر المواد ---- */
  const tb = $('#IG tbody');
  const unitSel = (it, pack) => `<option value="">${esc((it && it.unit) || '—')}</option>` + (it && it.pack_unit && it.pack_qty > 1 ? `<option value="p" ${pack ? 'selected' : ''}>${esc(it.pack_unit)} (${num(it.pack_qty)})</option>` : '');
  function addRow(l, focus) {
    l = l || {}; const it = l.item_id ? itemById(l.item_id) : null, tr = document.createElement('tr');
    tr.innerHTML = `<td class="rn"></td><td><input class="li" value="${esc(l.description || (it ? it.name : ''))}" placeholder="اسم المادة أو الرمز — F6" ${dis()}></td>${isSale && !hideCost ? '<td class="ro lc"></td>' : ''}
      <td><input class="lq" dir="ltr" inputmode="decimal" value="${l.pack_unit ? l.pack_count : (l.qty != null ? l.qty : '')}" ${dis()}></td><td><select class="lu" ${dis()}>${unitSel(it, !!l.pack_unit)}</select></td>
      <td><input class="lp" dir="ltr" inputmode="decimal" value="${l.pack_unit ? l.pack_price : (l.unit_price != null ? l.unit_price : '')}" ${dis()}></td><td class="ro lt"></td>${type === 'purchase' ? '<td class="ro lx"></td>' : ''}
      <td><input class="ln" value="${esc(l.notes || '')}" ${dis()}></td><td class="c">${ro() ? '' : '<button class="x" title="حذف السطر">×</button>'}</td>`;
    tr.dataset.item = l.item_id || ''; tr.dataset.cost = '';
    tb.appendChild(tr); bindRow(tr); renum(); if (it) loadCost(tr);
    if (focus) tr.querySelector('.li').focus();
    return tr;
  }
  const renum = () => [...tb.rows].forEach((r, i) => r.cells[0].textContent = i + 1);
  async function loadCost(tr) { const id2 = tr.dataset.item; if (!id2) return; const inf = await itemInfo(id2, isSale ? curParty : null); tr.dataset.cost = inf.avg || 0; calc(); return inf; }
  function setItem(tr, it) {
    tr.dataset.item = it.id; tr.querySelector('.li').value = it.name; tr.querySelector('.lu').innerHTML = unitSel(it, false);
    if (!tr.querySelector('.lq').value) tr.querySelector('.lq').value = 1;
    fillPrice(tr, true); loadCost(tr).then(inf => {
      if (!inf) return;
      if (isSale && inf.lastSale && setOn('opt_last_price') && curParty !== dc) { tr.querySelector('.lp').value = inf.lastSale.p; calc(); }
      else if (isSale && inf.lastSale && setOn('opt_warn_last_price') && curParty !== dc) toast(`آخر سعر بيع لهذا الزبون: ${num(inf.lastSale.p)} (${fmtD(inf.lastSale.d)})`);
      if (!isSale && inf.lastPurchase && !tr.querySelector('.lp').value) { tr.querySelector('.lp').value = inf.lastPurchase.p; calc(); }
    });
    calc();
    if (tr === tb.lastElementChild) addRow();
  }
  function fillPrice(tr, force) {
    const it = itemById(tr.dataset.item); if (!it || !isSale) return; const p = tr.querySelector('.lp');
    let v = tierPrice(it, $('#fTier').value); if (v == null) v = tierPrice(it, 'r'); if (v == null) return;
    if (it.sale_currency !== $('#fC').value) { const r = Number($('#fR').value) || Number(set('usd_rate')) || 1; v = it.sale_currency === 'USD' ? v * r : v / r; v = Math.round(v * 100) / 100; }
    if (force || !p.value) p.value = tr.querySelector('.lu').value === 'p' ? r2c(v * it.pack_qty) : v;
  }
  const setTier = () => { [...tb.rows].forEach(tr => fillPrice(tr, true)); calc(); };
  function bindRow(tr) {
    const li = tr.querySelector('.li');
    /* بحث المادة بالاسم أو الرمز أو الباركود */
    const wrap = document.createElement('div'); wrap.className = 'pick'; li.parentNode.insertBefore(wrap, li); wrap.appendChild(li);
    const list = document.createElement('div'); list.className = 'pl hidden'; wrap.appendChild(list); let items = [], idx = 0;
    const show = () => { const q = li.value.trim(); items = M.items.filter(i => i.active && (!q || i.name.includes(q) || (i.code || '') === q || (i.barcode || '') === q || (i.code || '').includes(q))).slice(0, 40); idx = 0;
      list.innerHTML = items.map((i, k) => `<div data-i="${k}" class="${k === 0 ? 'on' : ''}">${esc(i.name)}<small>${esc(i.code || '')} ${i.stock ? '' : '· خدمة'}</small></div>`).join('') || '<div class="mut">لا توجد مادة بهذا الاسم — يُحفظ كوصف حر (خدمة)</div>'; list.classList.remove('hidden'); };
    li.addEventListener('input', () => { tr.dataset.item = ''; show(); calc(); });
    li.addEventListener('focus', () => { if (!tr.dataset.item) show(); });
    li.addEventListener('keydown', e => { if (list.classList.contains('hidden')) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(0, Math.min(items.length - 1, idx + (e.key === 'ArrowDown' ? 1 : -1))); list.querySelectorAll('[data-i]').forEach((x, k) => x.classList.toggle('on', k === idx)); }
      else if (e.key === 'Enter') { e.preventDefault(); if (items[idx]) { setItem(tr, items[idx]); list.classList.add('hidden'); tr.querySelector('.lq').select(); } }
      else if (e.key === 'Escape') { list.classList.add('hidden'); e.stopPropagation(); } });
    list.addEventListener('mousedown', e => { const x = e.target.closest('[data-i]'); if (x) { e.preventDefault(); setItem(tr, items[x.dataset.i]); list.classList.add('hidden'); tr.querySelector('.lq').select(); } });
    li.addEventListener('blur', () => setTimeout(() => list.classList.add('hidden'), 150));
    tr.querySelector('.lu').onchange = () => { fillPrice(tr, true); calc(); };
    tr.querySelectorAll('.lq,.lp').forEach(x => { x.oninput = calc; x.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const nx = x.classList.contains('lq') ? tr.querySelector('.lp') : (tr.nextElementSibling || addRow()).querySelector('.li'); nx.focus(); nx.select && nx.select(); } }; });
    const x = tr.querySelector('.x'); if (x) x.onclick = () => { tr.remove(); if (!tb.rows.length) addRow(); renum(); calc(); };
  }
  const rows = () => [...tb.rows].map(tr => { const q = Number(tr.querySelector('.lq').value) || 0, p = Number(tr.querySelector('.lp').value) || 0, pk = tr.querySelector('.lu').value === 'p';
    return { item_id: tr.dataset.item || null, description: tr.querySelector('.li').value.trim(), qty: q, unit_price: p, pack_count: pk ? q : null, pack_price: pk ? p : null, notes: tr.querySelector('.ln').value, _tr: tr, _pk: pk }; });
  /* ---- المصاريف (فاتورة الشراء) ---- */
  let exps = (d.expenses_list || []).slice();
  const expDlg = () => { dlg(`<h3>مصاريف الشراء</h3><p class="mut">نقل، تحميل، كمرك… تُوزَّع على كلفة المواد إذا فعّلت «توزيع المصاريف على الفاتورة».</p><table class="lines" id="EXT"><tr><th>البيان</th><th style="width:150px">المبلغ</th><th></th></tr></table><button class="btn sm" id="exA" style="margin-top:6px">+ مصروف</button><div class="row" style="margin-top:12px"><button class="btn pri" id="exS">تم</button></div>`);
    const add = e => { const tr = document.createElement('tr'); tr.innerHTML = `<td><input class="ed" value="${esc(e.desc || '')}" placeholder="نقل"></td><td><input class="ea" dir="ltr" inputmode="decimal" value="${e.amount || ''}"></td><td><button class="del">×</button></td>`; tr.querySelector('.del').onclick = () => tr.remove(); $('#EXT').appendChild(tr); };
    (exps.length ? exps : [{}]).forEach(add); $('#exA').onclick = () => add({});
    $('#exS').onclick = () => { exps = [...$('#EXT').querySelectorAll('tr')].slice(1).map(tr => ({ desc: tr.querySelector('.ed').value.trim() || 'مصاريف', amount: Number(tr.querySelector('.ea').value) || 0 })).filter(e => e.amount > 0); closeDlg(); calc(); }; };
  /* ---- الحساب ---- */
  function calc() {
    const rs = rows(), cur = $('#fC').value; let sub = 0;
    rs.forEach(r => { const t = Math.round(r.qty * r.unit_price * 100) / 100; sub += t; r._tr.querySelector('.lt').textContent = r.qty || r.unit_price ? num(t) : '';
      const lc = r._tr.querySelector('.lc'); if (lc) { const it = itemById(r.item_id), c = Number(r._tr.dataset.cost) || 0, q = r._pk && it ? r.qty * it.pack_qty : r.qty; lc.textContent = it && it.stock && c ? iqd(c * q) : '';
        const rate = cur === 'USD' ? (Number($('#fR').value) || 1) : 1; r._tr.querySelector('.lp').style.color = it && it.stock && c && setOn('opt_warn_below_cost') && r.unit_price * rate / (r._pk ? it.pack_qty : 1) < c ? 'var(--red)' : ''; } });
    sub = Math.round(sub * 100) / 100;
    const pct = Number($('#fDp').value) || 0; let disc = Number($('#fDs').value) || 0; if (pct && document.activeElement === $('#fDp')) { disc = Math.round(sub * pct) / 100; $('#fDs').value = disc || ''; }
    const tax = Number($('#fTx').value) || 0; let net = Math.round((sub - disc + tax) * 100) / 100;
    if (type === 'sale' && cur === 'IQD' && setOn('opt_round') && net) { const st = Number(set('round_to')) || 250, ty = set('round_type'); net = ty === 'up' ? Math.ceil(net / st) * st : ty === 'down' ? Math.floor(net / st) * st : Math.round(net / st) * st; }
    const ex = exps.reduce((s, e) => s + e.amount, 0);
    if ($('#fExT')) { $('#fExT').value = num(ex); const dist = $('#fDist').checked, base = sub - disc || 1;
      rs.forEach(r => { const lx = r._tr.querySelector('.lx'); if (!lx) return; const v = r.qty * r.unit_price * (sub ? (sub - disc) / sub : 1), sh = dist ? ex * v / base : 0, it = itemById(r.item_id), q = r._pk && it ? r.qty * it.pack_qty : r.qty; lx.textContent = q && v ? num(Math.round((v + sh) / q * 100) / 100) : ''; }); }
    const due = Math.round((net + (type === 'purchase' && $('#fExP').value === 'supplier' ? ex : 0)) * 100) / 100;
    $('#fSub').value = num(sub); $('#fNet').value = num(net); $('#fBig').textContent = money(due, cur);
    const pay = $('#fPay').value; const pe = $('#fPaid');
    if (!ro()) { if (pay === 'cash') { pe.value = due || ''; pe.disabled = true; } else if (pay === 'credit' || pay === 'quote') { pe.value = ''; pe.disabled = true; } else pe.disabled = false; }
    const paid = Number(pe.value) || 0; $('#fRem').textContent = money(Math.max(0, due - paid), cur);
    $('#instBox').classList.toggle('hidden', pay !== 'installment');
    $('#fSec').textContent = setOn('opt_show_second_cur') || cur === 'USD' ? (cur === 'USD' ? '≈ ' + iqd(due * (Number($('#fR').value) || 0)) + ' د.ع' : '≈ ' + num(due / (Number($('#fR').value) || Number(set('usd_rate')) || 1), 2) + ' $') : '';
    return { sub, disc, tax, net, due, paid };
  }
  ['#fDs', '#fTx', '#fPaid', '#fR'].forEach(s => $(s).oninput = calc); $('#fDp').oninput = calc; $('#fDs').addEventListener('input', () => { if (document.activeElement === $('#fDs')) $('#fDp').value = ''; });
  $('#fPay').onchange = calc; if ($('#fTier')) $('#fTier').onchange = setTier; if ($('#fDist')) { $('#fDist').onchange = calc; $('#fExP').onchange = calc; $('#fExB').onclick = expDlg; }
  (d.lines && d.lines.length ? d.lines : []).forEach(l => addRow(l)); if (!ro()) addRow(); if (!tb.rows.length) addRow();
  if (curParty) { fA.setRef('p:' + curParty); showBal(); }
  curUpd(); if (doc) $('#fBox').value = doc.cash_account || '';
  /* ---- الباركود ---- */
  $('#fBc').onkeydown = e => { if (e.key !== 'Enter') return; e.preventDefault(); const c = e.target.value.trim(); if (!c) return; const it = M.items.find(i => i.active && ((i.barcode || '') === c || (i.code || '') === c));
    if (!it) { toast('لا توجد مادة بهذا الباركود'); e.target.select(); return; }
    const ex = [...tb.rows].find(tr => tr.dataset.item == it.id && tr.querySelector('.lu').value !== 'p');
    if (ex) { ex.querySelector('.lq').value = (Number(ex.querySelector('.lq').value) || 0) + 1; calc(); } else { let tr = [...tb.rows].find(r => !r.dataset.item && !r.querySelector('.li').value); if (!tr) tr = addRow(); setItem(tr, it); }
    e.target.value = ''; };
  /* ---- الأزرار ---- */
  const focusNewLine = () => { let tr = [...tb.rows].find(r => !r.dataset.item && !r.querySelector('.li').value); if (!tr) tr = addRow(); tr.querySelector('.li').focus(); };
  $('#tbAdd').onclick = focusNewLine;
  $('#tbInfo').onclick = async () => { const tr = document.activeElement && document.activeElement.closest('#IG tr') || [...tb.rows].find(r => r.dataset.item); const it = tr && itemById(tr.dataset.item); if (!it) return toast('اختر مادة في الجدول أولاً');
    let lv = null; try { lv = await api(`/api/stock-level?item_id=${it.id}&warehouse_id=${$('#fW').value}`); } catch (_) {} const inf = await itemInfo(it.id, curParty);
    dlg(`<h3>${esc(it.name)}</h3><table><tr><td>الرمز / الباركود</td><td>${esc(it.code || '')} ${esc(it.barcode || '')}</td></tr><tr><td>الرصيد في المخزن</td><td><b>${lv ? num(lv.qty) : '—'}</b> ${esc(it.unit || '')}</td></tr>${hideCost ? '' : `<tr><td>متوسط الكلفة</td><td>${iqd(inf.avg || 0)}</td></tr>`}
      <tr><td>سعر المفرد / الجملة / الوكيل</td><td>${[it.sale_price, it.price_wholesale, it.price_agent].map(v => v == null ? '—' : num(v)).join(' / ')} ${it.sale_currency === 'USD' ? '$' : ''}</td></tr>
      ${inf.lastSale ? `<tr><td>آخر بيع لهذا الزبون</td><td>${num(inf.lastSale.p)} (${fmtD(inf.lastSale.d)})</td></tr>` : ''}${inf.lastPurchase && !hideCost ? `<tr><td>آخر سعر شراء</td><td>${num(inf.lastPurchase.p)} ${inf.lastPurchase.c === 'USD' ? '$' : ''} (${fmtD(inf.lastPurchase.d)})</td></tr>` : ''}
      ${it.pack_unit ? `<tr><td>التعبئة</td><td>${esc(it.pack_unit)} = ${num(it.pack_qty)} ${esc(it.unit)}</td></tr>` : ''}${it.shelf ? `<tr><td>الرف</td><td>${esc(it.shelf)}</td></tr>` : ''}${it.expiry ? `<tr><td>انتهاء الصلاحية</td><td>${fmtD(it.expiry)}</td></tr>` : ''}</table><div class="row" style="margin-top:12px"><button class="btn" onclick="closeDlg()">إغلاق</button></div>`); };
  /* تعليق الفاتورة والقوائم المعلقة (تُحفظ على هذا الجهاز) */
  const snap = () => ({ type, at: new Date().toISOString(), party: fA.dataset.v, cust_name: $('#fN') ? $('#fN').value : '', lines: rows().filter(r => r.item_id || r.description).map(r => ({ item_id: r.item_id, description: r.description, qty: r.pack_count || r.qty, unit_price: r.pack_price || r.unit_price, notes: r.notes, pack_unit: r._pk ? 1 : null, pack_count: r.pack_count, pack_price: r.pack_price })) });
  $('#tbH').onclick = () => { const s = snap(); if (!s.lines.length) return toast('لا توجد مواد لتعليقها'); const h = LS.get('held', []); h.unshift(s); LS.set('held', h.slice(0, 30)); toast('عُلّقت الفاتورة'); openInv(type); };
  $('#tbHL').onclick = () => { const h = LS.get('held', []).filter(x => x.type === type);
    dlg(`<h3>القوائم المعلقة</h3>${h.length ? `<table>${h.map((x, i) => `<tr class="click" data-i="${i}"><td>${new Date(x.at).toLocaleString('en-GB')}</td><td>${esc(x.cust_name || refName(x.party) || '')}</td><td>${x.lines.length} مادة</td></tr>`).join('')}</table>` : '<p class="mut">لا توجد قوائم معلقة</p>'}<div class="row" style="margin-top:12px"><button class="btn" onclick="closeDlg()">إغلاق</button></div>`);
    $$('#dlg tr[data-i]').forEach(r => r.onclick = () => { const x = h[r.dataset.i]; const all2 = LS.get('held', []); all2.splice(all2.findIndex(y => y.at === x.at), 1); LS.set('held', all2); closeDlg();
      openInv(type, { party_id: x.party ? Number(String(x.party).slice(2)) : null, cust_name: x.cust_name, lines: x.lines.map(l => Object.assign({}, l, l.pack_unit ? { pack_unit: 'p' } : {})) }); }); };
  /* البحث */
  const search = () => invSearch(type);
  $('#tbS').onclick = search; $('#bSrch').onclick = search;
  /* التنقل */
  const nav = async dir => { try { const r = await api(`/api/invoices/nav?type=${type}&dir=${dir}${doc ? '&id=' + doc.id : ''}`); if (r.id) go(`#/inv/${type}/${r.id}`); else toast(dir === 'prev' || dir === 'first' ? 'لا توجد فاتورة سابقة' : 'لا توجد فاتورة تالية'); } catch (e) { toast(e.message); } };
  $('#nvF').onclick = () => nav('first'); $('#nvP').onclick = () => nav('prev'); $('#nvX').onclick = () => nav('next'); $('#nvL').onclick = () => nav('last');
  /* الحفظ */
  const body = () => { const c = calc(); const rs = rows().filter(r => r.item_id || r.description || r.qty);
    return { type, party_id: fA.dataset.v ? Number(fA.dataset.v.slice(2)) : null, date: $('#fD').value, currency: $('#fC').value, rate: $('#fR').value, warehouse_id: $('#fW').value, project_id: $('#fPr').value || null,
      receipt_no: isSale ? $('#fRn').value : null, supplier_ref: !isSale ? $('#fRn').value : null, cust_name: $('#fN') ? $('#fN').value : null, cust_phone: $('#fPh').value, cust_address: $('#fAd').value,
      price_tier: $('#fTier') ? $('#fTier').value : null, rep_id: $('#fRep') ? $('#fRep').value || null : null, notes: $('#fNo').value, pay_type: $('#fPay').value, paid: Number($('#fPaid').value) || 0,
      discount: Number($('#fDs').value) || 0, discount_pct: Number($('#fDp').value) || null, tax: Number($('#fTx').value) || 0, cash_account: $('#fBox').value || null,
      inst_count: Number($('#fIn').value) || 1, inst_start: $('#fIs').value || null, expenses: exps, distribute: $('#fDist') ? $('#fDist').checked : true, exp_pay: $('#fExP') ? $('#fExP').value : 'cash',
      return_of: d.return_of || null, quote_id: d.quote_id || null,
      lines: rs.map(r => ({ item_id: r.item_id, description: r.description, qty: r.qty, unit_price: r.unit_price, pack_count: r.pack_count, pack_price: r.pack_price, notes: r.notes })), _c: c }; };
  async function save(force) {
    if (ro()) { mode = 'edit'; return pgInvEdit(); }
    const b = body(); delete b._c; if (force) b.force_limit = 1;
    if (!b.lines.length) return toast('أضف مادة واحدة على الأقل');
    if (b.lines.some(l => !l.qty)) return toast('اكتب الكمية لكل مادة');
    if (setOn('opt_warn_below_cost') && [...tb.rows].some(tr => tr.querySelector('.lp').style.color) && !(await confirmDlg('تنبيه', 'توجد مواد سعرها أقل من الكلفة. متابعة الحفظ؟', 'حفظ'))) return;
    if (setOn('opt_ask_save') && !force && !(await confirmDlg('حفظ الفاتورة', 'هل تريد حفظ الفاتورة وترحيلها؟', 'حفظ'))) return;
    $('#bSave').disabled = true;
    try {
      const r = await post(doc ? `/api/invoices/${doc.id}/edit` : '/api/invoices', b);
      if (r.quote_id) { toast('حُفظ عرض السعر'); return go('#/quote/' + r.quote_id); }
      toast(doc ? 'عُدّلت الفاتورة' : 'تم حفظ الفاتورة وترحيلها'); await loadMeta();
      if (setOn('opt_print_after_save')) printInvoice(r.id);
      if (!doc && setOn('opt_new_after_save')) openInv(type); else go(`#/inv/${type}/${r.id}`);
    } catch (e) {
      $('#bSave').disabled = false;
      if (/حد الدين/.test(e.message) && P('void')) { if (await confirmDlg('تجاوز حد الدين', esc(e.message) + '<br>هل تريد الحفظ رغم ذلك؟', 'حفظ')) save(true); } else toast(e.message);
    }
  }
  /* وضع التعديل لفاتورة محفوظة */
  function pgInvEdit() {
    if (!P('void')) return toast('التعديل يحتاج صلاحية «إلغاء المستندات»');
    confirmDlg('تعديل الفاتورة', 'ستُلغى الفاتورة الحالية وتُحفظ نسخة معدّلة بالرقم نفسه (يبقى السجل في التدقيق). متابعة؟', 'تعديل').then(y => { if (!y) { mode = 'view'; return; }
      openInv(type, Object.assign({}, doc, { paid: doc.paid_now, _edit: doc })); });
  }
  if (preset && preset._edit) { const ed = preset._edit; setTitle('تعديل ' + T.t + ' ' + ed.no); $('#nvN').textContent = ed.no + ' (تعديل)';
    $('#bSave').onclick = null; $('#bSave').innerHTML = 'حفظ التعديل <small>F1</small>';
    const saveEdit = async () => { const b = body(); delete b._c; if (!b.lines.length) return toast('أضف مادة واحدة على الأقل'); $('#bSave').disabled = true;
      try { const r = await post(`/api/invoices/${ed.id}/edit`, b); toast('عُدّلت الفاتورة'); await loadMeta(); go(`#/inv/${type}/${r.id}`); } catch (e) { $('#bSave').disabled = false; toast(e.message); } };
    $('#bSave').onclick = saveEdit; setKeys({ save: saveEdit, exit: () => go(`#/inv/${type}/${ed.id}`), item: focusNewLine, search });
    $('#bExit').onclick = () => go(`#/inv/${type}/${ed.id}`); return;
  }
  $('#bSave').onclick = () => save();
  $('#bNew').onclick = () => openInv(type);
  $('#bPrint').onclick = () => doc && printInvoice(doc.id);
  $('#bDel').onclick = async () => { if (!doc) return; const r = await ask('حذف (إلغاء) ' + T.t + ' ' + doc.no, 'سبب الإلغاء — يُلغى القيد وتعود حركة المخزن وتُلغى السندات التلقائية والأقساط'); if (!r) return;
    try { await post(`/api/invoices/${doc.id}/void`, { reason: r }); toast('أُلغيت الفاتورة'); route(); } catch (e) { toast(e.message); } };
  if ($('#bVch')) $('#bVch').onclick = () => go(`#/vch/${isSale ? 'receipt' : 'payment'}/new?party=${doc.party_id}&inv=${doc.id}`);
  if ($('#bExp')) $('#bExp').onclick = expDlg;
  if ($('#tbR')) $('#tbR').onclick = () => { if (!doc) return; const rt = isSale ? 'sale_return' : 'purchase_return';
    openInv(rt, { party_id: doc.party_id, cust_name: doc.cust_name, currency: doc.currency, rate: doc.rate, warehouse_id: doc.warehouse_id, return_of: doc.id, notes: 'مرتجع من ' + doc.no,
      lines: doc.lines.map(l => ({ item_id: l.item_id, description: l.description, qty: l.pack_unit ? l.pack_count : l.qty, unit_price: Math.round((l.pack_unit ? l.pack_price : l.unit_price) * (doc.subtotal ? (doc.subtotal - doc.discount) / doc.subtotal : 1) * 100) / 100, pack_unit: l.pack_unit, pack_count: l.pack_count, pack_price: l.pack_unit ? Math.round(l.pack_price * (doc.subtotal ? (doc.subtotal - doc.discount) / doc.subtotal : 1) * 100) / 100 : null })) }); };
  const exit = () => go('#/');
  $('#bExit').onclick = exit;
  setKeys({ save: () => save(), print: () => doc && printInvoice(doc.id), del: () => $('#bDel').click(), new: () => $('#bNew').click(), search, item: focusNewLine, exit });
  if (!ro()) setTimeout(() => (curParty ? tb.rows[0].querySelector('.li') : fA).focus(), 50);
}
window.pgInv = pgInv;
function docExtras(doc) {
  const v = doc.vouchers.filter(x => x.status === 'posted'), ins = doc.installments.filter(x => x.status !== 'void');
  if (!v.length && !ins.length && !doc.returns.length && !(doc.status === 'void' && doc.void_reason)) return '';
  return `<div class="wb" style="border-top:1px solid var(--line)">${doc.status === 'void' ? `<p class="red">سبب الإلغاء: ${esc(doc.void_reason || '')}</p>` : ''}
   ${v.length ? `<b>السندات المرتبطة:</b> ${v.map(x => `<a href="#/vch/${x.type}/${x.id}">${esc(x.no)}</a> (${money(x.amount, x.currency)})`).join(' · ')}<br>` : ''}
   ${doc.returns.length ? `<b>المرتجعات:</b> ${doc.returns.map(x => `<a href="#/inv/${doc.type}_return/${x.id}">${esc(x.no)}</a>`).join(' · ')}<br>` : ''}
   ${ins.length ? `<b>الأقساط:</b><table style="max-width:640px;margin-top:4px"><tr><th>#</th><th>الاستحقاق</th><th class="n">المبلغ</th><th class="n">المسدد</th><th></th></tr>${ins.map(s => `<tr><td>${s.seq}</td><td>${fmtD(s.due_date)}</td><td class="n">${num(s.amount)}</td><td class="n">${num(s.paid)}</td><td>${s.amount - s.paid > 0.004 ? (s.due_date < today() ? '<span class="pill bad">متأخر</span>' : '<span class="pill warn">مستحق</span>') : '<span class="pill ok">مسدد</span>'}</td></tr>`).join('')}</table>` : ''}</div>`;
}
/* بحث الفواتير */
async function invSearch(type) {
  dlg(`<h3>بحث — ${IT[type].t}</h3><div class="row"><div class="f"><label>رقم الفاتورة / الوصل / الاسم</label><input id="isQ"></div><div class="f s"><label>من</label><input type="date" id="isF" value="${today().slice(0, 7)}-01"></div><div class="f s"><label>إلى</label><input type="date" id="isT" value="${today()}"></div></div><div class="lst" style="margin-top:8px"><table id="isR"></table></div><div class="row" style="margin-top:10px"><button class="btn" onclick="closeDlg()">إغلاق</button></div>`);
  $('#dlg .dlg').style.width = 'min(860px,100%)';
  const load = async () => { try { const rs = await api(`/api/invoices?type=${type}&from=${$('#isF').value}&to=${$('#isT').value}&q=${encodeURIComponent($('#isQ').value.trim())}`);
    $('#isR').innerHTML = '<tr><th>الرقم</th><th>الوصل</th><th>التاريخ</th><th>الاسم</th><th class="n">المبلغ</th><th>الحالة</th></tr>' + (rs.map(r => `<tr class="click ${r.status === 'void' ? 'void' : ''}" data-id="${r.id}"><td>${esc(r.no)}</td><td>${esc(r.receipt_no || r.supplier_ref || '')}</td><td>${fmtD(r.date)}</td><td>${esc(r.party || '')}</td><td class="n">${money(r.total, r.currency)}</td><td>${st(r.status)}</td></tr>`).join('') || '<tr><td colspan=6 class="mut">لا نتائج</td></tr>');
    $$('#isR tr[data-id]').forEach(tr => tr.onclick = () => { closeDlg(); go(`#/inv/${type}/${tr.dataset.id}`); }); } catch (e) { toast(e.message); } };
  let t0; $('#isQ').oninput = () => { clearTimeout(t0); t0 = setTimeout(load, 250); }; $('#isF').onchange = load; $('#isT').onchange = load; $('#isQ').focus(); load();
}
window.invSearch = invSearch;
/* سجل الفواتير */
V2.invlist = async type => { type = IT[type] ? type : 'sale'; setTitle('سجل ' + IT[type].t.replace('فاتورة ', 'فواتير ')); const f = LS.get('f_inv2', { from: today().slice(0, 4) + '-01-01', to: today() });
  const rs = await api(`/api/invoices?type=${type}&from=${f.from}&to=${f.to}`); const live = rs.filter(r => r.status === 'posted');
  $('#view').innerHTML = `<div class="toolbar"><a class="btn lime" href="#/inv/${type}/new">+ ${IT[type].t} جديدة</a><div class="f s"><label>من</label><input type="date" id="fF" value="${f.from}"></div><div class="f s"><label>إلى</label><input type="date" id="fT" value="${f.to}"></div><button class="btn" id="fGo">عرض</button><div class="f"><label>بحث</label><input id="lq"></div><span class="sp"></span><button class="btn" onclick="tableCsv('فواتير')">تصدير Excel</button></div>
  <div class="card tw"><table id="LT2"><tr><th>الرقم</th><th>الوصل</th><th>التاريخ</th><th>الاسم</th><th>الدفع</th><th>المندوب</th><th class="n">المبلغ</th><th class="n">بالدينار</th><th>المستخدم</th><th>الحالة</th></tr>
  ${rs.map(r => `<tr class="click ${r.status === 'void' ? 'void' : ''}" onclick="go('#/inv/${type}/${r.id}')"><td>${esc(r.no)}</td><td>${esc(r.receipt_no || r.supplier_ref || '')}</td><td>${fmtD(r.date)}</td><td>${esc(r.party || '')}</td><td>${PAYS[r.pay_type] || ''}</td><td>${esc(r.rep || '')}</td><td class="n">${money(r.total, r.currency)}</td><td class="n">${iqd(r.total * r.rate)}</td><td>${esc(r.created_by || '')}</td><td>${st(r.status)}</td></tr>`).join('') || '<tr><td colspan=10 class="mut">لا توجد فواتير</td></tr>'}
  <tr class="tot"><td colspan=7>المجموع (${live.length})</td><td class="n">${iqd(live.reduce((s, r) => s + r.total * r.rate, 0))}</td><td colspan=2></td></tr></table></div>`;
  $('#fGo').onclick = () => { LS.set('f_inv2', { from: $('#fF').value, to: $('#fT').value }); route(); };
  $('#lq').oninput = e => { const q = e.target.value.trim(); $$('#LT2 tr').slice(1, -1).forEach(r => r.style.display = !q || r.innerText.includes(q) ? '' : 'none'); };
};
/* التوافق مع الروابط القديمة */
V2.sales = () => go('#/invlist/sale'); V2.purchases = () => go('#/invlist/purchase');
V2.invoice = (b, c) => { if (b === 'new') { const t = String(c || '').split('?')[0]; const qp = new URLSearchParams(location.hash.split('?')[1] || ''); const fq = t !== 'purchase' ? LS.get('fromQuote', null) : null; LS.del('fromQuote');
    return pgInv(t === 'purchase' ? 'purchase' : 'sale', null, fq ? { party_id: fq.party_id, lines: (fq.lines || []).map(l => l.pack_count ? Object.assign({}, l, { pack_unit: 'p' }) : l), currency: fq.currency, discount: fq.discount, quote_id: fq.quote_id, project_id: fq.project_id } : qp.get('party') ? { party_id: Number(qp.get('party')) } : null); }
  return api('/api/invoices/' + b).then(dd => go(`#/inv/${dd.type}/${dd.id}`)); };

/* طباعة الفاتورة بهوية الشركة */
window.printInvoice = async id => {
  const d = await api('/api/invoices/' + id), T = IT[d.type] || IT.sale, isSale = T.sale;
  const paid = d.paid_now || 0, rem = Math.max(0, d.total - paid);
  doPrint(letterhead(T.t, d.no, fmtD(d.date)) + `<table class="pt" data-pe="party"><tr><th style="width:16%">${isSale ? 'السيد/السادة' : 'المورد'}</th><td><b>${esc(d.party || '')}</b></td><th style="width:13%">الهاتف</th><td dir="ltr" style="text-align:right">${esc(d.party_phone || '')}</td></tr>
    <tr><th>العنوان</th><td>${esc(d.party_address || '')}</td><th>${isSale ? 'رقم الوصل' : 'فاتورة المورد'}</th><td>${esc(d.receipt_no || d.supplier_ref || '')}</td></tr>
    <tr><th>طريقة الدفع</th><td>${PAYS[d.pay_type] || ''}</td><th>${d.rep ? 'المندوب' : 'العملة'}</th><td>${d.rep ? esc(d.rep) : d.currency === 'USD' ? 'دولار' : 'دينار'}</td></tr></table>
   ${d.status === 'void' ? '<p><b style="color:#c00">ملغاة</b></p>' : ''}${d.return_of_no ? `<p>مرتجع من الفاتورة ${esc(d.return_of_no)}</p>` : ''}
   <table class="pt"><tr><th class="w-no">#</th><th>المادة</th><th class="w-q">الكمية</th><th class="w-u">الوحدة</th><th class="w-p">السعر</th><th class="w-t">المبلغ</th><th>ملاحظات</th></tr>${d.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.description)}</td>${qtyCells(l)}<td>${num(l.total)}</td><td>${esc(l.notes || '')}</td></tr>`).join('')}
   <tr><td colspan=5>${isSale ? 'إجمالي البيع' : 'مبلغ القائمة'}</td><td>${num(d.subtotal)}</td><td></td></tr>${d.discount ? `<tr><td colspan=5>الخصم${d.discount_pct ? ' (' + num(d.discount_pct) + '%)' : ''}</td><td>${num(d.discount)}</td><td></td></tr>` : ''}${d.tax ? `<tr><td colspan=5>رسوم / ضريبة</td><td>${num(d.tax)}</td><td></td></tr>` : ''}${d.round_adj ? `<tr><td colspan=5>تقريب</td><td>${num(d.round_adj)}</td><td></td></tr>` : ''}
   ${d.expenses ? `<tr><td colspan=5>مصاريف الشراء (${d.expenses_list.map(e => esc(e.desc)).join('، ')})</td><td>${num(d.expenses)}</td><td></td></tr>` : ''}
   <tr><th colspan=5>الصافي</th><th>${money(d.total, d.currency)}</th><th></th></tr>${paid ? `<tr><td colspan=5>${isSale ? 'الواصل' : 'المدفوع'}</td><td>${num(paid)}</td><td></td></tr><tr><th colspan=5>الباقي</th><th>${money(rem, d.currency)}</th><th></th></tr>` : ''}</table>
   <p data-pe="words"><b>${esc(tafqeet(d.total, d.currency))}</b></p>
   ${d.installments.filter(s => s.status !== 'void').length ? `<table class="pt" data-pe="notes"><tr><th>القسط</th><th>تاريخ الاستحقاق</th><th>المبلغ</th></tr>${d.installments.filter(s => s.status !== 'void').map(s => `<tr><td>${s.seq}</td><td>${fmtD(s.due_date)}</td><td>${num(s.amount)}</td></tr>`).join('')}</table>` : ''}
   ${d.notes ? `<p data-pe="notes">ملاحظات: ${esc(d.notes)}</p>` : ''}${set('invoice_terms') && isSale ? `<p data-pe="terms" style="white-space:pre-line">${esc(set('invoice_terms'))}</p>` : ''}<div class="psig"><div>${isSale ? 'البائع' : 'المستلم'}</div><div>${isSale ? 'المستلم' : 'أمين المخزن'}</div><div>المدير</div></div>`);
};
