'use strict';
/* =====================================================================
 * الحسابات: السندات (قبض، صرف، سند)، كشف الحساب، أرصدة العملاء، إضافة حساب، بطاقة العميل
 * ===================================================================== */
const VT2 = { receipt: { t: 'سند قبض', from: 'من حساب', mt: 'mtypes_in' }, payment: { t: 'سند صرف', to: 'إلى حساب', mt: 'mtypes_out' }, transfer: { t: 'سند', from: 'من حساب', to: 'إلى حساب', mt: 'mtypes_out' } };
const mtList = k => String(set(k) || '').split(',').map(x => x.trim()).filter(Boolean);
const boxOpts = (sel, usd) => accOpts(sel, a => /^18/.test(a.code) && (usd === undefined || /دولار/.test(a.name) === usd));

V2.vch = async (type, id) => pgVch(VT2[type] ? type : 'receipt', id && id !== 'new' && !String(id).startsWith('new') ? Number(id) : null);
async function pgVch(type, id) {
  if (!P('gl')) throw new Error('ليست لديك صلاحية السندات');
  const T = VT2[type], qp = new URLSearchParams(location.hash.split('?')[1] || '');
  const v = id ? await api('/api/vouchers/' + id) : null;
  if (v && v.type !== type) return go(`#/vch/${v.type}/${v.id}`);
  const g = v ? v.group : [], gi = g.find(x => x.currency === 'IQD' && x.status === 'posted'), gu = g.find(x => x.currency === 'USD' && x.status === 'posted');
  const inv = qp.get('inv') ? await api('/api/invoices/' + qp.get('inv')).catch(() => null) : null;
  const locked = v && (v.status === 'void' || String(v.grp || '').startsWith('inv:') || !P('void'));
  const dis = locked ? 'disabled' : '';
  const u = M.user, uBox = u.cash_account || '';
  const defIqdBox = uBox && !/دولار/.test((M.accounts.find(a => a.code === uBox) || {}).name || '') ? uBox : set('acc_cash_iqd');
  const defUsdBox = uBox && /دولار/.test((M.accounts.find(a => a.code === uBox) || {}).name || '') ? uBox : set('acc_cash_usd');
  const ref0 = v ? v.ref : qp.get('party') ? 'p:' + qp.get('party') : qp.get('ref') || '';
  setTitle(T.t + (v ? ' ' + v.no : ''));
  const remain = inv ? Math.max(0, (inv.total - (inv.paid_now || 0))) : 0;
  $('#view').innerHTML = `<div class="win" style="max-width:980px;margin:auto">
   <div class="wb"><div class="fgrid">
    <div class="fl"><label>رقم السند</label><div class="navs"><button id="nvF">|◀</button><button id="nvP">◀</button><span>${esc(v ? v.no : 'جديد')}</span><button id="nvX">▶</button><button id="nvL">▶|</button></div></div>
    <div class="fl"><label>رقم الوصل</label><input id="vRn" value="${esc(v ? v.receipt_no || '' : '')}" ${dis}></div>
    <div class="fl"><label>تاريخ الوصل</label><input id="vD" type="date" value="${esc(v ? v.date : today())}" ${dis}></div>
    <div class="fl"><label>منظم الوصل</label><input value="${esc(v ? v.created_by : u.username)}" disabled></div>
    <div class="fl"><label>سعر الصرف</label><input id="vR" dir="ltr" inputmode="decimal" value="${esc(gu ? gu.rate : set('usd_rate'))}" ${dis}></div>
    <div class="fl"><label>نوع الحركة</label><input id="vMt" list="mtl" value="${esc(v ? v.mtype || '' : inv ? (type === 'receipt' ? 'قبض فاتورة' : 'تسديد مورد') : '')}" ${dis}><datalist id="mtl">${mtList(T.mt).concat(type === 'transfer' ? mtList('mtypes_in') : []).map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
   </div>
   <div class="fgrid" style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--line)">
    ${T.from ? `<div class="fl req w2"><label>${T.from}</label><div class="ib"><input id="vFrom" data-v="${esc(type === 'payment' ? '' : ref0)}" ${dis}><button class="btn sm" id="vFromAdd" ${dis}>+</button></div></div>` : ''}
    ${T.to ? `<div class="fl req w2"><label>${T.to}</label><div class="ib"><input id="vTo" data-v="${esc(type === 'payment' ? ref0 : v && type === 'transfer' ? v.to_ref : '')}" ${dis}><button class="btn sm" id="vToAdd" ${dis}>+</button></div></div>` : ''}
    <div class="fl"><label>الرصيد $</label><input id="vBu" readonly dir="ltr"></div><div class="fl"><label>الرصيد د.ع</label><input id="vBi" readonly dir="ltr"></div>
    ${type !== 'transfer' ? `<div class="fl"><label>صندوق الدينار</label><select id="vBoxI" ${dis}>${boxOpts(gi ? gi.cash_account : defIqdBox)}</select></div><div class="fl"><label>صندوق الدولار</label><select id="vBoxU" ${dis}>${boxOpts(gu ? gu.cash_account : defUsdBox)}</select></div>` : ''}
   </div>
   <div class="fgrid" style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--line)">
    <div class="fl"><label>المبلغ $</label><input id="vAu" dir="ltr" inputmode="decimal" value="${gu ? gu.amount : inv && inv.currency === 'USD' ? remain : ''}" ${dis}></div>
    <div class="fl"><label>المبلغ دينار</label><input id="vAi" dir="ltr" inputmode="decimal" value="${gi ? gi.amount : inv && inv.currency !== 'USD' ? remain : ''}" ${dis}></div>
    <div class="fl"><label>المشروع</label><select id="vPr" ${dis}>${projOpts(v ? v.project_id : inv ? inv.project_id : null)}</select></div>
    <div class="fl w2"><label>البيان</label><input id="vMe" value="${esc(v ? v.memo || '' : inv ? (type === 'receipt' ? 'قبض عن فاتورة ' : 'تسديد فاتورة ') + inv.no : '')}" ${dis}></div>
    <div class="fl w2"><label></label><span class="mut" id="vWords"></span></div>
   </div>
   <div class="fgrid mut" style="margin-top:10px;padding-top:8px;border-top:1px dashed var(--line);font-size:13px">
    <div>تاريخ الإنشاء: <b>${v ? new Date(v.created_at).toLocaleString('en-GB') : '—'}</b></div><div>آخر تعديل: <b>${v && v.updated_at ? new Date(v.updated_at).toLocaleString('en-GB') : '—'}</b></div><div>قام بالتعديل: <b>${esc(v && v.updated_by || '—')}</b></div>
    ${v ? `<div>الحالة: <span class="vtag ${v.status === 'void' ? 'void' : ''}">${v.status === 'void' ? 'ملغى' : 'مرحّل'}</span>${v.invoice_no ? ` · مرتبط بالفاتورة <a href="#/invoice/${v.invoice_id}">${esc(v.invoice_no)}</a>` : ''}</div>` : ''}
   </div></div>
   <div class="fbar">${fk('bNew', 'جديد', 'F4')}${fk('bSave', v ? 'حفظ التعديل' : 'حفظ', 'F1', 'pri', locked)}${fk('bPrint', 'طباعة', 'F2', '', !v)}${fk('bDel', 'حذف', 'F3', 'red', !v || v.status === 'void' || !P('void'))}${fk('bSrch', 'بحث', 'F5')}${fk('bStmt', 'كشف الحساب', '')}${fk('bExit', 'خروج', 'Esc', 'exit')}</div></div>`;
  const others = type === 'payment' ? $('#vTo') : $('#vFrom');
  const showBal = async () => { const r = others && others.dataset.v; if (!r) { $('#vBu').value = $('#vBi').value = ''; return; } try { const b = await api('/api/balance?ref=' + r); $('#vBu').value = num(b.usd, 2); $('#vBi').value = iqd(b.iqd); } catch (_) {} };
  if ($('#vFrom')) picker($('#vFrom'), { accounts: true, onPick: showBal });
  if ($('#vTo')) picker($('#vTo'), { accounts: true, onPick: showBal });
  if ($('#vFromAdd')) $('#vFromAdd').onclick = () => addAccountDlg(null, id2 => { $('#vFrom').setRef('p:' + id2); showBal(); });
  if ($('#vToAdd')) $('#vToAdd').onclick = () => addAccountDlg(null, id2 => { $('#vTo').setRef('p:' + id2); showBal(); });
  showBal();
  const words = () => { const a = Number($('#vAi').value) || 0, b = Number($('#vAu').value) || 0; $('#vWords').textContent = [a ? tafqeet(a, 'IQD') : '', b ? tafqeet(b, 'USD') : ''].filter(Boolean).join(' + '); };
  $('#vAi').oninput = words; $('#vAu').oninput = words; words();
  const nav = async dir => { try { const r = await api(`/api/vouchers/nav?type=${type}&dir=${dir}${v ? '&id=' + v.id : ''}`); if (r.id) go(`#/vch/${type}/${r.id}`); else toast('لا يوجد سند ' + (dir === 'prev' || dir === 'first' ? 'سابق' : 'تالٍ')); } catch (e) { toast(e.message); } };
  $('#nvF').onclick = () => nav('first'); $('#nvP').onclick = () => nav('prev'); $('#nvX').onclick = () => nav('next'); $('#nvL').onclick = () => nav('last');
  const save = async () => {
    if (locked) return toast(v && String(v.grp || '').startsWith('inv:') ? 'هذا السند مرتبط بفاتورة — يُعدَّل من الفاتورة' : 'لا يمكن تعديل هذا السند');
    const ai = Number($('#vAi').value) || 0, au = Number($('#vAu').value) || 0; if (!(ai > 0) && !(au > 0)) return toast('اكتب المبلغ بالدينار أو بالدولار');
    const b = { type, date: $('#vD').value, rate: $('#vR').value, amount_iqd: ai, amount_usd: au, receipt_no: $('#vRn').value, mtype: $('#vMt').value, memo: $('#vMe').value, project_id: $('#vPr').value || null, invoice_id: inv ? inv.id : v ? v.invoice_id : null };
    if (type === 'payment') { b.ref = $('#vTo').dataset.v; } else b.ref = $('#vFrom').dataset.v;
    if (type === 'transfer') b.to_ref = $('#vTo').dataset.v; else { b.cash_account_iqd = $('#vBoxI').value; b.cash_account_usd = $('#vBoxU').value; }
    if (!b.ref) return toast('اختر ' + (type === 'payment' ? 'الحساب المصروف إليه' : 'الحساب'));
    if (type === 'transfer' && !b.to_ref) return toast('اختر الحساب المحوَّل إليه');
    $('#bSave').disabled = true;
    try { const r = await post(v ? `/api/vouchers/${v.id}/edit` : '/api/vouchers', b); toast(v ? 'عُدّل السند' : 'تم حفظ السند وترحيله'); await loadMeta();
      if (!v && setOn('opt_new_voucher')) { if (location.hash.startsWith(`#/vch/${type}/new`)) route(); else go(`#/vch/${type}/new`); } else go(`#/vch/${type}/${r.id}`); }
    catch (e) { $('#bSave').disabled = false; toast(e.message); }
  };
  const del = async () => { if (!v) return; const r = await ask('حذف (إلغاء) ' + T.t + ' ' + v.no, 'سبب الإلغاء' + (g.length > 1 ? ' — يُلغى السندان (الدينار والدولار) معاً' : '')); if (!r) return;
    try { await post(`/api/vouchers/${v.id}/void`, { reason: r, group: true }); toast('أُلغي السند'); route(); } catch (e) { toast(e.message); } };
  const search = () => vchSearch(type);
  $('#bSave').onclick = save; $('#bDel').onclick = del; $('#bNew').onclick = () => go(`#/vch/${type}/new`); $('#bSrch').onclick = search; $('#bPrint').onclick = () => v && printVoucher(v.id);
  $('#bStmt').onclick = () => { const r = others && others.dataset.v; if (!r) return toast('اختر الحساب أولاً'); go('#/stmt/' + encodeURIComponent(r)); };
  $('#bExit').onclick = () => go('#/');
  setKeys({ save, del, new: () => go(`#/vch/${type}/new`), search, print: () => v && printVoucher(v.id), exit: () => go('#/') });
  if (!v && others && !others.dataset.v) setTimeout(() => others.focus(), 50);
}
async function vchSearch(type) {
  dlg(`<h3>بحث — ${VT2[type].t}</h3><div class="row"><div class="f s"><label>من</label><input type="date" id="vsF" value="${today().slice(0, 7)}-01"></div><div class="f s"><label>إلى</label><input type="date" id="vsT" value="${today()}"></div><div class="f"><label>تصفية</label><input id="vsQ"></div></div><div class="lst" style="margin-top:8px"><table id="vsR"></table></div><div class="row" style="margin-top:10px"><button class="btn" onclick="closeDlg()">إغلاق</button></div>`);
  $('#dlg .dlg').style.width = 'min(860px,100%)';
  let rs = [];
  const draw = () => { const q = $('#vsQ').value.trim(); $('#vsR').innerHTML = '<tr><th>الرقم</th><th>الوصل</th><th>التاريخ</th><th>الحساب</th><th>البيان</th><th class="n">المبلغ</th><th>الحالة</th></tr>' + rs.filter(r => !q || [r.no, r.receipt_no, r.party, r.counter_name, r.memo].join(' ').includes(q)).map(r => `<tr class="click ${r.status === 'void' ? 'void' : ''}" data-id="${r.id}"><td>${esc(r.no)}</td><td>${esc(r.receipt_no || '')}</td><td>${fmtD(r.date)}</td><td>${esc(r.party || r.counter_name || '')}${r.type === 'transfer' ? ' ← ' + esc(r.to_party || r.cash_name || '') : ''}</td><td>${esc(r.memo || '')}</td><td class="n">${money(r.amount, r.currency)}</td><td>${st(r.status)}</td></tr>`).join('');
    $$('#vsR tr[data-id]').forEach(tr => tr.onclick = () => { closeDlg(); go(`#/vch/${type}/${tr.dataset.id}`); }); };
  const load = async () => { try { rs = await api(`/api/vouchers?type=${type}&from=${$('#vsF').value}&to=${$('#vsT').value}`); draw(); } catch (e) { toast(e.message); } };
  $('#vsQ').oninput = draw; $('#vsF').onchange = load; $('#vsT').onchange = load; load();
}
V2.vchlist = async () => { setTitle('سجل السندات'); const f = LS.get('f_v2', { from: today().slice(0, 7) + '-01', to: today(), type: '' });
  const rs = await api(`/api/vouchers?from=${f.from}&to=${f.to}${f.type ? '&type=' + f.type : ''}`); const live = rs.filter(r => r.status === 'posted');
  $('#view').innerHTML = `<div class="toolbar"><a class="btn lime" href="#/vch/receipt/new">+ سند قبض</a><a class="btn" href="#/vch/payment/new">+ سند صرف</a><a class="btn" href="#/vch/transfer/new">+ سند</a><div class="f s"><label>من</label><input type="date" id="fF" value="${f.from}"></div><div class="f s"><label>إلى</label><input type="date" id="fT" value="${f.to}"></div><div class="f s"><label>النوع</label><select id="fK"><option value="">الكل</option>${Object.entries(VT2).map(([k, x]) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${x.t}</option>`).join('')}</select></div><button class="btn" id="fGo">عرض</button><span class="sp"></span><button class="btn" onclick="tableCsv('سندات')">تصدير Excel</button></div>
  <div class="card tw"><table><tr><th>الرقم</th><th>الوصل</th><th>التاريخ</th><th>النوع</th><th>الحساب</th><th>نوع الحركة</th><th>البيان</th><th class="n">المبلغ</th><th class="n">بالدينار</th><th>المستخدم</th><th>الحالة</th></tr>
  ${rs.map(r => `<tr class="click ${r.status === 'void' ? 'void' : ''}" onclick="go('#/vch/${r.type}/${r.id}')"><td>${esc(r.no)}</td><td>${esc(r.receipt_no || '')}</td><td>${fmtD(r.date)}</td><td>${VT2[r.type].t}</td><td>${esc(r.party || r.counter_name || '')}${r.type === 'transfer' ? ' ← ' + esc(r.to_party || r.cash_name || '') : ''}</td><td>${esc(r.mtype || '')}</td><td>${esc(r.memo || '')}</td><td class="n">${money(r.amount, r.currency)}</td><td class="n">${iqd(r.amount * r.rate)}</td><td>${esc(r.created_by)}</td><td>${st(r.status)}</td></tr>`).join('') || '<tr><td colspan=11 class="mut">لا توجد سندات</td></tr>'}
  <tr class="tot"><td colspan=8>المجموع (${live.length})</td><td class="n">${iqd(live.reduce((s, r) => s + r.amount * r.rate, 0))}</td><td colspan=2></td></tr></table></div>`;
  $('#fGo').onclick = () => { LS.set('f_v2', { from: $('#fF').value, to: $('#fT').value, type: $('#fK').value }); route(); };
};
V2.vouchers = t => go('#/vchlist');
V2.voucher = (b, c) => { if (b === 'new') { const [t, qs] = String(c || '').split('?'); return go(`#/vch/${t === 'payment' ? 'payment' : 'receipt'}/new${qs ? '?' + qs : ''}`); } return api('/api/vouchers/' + b).then(x => go(`#/vch/${x.type}/${x.id}`)); };
window.printVoucher = async id => {
  const v = await api('/api/vouchers/' + id), T = VT2[v.type], g = v.group.filter(x => x.status === 'posted' || v.status === 'void');
  const amt = g.map(x => money(x.amount, x.currency)).join(' + '), words = g.map(x => tafqeet(x.amount, x.currency)).join(' + ');
  const fromN = v.party || v.counter_name || '', toN = v.to_party || v.cash_name || '';
  doPrint(letterhead(T.t, v.no, fmtD(v.date)) + `<table class="pt"><tr><th style="width:28%">المبلغ</th><td style="font-size:17px"><b>${amt}</b></td></tr><tr data-pe="words"><th>المبلغ كتابةً</th><td>${esc(words)}</td></tr>
    ${v.type === 'receipt' ? `<tr><th>استلمنا من</th><td>${esc(fromN)}</td></tr>` : v.type === 'payment' ? `<tr><th>صُرف إلى</th><td>${esc(fromN)}</td></tr>` : `<tr><th>من حساب</th><td>${esc(fromN)}</td></tr><tr><th>إلى حساب</th><td>${esc(toN)}</td></tr>`}
    <tr><th>وذلك عن</th><td>${esc(v.memo || '')}</td></tr>${v.mtype ? `<tr><th>نوع الحركة</th><td>${esc(v.mtype)}</td></tr>` : ''}${v.receipt_no ? `<tr><th>رقم الوصل</th><td>${esc(v.receipt_no)}</td></tr>` : ''}
    ${v.type !== 'transfer' ? `<tr data-pe="method"><th>الصندوق</th><td>${g.map(x => esc(x.cash_name || '')).join(' / ')}</td></tr>` : ''}${v.project ? `<tr data-pe="project"><th>المشروع</th><td>${esc(v.project)}</td></tr>` : ''}${v.currency === 'USD' || g.some(x => x.currency === 'USD') ? `<tr><th>سعر الصرف</th><td>${num((g.find(x => x.currency === 'USD') || v).rate)}</td></tr>` : ''}${v.status === 'void' ? '<tr><th>الحالة</th><td style="color:#c00">ملغى</td></tr>' : ''}</table>
    <div class="psig"><div>المحاسب</div><div>${v.type === 'receipt' ? 'أمين الصندوق' : 'المستلم'}</div><div>المدير</div></div>`);
};

/* ---------- كشف الحساب ---------- */
V2.stmt = async ref => {
  setTitle('كشف حساب'); ref = ref ? decodeURIComponent(ref) : LS.get('stmtRef', '');
  const f = LS.get('stmtRng', { from: '2000-01-01', to: today().slice(0, 4) + '-12-31' });
  $('#view').innerHTML = `<div class="win"><div class="wb"><div class="fgrid">
    <div class="fl"><label>من تاريخ</label><input type="date" id="sF" value="${f.from}"></div><div class="fl"><label>إلى تاريخ</label><input type="date" id="sT" value="${f.to}"></div>
    <div class="fl req w2"><label>اسم الحساب</label><div class="ib"><input id="sA" data-v="${esc(ref)}"><button class="btn pri" id="sGo">${ic('search', 15)} بحث</button></div></div>
    <div class="fl"><label>الرصيد $</label><input id="sBu" readonly dir="ltr"></div><div class="fl"><label>الرصيد د.ع</label><input id="sBi" readonly dir="ltr"></div>
   </div></div><div class="igw" style="max-height:58vh"><table id="sTb"><tr><td class="mut" style="padding:20px">اختر الحساب ثم «بحث»</td></tr></table></div>
   <div class="tots" style="grid-template-columns:1fr 1fr"><div class="fl"><label>الإجمالي د.ع</label><input id="sTi" readonly dir="ltr"></div><div class="fl"><label>الإجمالي $</label><input id="sTu" readonly dir="ltr"></div></div>
   <div class="fbar">${fk('bV', 'سند', '')}${fk('bPC', 'طباعة مخصصة', '')}${fk('bP', 'طباعة', 'F2')}${fk('bWa', 'إرسال واتساب', '')}${fk('bX', 'تصدير Excel', '')}${fk('bExit', 'خروج', 'Esc', 'exit')}</div></div>`;
  picker($('#sA'), { accounts: true, onPick: () => load() });
  let D = null;
  const load = async () => { const r = $('#sA').dataset.v; if (!r) return toast('اختر الحساب'); LS.set('stmtRef', r); LS.set('stmtRng', { from: $('#sF').value, to: $('#sT').value });
    try { D = await api(`/api/statement?ref=${encodeURIComponent(r)}&from=${$('#sF').value}&to=${$('#sT').value}`); } catch (e) { return toast(e.message); }
    const usd = D.rows.some(x => x.currency === 'USD') || D.openingUsd;
    $('#sTb').innerHTML = `<tr><th>التاريخ</th><th>رقم الوصل</th><th>نوع العملية</th><th>البيان</th><th class="n">مدين دينار</th><th class="n">دائن دينار</th><th class="n">الرصيد دينار</th>${usd ? '<th class="n">الحركة $</th><th class="n">الرصيد $</th>' : ''}<th>المستخدم</th></tr>
      <tr class="g"><td colspan=6>رصيد سابق</td><td class="n">${iqd(D.opening)}</td>${usd ? `<td></td><td class="n">${num(D.openingUsd, 2)}</td>` : ''}<td></td></tr>
      ${D.rows.map(x => `<tr class="click" data-rt="${x.ref_type || ''}" data-ri="${x.ref_id || ''}" data-j="${x.jid}"><td>${fmtD(x.date)}</td><td>${esc(x.doc_no || '')}</td><td>${esc(x.kind_ar || '')}</td><td>${esc(x.memo || x.jmemo || '')}</td><td class="n">${x.debit ? iqd(x.debit) : ''}</td><td class="n">${x.credit ? iqd(x.credit) : ''}</td><td class="n ${x.balance < 0 ? 'red' : ''}">${iqd(x.balance)}</td>${usd ? `<td class="n">${x.currency === 'USD' ? num(x.fc_debit - x.fc_credit, 2) : ''}</td><td class="n">${num(x.usdBalance, 2)}</td>` : ''}<td>${esc(x.user || '')}</td></tr>`).join('')}
      <tr class="tot"><td colspan=4>المجموع</td><td class="n">${iqd(D.totals.debit)}</td><td class="n">${iqd(D.totals.credit)}</td><td class="n">${iqd(D.closing)}</td>${usd ? `<td></td><td class="n">${num(D.closingUsd, 2)}</td>` : ''}<td></td></tr>`;
    $$('#sTb tr[data-j]').forEach(tr => tr.onclick = () => { const t = tr.dataset.rt, i = tr.dataset.ri; go(t === 'invoice' ? '#/invoice/' + i : t === 'voucher' ? '#/voucher/' + i : '#/journal/' + tr.dataset.j); });
    $('#sTi').value = iqd(D.closing); $('#sTu').value = num(D.closingUsd, 2); $('#sBi').value = iqd(D.closing); $('#sBu').value = num(D.closingUsd, 2); };
  const printIt = custom => { if (!D) return toast('اعرض الكشف أولاً'); const html = letterhead('كشف حساب', D.name, fmtD(D.from) + ' – ' + fmtD(D.to)) + $('#sTb').parentNode.innerHTML.replace(/class="click"/g, '') + `<p><b>الرصيد الختامي: ${iqd(D.closing)} د.ع${D.closingUsd ? ' — ' + num(D.closingUsd, 2) + ' $' : ''}</b></p>`;
    if (custom) doPrint(html); else { const p = $('#print'); p.innerHTML = `<div class="pdoc">${html}</div>`; setTimeout(() => window.print(), 60); } };
  $('#sGo').onclick = load; $('#bP').onclick = () => printIt(false); $('#bPC').onclick = () => printIt(true);
  $('#bX').onclick = () => { if (!D) return; csv([...$('#sTb').rows].map(r => [...r.cells].map(c => c.innerText.trim())), 'كشف-حساب-' + D.name); };
  $('#bV').onclick = () => { const r = $('#sA').dataset.v; go('#/vch/transfer/new' + (r ? '?ref=' + encodeURIComponent(r) : '')); };
  $('#bWa').onclick = () => { if (!D) return toast('اعرض الكشف أولاً'); const p = D.ref.startsWith('p:') ? M.parties.find(x => x.id == D.ref.slice(2)) : null; const l = waLink(p && p.phone, `${set('company_ar')}\nكشف حساب: ${D.name}\nللفترة ${D.from} – ${D.to}\nالرصيد: ${iqd(D.closing)} د.ع${D.closingUsd ? ' و ' + num(D.closingUsd, 2) + ' $' : ''}`); if (!l) return toast('لا يوجد رقم هاتف لهذا الحساب'); window.open(l, '_blank'); };
  $('#bExit').onclick = () => go('#/');
  setKeys({ search: load, print: () => printIt(false), exit: () => go('#/') });
  if (ref) load();
};
V2.r = (b, c) => { const nm = String(b || '').split('?')[0]; if (nm === 'statement') return go('#/stmt/' + encodeURIComponent('p:' + c)); if (nm === 'ledger') return go('#/stmt/' + encodeURIComponent('a:' + (c || set('acc_cash_iqd')))); if (nm === 'parties') return go('#/balances'); return pgReport(b, c); };

/* ---------- أرصدة العملاء ---------- */
V2.balances = async () => {
  setTitle('كشف أرصدة العملاء'); const f = LS.get('balF', { kind: 'customer', region: '', rep: '', cur: 'IQD', nonzero: 1 });
  const regions = [...new Set(M.parties.map(p => p.region).filter(Boolean))].sort();
  $('#view').innerHTML = `<div class="win"><div class="wb"><div class="fgrid">
    <div class="fl"><label>نوع العميل</label><select id="bK">${[['customer', 'زبائن'], ['supplier', 'موردون'], ['employee', 'موظفون'], ['other', 'جهات أخرى'], ['all', 'الكل']].map(([k, t]) => `<option value="${k}" ${f.kind === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="fl"><label>المحافظة / المنطقة</label><select id="bR"><option value="">الكل</option>${regions.map(r => `<option ${f.region === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>
    <div class="fl"><label>اسم المندوب</label><select id="bRp"><option value="">الكل</option>${M.parties.filter(p => p.kind === 'employee').map(p => `<option value="${p.id}" ${f.rep == p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
    <div class="fl"><label>عملة البحث</label><select id="bC"><option value="IQD" ${f.cur !== 'USD' ? 'selected' : ''}>دينار</option><option value="USD" ${f.cur === 'USD' ? 'selected' : ''}>دولار</option></select></div>
    <div class="fl"><label>بحث</label><input id="bQ" placeholder="الاسم أو الهاتف"></div>
    <label class="switch"><input type="checkbox" id="bNz" ${f.nonzero ? 'checked' : ''}> إخفاء الأرصدة الصفرية</label>
   </div></div><div class="igw" style="max-height:60vh"><table id="bT"></table></div>
   <div class="fbar">${fk('bWa', 'إرسال كشف حساب مباشر (واتساب)', '')}${fk('bMsg', 'إرسال رسالة خاصة', '')}${fk('bPC', 'طباعة مخصصة', 'F2')}${fk('bX', 'تصدير Excel', '')}${fk('bExit', 'خروج', 'Esc', 'exit')}</div></div>`;
  let rows = [];
  const draw = () => { const q = $('#bQ').value.trim(), usd = $('#bC').value === 'USD', rs = rows.filter(r => !q || (r.name + ' ' + (r.phone || '')).includes(q));
    $('#bT').innerHTML = `<tr><th style="width:30px"><input type="checkbox" id="bAll" style="width:auto"></th><th>#</th><th>اسم العميل</th><th class="n">الرصيد ${usd ? '$' : 'دينار'}</th><th class="n">${usd ? 'بالدينار' : 'بالدولار'}</th><th>الهاتف</th><th>اسم المندوب</th><th class="n">آخر تسديد (يوم)</th><th class="n">آخر فاتورة (يوم)</th><th>خيارات</th></tr>
      ${rs.map((r, i) => `<tr data-id="${r.id}"><td><input type="checkbox" class="bS" style="width:auto"></td><td>${i + 1}</td><td><b>${esc(r.name)}</b>${r.region ? `<div class="mut" style="font-size:12px">${esc(r.region)}</div>` : ''}</td><td class="n ${(usd ? r.usd : r.iqd) < 0 ? 'red' : ''}" style="background:#eef7e8">${usd ? num(r.usd, 2) : iqd(r.iqd)}</td><td class="n mut">${usd ? iqd(r.iqd) : (r.usd ? num(r.usd, 2) : '')}</td><td dir="ltr" style="text-align:right">${esc(r.phone || '')}</td><td>${esc(r.rep || '')}</td><td class="n">${r.pay_days == null ? '—' : r.pay_days}</td><td class="n">${r.inv_days == null ? '—' : r.inv_days}</td>
        <td style="white-space:nowrap"><a class="btn sm" href="#/stmt/${encodeURIComponent('p:' + r.id)}">كشف</a> ${r.phone ? `<button class="btn sm" data-wa="${r.id}">واتساب</button>` : ''}</td></tr>`).join('') || '<tr><td colspan=10 class="mut">لا توجد أرصدة</td></tr>'}
      <tr class="tot"><td colspan=3>المجموع (${rs.length})</td><td class="n">${usd ? num(rs.reduce((s, r) => s + r.usd, 0), 2) : iqd(rs.reduce((s, r) => s + r.iqd, 0))}</td><td class="n">${usd ? iqd(rs.reduce((s, r) => s + r.iqd, 0)) : num(rs.reduce((s, r) => s + r.usd, 0), 2)}</td><td colspan=5 class="mut">الرصيد الكلي بالدينار: ${iqd(rs.reduce((s, r) => s + r.bal, 0))}</td></tr>`;
    $('#bAll').onchange = e => $$('.bS').forEach(c => c.checked = e.target.checked);
    $$('#bT [data-wa]').forEach(b => b.onclick = () => sendWa([rows.find(r => r.id == b.dataset.wa)])); };
  const sel = () => $$('#bT tr[data-id]').filter(tr => tr.querySelector('.bS').checked).map(tr => rows.find(r => r.id == tr.dataset.id));
  const msgOf = r => (set('wa_msg') || 'السيد {name} المحترم\nرصيد حسابكم لدى {company}: {balance}\nمع التقدير').replace('{name}', r.name).replace('{company}', set('company_ar')).replace('{balance}', iqd(r.iqd) + ' د.ع' + (r.usd ? ' و ' + num(r.usd, 2) + ' $' : ''));
  function sendWa(list, custom) { list = list.filter(r => r && r.phone); if (!list.length) return toast('اختر حسابات لها أرقام هواتف');
    if (list.length === 1 && !custom) return window.open(waLink(list[0].phone, msgOf(list[0])), '_blank');
    dlg(`<h3>إرسال واتساب (${list.length})</h3>${custom ? '<div class="f"><label>نص الرسالة ({name} = الاسم، {balance} = الرصيد)</label><textarea id="waT">السيد {name} المحترم\n</textarea></div>' : ''}<p class="mut">اضغط على كل اسم لفتح المحادثة وإرسال الرسالة.</p><div class="lst"><table>${list.map(r => `<tr><td>${esc(r.name)}</td><td dir="ltr">${esc(r.phone)}</td><td><a class="btn sm lime" target="_blank" data-p="${r.id}">إرسال</a></td></tr>`).join('')}</table></div><div class="row" style="margin-top:10px"><button class="btn" onclick="closeDlg()">إغلاق</button></div>`);
    $$('#dlg a[data-p]').forEach(a => a.onclick = () => { const r = list.find(x => x.id == a.dataset.p); const t = custom ? $('#waT').value.replace('{name}', r.name).replace('{balance}', iqd(r.iqd) + ' د.ع') : msgOf(r); a.href = waLink(r.phone, t); a.textContent = '✓ أُرسل'; }); }
  const load = async () => { const ff = { kind: $('#bK').value, region: $('#bR').value, rep: $('#bRp').value, cur: $('#bC').value, nonzero: $('#bNz').checked ? 1 : 0 }; LS.set('balF', ff);
    try { const r = await api(`/api/party-balances?kind=${ff.kind}${ff.region ? '&region=' + encodeURIComponent(ff.region) : ''}${ff.rep ? '&rep_id=' + ff.rep : ''}${ff.nonzero ? '&nonzero=1' : ''}`); rows = r.rows; draw(); } catch (e) { toast(e.message); } };
  ['#bK', '#bR', '#bRp', '#bNz'].forEach(s => $(s).onchange = load); $('#bC').onchange = draw; $('#bQ').oninput = draw;
  $('#bWa').onclick = () => sendWa(sel().length ? sel() : []); $('#bMsg').onclick = () => sendWa(sel(), true);
  $('#bPC').onclick = () => doPrint(letterhead('كشف أرصدة ' + $('#bK').selectedOptions[0].text, '—', fmtD(today())) + $('#bT').outerHTML.replace(/<input[^>]*>/g, ''));
  $('#bX').onclick = () => csv([...$('#bT').rows].map(r => [...r.cells].slice(1, 9).map(c => c.innerText.trim())), 'أرصدة');
  $('#bExit').onclick = () => go('#/'); setKeys({ print: () => $('#bPC').click(), exit: () => go('#/') });
  load();
};

/* ---------- إضافة حساب (جهة أو حساب أستاذ) ---------- */
window.addAccountDlg = (kind, cb) => {
  const kinds = [['customer', 'زبون', 'sales'], ['supplier', 'مورد', 'purchases'], ['both', 'زبون ومورد', 'sales'], ['employee', 'موظف', 'gl'], ['other', 'جهة أخرى', 'gl'], ['gl', 'حساب مصروف / إيراد / صندوق', 'gl']].filter(k => P(k[2]));
  if (!kinds.length) return toast('ليست لديك صلاحية إضافة حسابات');
  const groups = M.accounts.filter(a => a.is_group && a.active && (a.code.length >= 2));
  dlg(`<h3>إضافة حساب</h3><div class="f"><label>نوع الحساب</label><select id="aK">${kinds.map(k => `<option value="${k[0]}" ${kind === k[0] ? 'selected' : ''}>${k[1]}</option>`).join('')}</select></div>
   <div id="aP"><div class="row" style="margin-top:8px"><div class="f"><label>الاسم *</label><input id="aN"></div><div class="f s"><label>الهاتف</label><input id="aPh" dir="ltr"></div></div>
    <div class="row" style="margin-top:8px"><div class="f s"><label>العملة</label><select id="aC">${curOpts('IQD')}</select></div><div class="f"><label>المحافظة / المنطقة</label><input id="aR" list="rgl"><datalist id="rgl">${[...new Set(M.parties.map(p => p.region).filter(Boolean))].map(r => `<option value="${esc(r)}">`).join('')}</datalist></div><div class="f"><label>العنوان</label><input id="aAd"></div></div></div>
   <div id="aG" class="hidden"><div class="row" style="margin-top:8px"><div class="f"><label>تحت الحساب الرئيسي</label><select id="aGp">${groups.map(a => `<option value="${a.code}" ${a.code === '39' ? 'selected' : ''}>${a.code} – ${esc(a.name)}</option>`).join('')}</select></div><div class="f"><label>اسم الحساب *</label><input id="aGn"></div></div></div>
   <div class="row" style="margin-top:12px"><button class="btn pri" id="aS">حفظ</button><button class="btn" onclick="closeDlg()">إلغاء</button></div>`);
  const sw = () => { const g = $('#aK').value === 'gl'; $('#aP').classList.toggle('hidden', g); $('#aG').classList.toggle('hidden', !g); }; $('#aK').onchange = sw; sw(); $('#aN').focus();
  $('#aS').onclick = async () => { const k = $('#aK').value;
    try {
      if (k === 'gl') { const par = $('#aGp').value, kids = M.accounts.filter(a => a.parent === par).map(a => a.code).sort((a, b) => Number(a) - Number(b)); const code = kids.length ? String(Number(kids[kids.length - 1]) + 1) : par + '1';
        if (!$('#aGn').value.trim()) return toast('اكتب اسم الحساب'); await post('/api/accounts', { code, name: $('#aGn').value.trim(), parent: par, type: acc(par).type }); await loadMeta(); closeDlg(); toast('أُضيف الحساب ' + code); cb && cb(null, code); return; }
      const r = await post('/api/parties', { kind: k, name: $('#aN').value, phone: $('#aPh').value, currency: $('#aC').value, region: $('#aR').value, address: $('#aAd').value, active: true });
      await loadMeta(); closeDlg(); toast('أُضيف الحساب'); cb && cb(r.id);
    } catch (e) { toast(e.message); } };
};

/* ---------- بطاقة العميل (زبون / مورد) ---------- */
V2.customer = async id => {
  if (!P('sales') && !P('purchases')) throw new Error('ليست لديك صلاحية');
  const p = id ? await api('/api/parties/' + id) : { kind: P('sales') ? 'customer' : 'supplier', currency: set('def_sale_cur') || 'IQD', active: 1, price_tier: 'r' };
  setTitle(id ? 'العميل: ' + p.name : 'إضافة عميل');
  const hasOpen = id && p.opening && p.opening.length;
  const kinds = [['customer', 'زبون'], ['supplier', 'مورد'], ['both', 'زبون ومورد'], ['other', 'جهة أخرى']];
  $('#view').innerHTML = `<div class="win" style="max-width:1000px;margin:auto"><div class="wb">
   <div class="fgrid"><div class="fl w2"><label>بحث</label><div class="ib"><input id="cQ" placeholder="اكتب الاسم ثم اختر (Enter) أو F5"><button class="btn sm" id="cQb">${ic('search', 14)}</button></div></div>
    <div class="fl"><label>العميل</label><div class="navs"><button id="nvF">|◀</button><button id="nvP">◀</button><span>${id ? '#' + id : 'جديد'}</span><button id="nvX">▶</button><button id="nvL">▶|</button></div></div></div>
   <div class="fgrid" style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--line)">
    <div class="fl req w2"><label>اسم العميل</label><input id="cN" value="${esc(p.name || '')}"></div>
    <div class="fl"><label>نوع العميل</label><select id="cK">${kinds.map(([k, t]) => `<option value="${k}" ${p.kind === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="fl"><label class="rq">مستوى الحماية</label><select id="cPr"><option value="">ضعيفة</option><option value="strong" ${p.protect === 'strong' ? 'selected' : ''}>قوية (التعديل للمدير فقط)</option></select></div>
    <div class="fl"><label class="rq">العملة الافتراضية</label><select id="cC">${curOpts(p.currency)}</select></div>
    <div class="fl"><label>نوع السعر</label><select id="cT">${Object.entries(TIERS).map(([k, v]) => `<option value="${k}" ${(p.price_tier || 'r') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div class="fl"><label>المندوب</label><select id="cRp"><option value="">—</option>${M.parties.filter(x => x.kind === 'employee' && x.active).map(x => `<option value="${x.id}" ${p.rep_id == x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
    <div class="fl"><label class="rq">الرصيد الافتتاحي $</label><input id="cOu" dir="ltr" inputmode="decimal" ${hasOpen ? 'disabled' : ''} placeholder="${hasOpen ? 'مُدخل سابقاً' : '0.00'}"></div>
    <div class="fl"><label class="rq">الرصيد الافتتاحي د.ع</label><input id="cOi" dir="ltr" inputmode="decimal" ${hasOpen ? 'disabled' : ''} placeholder="${hasOpen ? 'مُدخل سابقاً' : '0'}"></div>
    <div class="fl"><label>الباركود</label><input id="cB" dir="ltr" value="${esc(p.barcode || '')}"></div>
    <div class="fl"><label>رقم الهاتف</label><input id="cPh" dir="ltr" value="${esc(p.phone || '')}"></div>
    <div class="fl"><label>هاتف آخر</label><input id="cPh2" dir="ltr" value="${esc(p.phone2 || '')}"></div>
    <div class="fl"><label>المحافظة / المنطقة</label><input id="cRg" list="rgl2" value="${esc(p.region || '')}"><datalist id="rgl2">${[...new Set(M.parties.map(x => x.region).filter(Boolean))].map(r => `<option value="${esc(r)}">`).join('')}</datalist></div>
    <div class="fl w2"><label>العنوان</label><input id="cAd" value="${esc(p.address || '')}"></div>
    <div class="fl"><label>التصنيف</label><input id="cCat" list="ccl" value="${esc(p.category || '')}"><datalist id="ccl">${[...new Set(M.parties.map(x => x.category).filter(Boolean))].map(r => `<option value="${esc(r)}">`).join('')}</datalist></div>
    <div class="fl"><label class="rq">حد الدين للعميل</label><input id="cL" dir="ltr" inputmode="decimal" value="${p.credit_limit || ''}" placeholder="بالدينار"></div>
    <div class="fl"><label>نسبة الخصم %</label><input id="cD" dir="ltr" inputmode="decimal" value="${p.discount_pct || ''}"></div>
    <div class="fl w2"><label class="rq">الحساب الرئيسي</label><select id="cAc"><option value="">تلقائي حسب النوع</option>${accOpts(p.account_code, a => a.type === 'asset' || a.type === 'liability')}</select></div>
    <div class="fl w2"><label>الملاحظات</label><input id="cNo" value="${esc(p.notes || '')}"></div>
    <label class="switch"><input type="checkbox" id="cA" ${p.active ? 'checked' : ''}> فعّال</label>
    ${id ? `<div class="fl"><label>الرصيد</label><b class="${p.balance > 0 ? 'red' : 'grn'}" style="direction:ltr">${iqd(p.balance)} د.ع${p.balance_usd ? ' · ' + num(p.balance_usd, 2) + ' $' : ''}</b></div>` : ''}
   </div></div>
   <div class="fbar">${fk('bQuick', 'الإضافة السريعة', '')}${fk('bSrch', 'بحث', 'F5')}${fk('bNew', 'جديد', 'F4')}${fk('bSave', 'حفظ', 'F1', 'pri')}${fk('bDel', 'حذف', 'F3', 'red', !id)}${id ? fk('bSt', 'كشف حساب', '') + fk('bInv', 'فاتورة', '') : ''}${fk('bList', 'أرصدة العملاء', '')}${fk('bExit', 'خروج', 'Esc', 'exit')}</div></div>`;
  const list = () => M.parties.filter(x => ['customer', 'supplier', 'both', 'other'].includes(x.kind)).sort((a, b) => a.id - b.id);
  const nav = dir => { const l = list(); if (!l.length) return; const i = id ? l.findIndex(x => x.id == id) : -1; const n = dir === 'first' ? l[0] : dir === 'last' ? l[l.length - 1] : dir === 'prev' ? l[i > 0 ? i - 1 : 0] : l[i < 0 ? 0 : Math.min(l.length - 1, i + 1)]; if (n && n.id != id) go('#/customer/' + n.id); };
  $('#nvF').onclick = () => nav('first'); $('#nvP').onclick = () => nav('prev'); $('#nvX').onclick = () => nav('next'); $('#nvL').onclick = () => nav('last');
  picker($('#cQ'), { kinds: ['customer', 'supplier', 'both', 'other'], onPick: v => go('#/customer/' + v.slice(2)) });
  $('#cQb').onclick = () => $('#cQ').focus();
  const save = async () => {
    const b = { id: id || undefined, kind: $('#cK').value, name: $('#cN').value, protect: $('#cPr').value, currency: $('#cC').value, price_tier: $('#cT').value, rep_id: $('#cRp').value || null, barcode: $('#cB').value, phone: $('#cPh').value, phone2: $('#cPh2').value,
      region: $('#cRg').value, address: $('#cAd').value, category: $('#cCat').value, credit_limit: $('#cL').value || null, discount_pct: $('#cD').value || null, account_code: $('#cAc').value || null, notes: $('#cNo').value, active: $('#cA').checked,
      open_iqd: Number($('#cOi').value) || 0, open_usd: Number($('#cOu').value) || 0 };
    try { const r = await post('/api/parties', b); await loadMeta(); toast('تم الحفظ'); go('#/customer/' + r.id); } catch (e) { toast(e.message); } };
  const del = async () => { if (!id) return; if (!(await confirmDlg('حذف العميل', `حذف «${esc(p.name)}»؟ إذا كانت له حركات سيُعطَّل فقط.`, 'حذف'))) return;
    try { const r = await post(`/api/parties/${id}/delete`); await loadMeta(); toast(r.disabled ? 'للحساب حركات — عُطّل بدلاً من الحذف' : 'حُذف الحساب'); go('#/customer'); } catch (e) { toast(e.message); } };
  $('#bSave').onclick = save; $('#bDel').onclick = del; $('#bNew').onclick = () => go('#/customer'); $('#bSrch').onclick = () => $('#cQ').focus(); $('#bQuick').onclick = () => addAccountDlg('customer', i => go('#/customer/' + i));
  if ($('#bSt')) { $('#bSt').onclick = () => go('#/stmt/' + encodeURIComponent('p:' + id)); $('#bInv').onclick = () => openInv(p.kind === 'supplier' ? 'purchase' : 'sale', { party_id: p.id }); }
  $('#bList').onclick = () => go('#/balances'); $('#bExit').onclick = () => go('#/');
  setKeys({ save, del, new: () => go('#/customer'), search: () => $('#cQ').focus(), exit: () => go('#/') });
  if (!id) $('#cN').focus();
};
V2.parties = kind => kind === 'employee' ? go('#/employees') : pgParties(kind);
