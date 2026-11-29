'use strict';
/* =====================================================================
 * المستخدمون، الموظفون، الإعدادات المتقدمة، الأقساط، بطاقة المادة، الأسعار، الجرد
 * ===================================================================== */
/* ترويسة الطباعة مع شعار الشركة (مرجعها الملف التعريفي للشركة) */
window.letterhead = function (title, no, date) {
  const lg = logoUrl();
  return `<div class="ph"><div class="co"><div style="display:flex;gap:10px;align-items:center">${lg ? `<img src="${esc(lg)}" style="max-height:58px;max-width:120px;object-fit:contain">` : ''}<div><b>${esc(set('company_ar'))}</b><small dir="ltr" style="text-align:right">${esc(set('company_en'))}</small><small>${esc(set('company_address'))}${set('company_phone') ? ' · ' + esc(set('company_phone')) : ''}</small></div></div></div><div class="ti"><b>${esc(title)}</b><div>رقم: ${esc(no)}</div><div>التاريخ: ${esc(date)}</div></div></div>`;
};

/* ---------- المستخدمون ---------- */
V2.users2 = async uid => {
  if (!isAdmin()) throw new Error('للمدير فقط');
  setTitle('المستخدمين'); const us = await api('/api/users'); const u = uid ? us.find(x => x.id == uid) || {} : { role: 'accountant', active: 1 };
  $('#view').innerHTML = `<div class="win" style="max-width:1100px;margin:auto"><div class="wb"><div class="fgrid">
    <div class="fl"><label>#</label><input value="${u.id || 'جديد'}" disabled></div>
    <div class="fl req"><label>اسم المستخدم</label><input id="uU" dir="ltr" value="${esc(u.username || '')}"></div>
    <div class="fl"><label>الاسم الكامل</label><input id="uN" value="${esc(u.name || '')}"></div>
    <div class="fl"><label>الوظيفة</label><input id="uJ" value="${esc(u.job || '')}" placeholder="محاسب، كاشير…"></div>
    <div class="fl req"><label>الصلاحيات (الدور)</label><select id="uR">${Object.entries(M.roles).map(([k, v]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
    <div class="fl ${u.id ? '' : 'req'}"><label>كلمة المرور</label><input id="uP" type="password" placeholder="${u.id ? 'اتركها فارغة لعدم التغيير' : '8 أحرف على الأقل'}"></div>
    <div class="fl"><label>الصندوق</label><select id="uB"><option value="">الافتراضي</option>${accOpts(u.cash_account, a => /^18/.test(a.code))}</select></div>
    <div class="fl"><label class="rq">المندوب الافتراضي</label><select id="uRp"><option value="">غير محدد</option>${M.parties.filter(p => p.kind === 'employee').map(p => `<option value="${p.id}" ${u.rep_id == p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
    <div class="fl"><label class="rq">المخزن الافتراضي</label><select id="uW"><option value="">غير محدد</option>${whOpts(u.warehouse_id)}</select></div>
    <div class="fl"><label class="rq">نوع السعر الافتراضي</label><select id="uT"><option value="">غير محدد</option>${Object.entries(TIERS).map(([k, v]) => `<option value="${k}" ${u.price_tier === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <label class="switch"><input type="checkbox" id="uA" ${u.active ? 'checked' : ''}> فعّال</label>
   </div></div>
   <div class="fbar">${fk('bNew', 'جديد', 'F4')}${fk('bSave', 'حفظ', 'F1', 'pri')}${fk('bDel', 'حذف', 'F3', 'red', !u.id)}${fk('bRoles', 'الأدوار والمهام', '')}${fk('bExit', 'خروج', 'Esc', 'exit')}</div></div>
   <div class="card tw" style="max-width:1100px;margin:10px auto"><table><tr><th>#</th><th>اسم المستخدم</th><th>الاسم</th><th>الوظيفة</th><th>الدور</th><th>الصندوق</th><th>المخزن</th><th>الحالة</th></tr>
   ${us.map(x => `<tr class="click ${x.id == uid ? 'sel' : ''}" onclick="go('#/users2/${x.id}')"><td>${x.id}</td><td dir="ltr" style="text-align:right">${esc(x.username)}</td><td>${esc(x.name || '')}</td><td>${esc(x.job || '')}</td><td>${esc(M.roles[x.role] || x.role)}</td><td>${esc(x.cash_name || '')}</td><td>${esc(x.warehouse || '')}</td><td>${x.active ? '<span class="pill ok">فعّال</span>' : '<span class="pill bad">معطّل</span>'}</td></tr>`).join('')}</table></div>`;
  const save = async () => { try { await post('/api/users', { id: u.id, username: $('#uU').value, name: $('#uN').value, job: $('#uJ').value, role: $('#uR').value, password: $('#uP').value || undefined, cash_account: $('#uB').value, rep_id: $('#uRp').value, warehouse_id: $('#uW').value, price_tier: $('#uT').value, active: $('#uA').checked });
    toast('تم الحفظ'); if (u.id === M.user.id) await loadMeta(); const l = await api('/api/users'); const n = l.find(x => x.username.toLowerCase() === $('#uU').value.trim().toLowerCase()); go('#/users2/' + (n ? n.id : '')); } catch (e) { toast(e.message); } };
  const del = async () => { if (!u.id) return; if (!(await confirmDlg('حذف المستخدم', `حذف «${esc(u.username)}»؟ إذا كانت له عمليات مسجلة سيُعطَّل فقط.`, 'حذف'))) return; try { const r = await post(`/api/users/${u.id}/delete`); toast(r.disabled ? 'عُطّل المستخدم (له عمليات مسجلة)' : 'حُذف المستخدم'); go('#/users2'); } catch (e) { toast(e.message); } };
  $('#bSave').onclick = save; $('#bDel').onclick = del; $('#bNew').onclick = () => go('#/users2'); $('#bRoles').onclick = () => go('#/users'); $('#bExit').onclick = () => go('#/');
  setKeys({ save, del, new: () => go('#/users2'), exit: () => go('#/') });
};

/* ---------- الموظفون ---------- */
const emps = () => M.parties.filter(p => p.kind === 'employee');
const empOpts = sel => '<option value="">— اختر —</option>' + emps().filter(p => p.active || p.id == sel).map(p => `<option value="${p.id}" ${p.id == sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
V2.employees = async eid => {
  if (!P('gl')) throw new Error('ليست لديك صلاحية'); setTitle('بيانات الموظفين');
  const e = eid ? M.parties.find(p => p.id == eid) || {} : { active: 1 };
  $('#view').innerHTML = `<div class="win" style="max-width:1100px;margin:auto"><div class="wb"><div class="fgrid">
    <div class="fl req w2"><label>اسم الموظف</label><input id="eN" value="${esc(e.name || '')}"></div><div class="fl"><label>الوظيفة</label><input id="eJ" value="${esc(e.job || '')}"></div>
    <div class="fl"><label>الهاتف</label><input id="ePh" dir="ltr" value="${esc(e.phone || '')}"></div><div class="fl"><label>الراتب الشهري</label><input id="eS" dir="ltr" inputmode="decimal" value="${e.salary || ''}"></div>
    <div class="fl"><label>تاريخ التعيين</label><input id="eH" type="date" value="${esc(e.hire_date || '')}"></div><div class="fl w2"><label>العنوان</label><input id="eAd" value="${esc(e.address || '')}"></div>
    <div class="fl w2"><label>ملاحظات</label><input id="eNo" value="${esc(e.notes || '')}"></div>
    <label class="switch"><input type="checkbox" id="eR" ${e.is_rep ? 'checked' : ''}> مندوب مبيعات</label><label class="switch"><input type="checkbox" id="eA" ${e.active ? 'checked' : ''}> فعّال</label>
   </div></div><div class="fbar">${fk('bNew', 'جديد', 'F4')}${fk('bSave', 'حفظ', 'F1', 'pri')}${eid ? fk('bSt', 'كشف حساب الموظف', '') + fk('bPay', 'صرف مبلغ / سلفة', '') : ''}${fk('bExit', 'خروج', 'Esc', 'exit')}</div></div>
   <div class="card tw" style="max-width:1100px;margin:10px auto"><table><tr><th>الاسم</th><th>الوظيفة</th><th>الهاتف</th><th class="n">الراتب</th><th>التعيين</th><th>مندوب</th><th>الحالة</th></tr>
   ${emps().map(x => `<tr class="click ${x.id == eid ? 'sel' : ''}" onclick="go('#/employees/${x.id}')"><td><b>${esc(x.name)}</b></td><td>${esc(x.job || '')}</td><td dir="ltr" style="text-align:right">${esc(x.phone || '')}</td><td class="n">${x.salary ? iqd(x.salary) : ''}</td><td>${fmtD(x.hire_date)}</td><td>${x.is_rep ? '✓' : ''}</td><td>${x.active ? '' : '<span class="pill bad">معطّل</span>'}</td></tr>`).join('') || '<tr><td colspan=7 class="mut">لا يوجد موظفون</td></tr>'}</table></div>`;
  const save = async () => { try { const r = await post('/api/parties', { id: e.id, kind: 'employee', name: $('#eN').value, job: $('#eJ').value, phone: $('#ePh').value, salary: $('#eS').value || null, hire_date: $('#eH').value || null, address: $('#eAd').value, notes: $('#eNo').value, is_rep: $('#eR').checked, active: $('#eA').checked });
    await loadMeta(); toast('تم الحفظ'); go('#/employees/' + r.id); } catch (er) { toast(er.message); } };
  $('#bSave').onclick = save; $('#bNew').onclick = () => go('#/employees'); $('#bExit').onclick = () => go('#/');
  if ($('#bSt')) { $('#bSt').onclick = () => go('#/stmt/' + encodeURIComponent('p:' + eid)); $('#bPay').onclick = () => go('#/vch/payment/new?party=' + eid); }
  setKeys({ save, new: () => go('#/employees'), exit: () => go('#/') });
};
V2.empadds = async () => {
  if (!P('gl')) throw new Error('ليست لديك صلاحية'); setTitle('المبالغ المضافة (مكافآت واستقطاعات)'); const m = LS.get('payM', today().slice(0, 7)); const rows = await api('/api/emp-adds?month=' + m);
  $('#view').innerHTML = `<div class="win" style="max-width:1000px;margin:auto"><div class="wb"><div class="fgrid">
    <div class="fl"><label>الشهر</label><input type="month" id="mM" value="${m}"></div><div class="fl req"><label>الموظف</label><select id="mE">${empOpts()}</select></div>
    <div class="fl"><label>النوع</label><select id="mK"><option value="bonus">مكافأة / مبلغ مضاف</option><option value="deduction">استقطاع</option></select></div>
    <div class="fl req"><label>المبلغ</label><input id="mA" dir="ltr" inputmode="decimal"></div><div class="fl"><label>التاريخ</label><input type="date" id="mD" value="${today()}"></div><div class="fl w2"><label>البيان</label><input id="mN"></div>
   </div></div><div class="fbar">${fk('bSave', 'إضافة', 'F1', 'pri')}${fk('bPay', 'حساب الرواتب', '')}${fk('bExit', 'خروج', 'Esc', 'exit')}</div></div>
   <div class="card tw" style="max-width:1000px;margin:10px auto"><table><tr><th>التاريخ</th><th>الموظف</th><th>النوع</th><th class="n">المبلغ</th><th>البيان</th><th>الحالة</th><th></th></tr>
   ${rows.map(r => `<tr><td>${fmtD(r.date)}</td><td>${esc(r.emp)}</td><td>${r.kind === 'bonus' ? '<span class="pill ok">مكافأة</span>' : '<span class="pill bad">استقطاع</span>'}</td><td class="n">${iqd(r.amount)}</td><td>${esc(r.notes || '')}</td><td>${r.payroll_id ? 'دخلت في الرواتب' : 'معلّقة'}</td><td>${r.payroll_id ? '' : `<button class="btn sm red" data-del="${r.id}">حذف</button>`}</td></tr>`).join('') || '<tr><td colspan=7 class="mut">لا توجد مبالغ لهذا الشهر</td></tr>'}</table></div>`;
  $('#mM').onchange = e => { LS.set('payM', e.target.value); route(); };
  const save = async () => { try { await post('/api/emp-adds', { emp_id: $('#mE').value, kind: $('#mK').value, amount: $('#mA').value, date: $('#mD').value, notes: $('#mN').value }); toast('أُضيف'); route(); } catch (e) { toast(e.message); } };
  $('#bSave').onclick = save; $('#bPay').onclick = () => go('#/payroll'); $('#bExit').onclick = () => go('#/');
  $$('[data-del]').forEach(b => b.onclick = async () => { try { await post(`/api/emp-adds/${b.dataset.del}/delete`); route(); } catch (e) { toast(e.message); } });
  setKeys({ save, exit: () => go('#/') });
};
V2.payroll = async () => {
  if (!P('gl')) throw new Error('ليست لديك صلاحية'); setTitle('حساب رواتب الموظفين'); const m = LS.get('payM', today().slice(0, 7)); const d = await api('/api/payroll?month=' + m);
  const tot = d.preview.reduce((s, r) => s + r.net, 0), done = d.runs.find(r => r.month === m && r.status === 'posted');
  $('#view').innerHTML = `<div class="win" style="max-width:1100px;margin:auto"><div class="tbar"><div class="fl"><label>الشهر</label><input type="month" id="pM" value="${m}"></div><div class="fl"><label>تاريخ القيد</label><input type="date" id="pD" value="${today()}"></div>
    ${done ? `<span class="vtag">رواتب هذا الشهر مرحّلة (${iqd(done.total)})</span>` : ''}</div>
   <div class="wb"><div class="tw"><table><tr><th>الموظف</th><th>الوظيفة</th><th class="n">أيام الحضور</th><th class="n">الراتب</th><th class="n">المكافآت</th><th class="n">الاستقطاعات</th><th class="n">الصافي</th><th></th></tr>
    ${d.preview.map(r => `<tr><td><b>${esc(r.name)}</b></td><td>${esc(r.job || '')}</td><td class="n">${r.days}</td><td class="n">${iqd(r.salary)}</td><td class="n grn">${r.bonus ? iqd(r.bonus) : ''}</td><td class="n red">${r.deduction ? iqd(r.deduction) : ''}</td><td class="n"><b>${iqd(r.net)}</b></td><td><a class="btn sm" href="#/vch/payment/new?party=${r.emp_id}">صرف الراتب</a></td></tr>`).join('') || '<tr><td colspan=8 class="mut">لا يوجد موظفون فعّالون — أضفهم من «بيانات الموظفين»</td></tr>'}
    <tr class="tot"><td colspan=6>المجموع</td><td class="n">${iqd(tot)}</td><td></td></tr></table></div>
    <p class="mut">الاحتساب يسجّل قيد الرواتب: مدين «${esc(accName(set('acc_salaries')))}» ودائن حساب كل موظف. ثم يُصرف الراتب بسند صرف للموظف (يُخصم منه ما أخذه سلفاً).</p></div>
   <div class="fbar">${fk('bRun', 'احتساب وترحيل الرواتب', 'F1', 'pri', !!done)}${fk('bAdd', 'المبالغ المضافة', '')}${fk('bExit', 'خروج', 'Esc', 'exit')}</div></div>
   <div class="card" style="max-width:1100px;margin:10px auto"><h3>الرواتب المرحّلة</h3><table><tr><th>الشهر</th><th>التاريخ</th><th class="n">المجموع</th><th>بواسطة</th><th>الحالة</th><th></th></tr>${d.runs.map(r => `<tr class="${r.status === 'void' ? 'void' : ''}"><td>${r.month}</td><td>${fmtD(r.date)}</td><td class="n">${iqd(r.total)}</td><td>${esc(r.created_by)}</td><td>${st(r.status)}</td><td>${r.journal_id ? `<a class="btn sm" href="#/journal/${r.journal_id}">القيد</a>` : ''} ${r.status === 'posted' && P('void') ? `<button class="btn sm red" data-v="${r.id}">إلغاء</button>` : ''}</td></tr>`).join('') || '<tr><td colspan=6 class="mut">لا توجد</td></tr>'}</table></div>`;
  $('#pM').onchange = e => { LS.set('payM', e.target.value); route(); };
  const run = async () => { if (done) return; if (!(await confirmDlg('ترحيل الرواتب', `ترحيل رواتب شهر ${m} بمجموع ${iqd(tot)} د.ع؟`, 'ترحيل'))) return; try { await post('/api/payroll', { month: m, date: $('#pD').value }); toast('رُحّلت الرواتب'); route(); } catch (e) { toast(e.message); } };
  $('#bRun').onclick = run; $('#bAdd').onclick = () => go('#/empadds'); $('#bExit').onclick = () => go('#/');
  $$('[data-v]').forEach(b => b.onclick = async () => { const r = await ask('إلغاء الرواتب', 'السبب'); if (!r) return; try { await post(`/api/payroll/${b.dataset.v}/void`, { reason: r }); route(); } catch (e) { toast(e.message); } });
  setKeys({ save: run, exit: () => go('#/') });
};
V2.attendance = async () => {
  if (!P('gl')) throw new Error('ليست لديك صلاحية'); setTitle('الحضور والانصراف'); const m = LS.get('attM', today().slice(0, 7)); const d = await api('/api/attendance?month=' + m);
  const now = new Date().toTimeString().slice(0, 5);
  $('#view').innerHTML = `<div class="win" style="max-width:1100px;margin:auto"><div class="wb"><div class="fgrid">
    <div class="fl"><label>الشهر</label><input type="month" id="aM" value="${m}"></div><div class="fl req"><label>الموظف</label><select id="aE">${empOpts()}</select></div><div class="fl"><label>التاريخ</label><input type="date" id="aD" value="${today()}"></div>
    <div class="fl"><label>الحضور</label><input type="time" id="aI" value="${now}"></div><div class="fl"><label>الانصراف</label><input type="time" id="aO"></div><div class="fl w2"><label>ملاحظات</label><input id="aN"></div>
   </div><p class="mut" style="margin:6px 0 0">الحضور الميداني بالباركود والسيلفي يُسجَّل في منظومة ERP؛ هنا سجل يدوي يُستعمل في احتساب الرواتب.</p></div>
   <div class="fbar">${fk('bSave', 'تسجيل', 'F1', 'pri')}${fk('bExit', 'خروج', 'Esc', 'exit')}</div></div>
   <div class="row" style="max-width:1100px;margin:10px auto;align-items:flex-start"><div class="card tw" style="flex:2;min-width:320px"><table><tr><th>التاريخ</th><th>الموظف</th><th>الحضور</th><th>الانصراف</th><th>ملاحظات</th><th></th></tr>
    ${d.rows.map(r => `<tr><td>${fmtD(r.date)}</td><td>${esc(r.emp)}</td><td dir="ltr">${esc(r.time_in || '')}</td><td dir="ltr">${esc(r.time_out || '')}</td><td>${esc(r.notes || '')}</td><td><button class="btn sm red" data-del="${r.id}">حذف</button></td></tr>`).join('') || '<tr><td colspan=6 class="mut">لا يوجد</td></tr>'}</table></div>
    <div class="card" style="flex:1;min-width:220px"><h3>أيام الحضور</h3><table>${d.summary.map(s => `<tr><td>${esc(s.name)}</td><td class="n"><b>${s.days}</b></td></tr>`).join('')}</table></div></div>`;
  $('#aM').onchange = e => { LS.set('attM', e.target.value); route(); };
  const save = async () => { try { await post('/api/attendance', { emp_id: $('#aE').value, date: $('#aD').value, time_in: $('#aI').value, time_out: $('#aO').value, notes: $('#aN').value }); toast('سُجّل'); route(); } catch (e) { toast(e.message); } };
  $('#bSave').onclick = save; $('#bExit').onclick = () => go('#/');
  $$('[data-del]').forEach(b => b.onclick = async () => { await post(`/api/attendance/${b.dataset.del}/delete`); route(); });
  setKeys({ save, exit: () => go('#/') });
};

/* ---------- الأقساط والمتأخرون ---------- */
V2.installments = async tab => {
  setTitle('الأقساط والمتأخرين'); tab = tab || 'due';
  const T = [['due', 'المستحقة لغاية اليوم'], ['late', 'المتأخرة'], ['all', 'كل الأقساط'], ['paid', 'المسددة']];
  const d = await api('/api/installments?status=' + tab);
  $('#view').innerHTML = `<div class="win"><div class="tbar">${T.map(([k, t]) => `<button class="fk ${k === tab ? 'pri' : ''}" onclick="go('#/installments/${k}')">${t}</button>`).join('')}<button class="fk" onclick="openReport('a_late')">العملاء المتأخرون عن التسديد</button><button class="fk" onclick="openReport('a_due')">فواتير مستحقة التسديد</button><span style="flex:1"></span><button class="fk exit" onclick="go('#/')">خروج</button></div>
   <div class="tw" style="max-height:66vh"><table><tr><th>الزبون</th><th>الهاتف</th><th>الفاتورة</th><th>القسط</th><th>الاستحقاق</th><th class="n">المبلغ</th><th class="n">المسدد</th><th class="n">المتبقي</th><th class="n">التأخير (يوم)</th><th></th></tr>
   ${d.rows.map(r => `<tr><td><b>${esc(r.party || '')}</b></td><td dir="ltr" style="text-align:right">${esc(r.phone || '')}</td><td><a href="#/invoice/${r.invoice_id}">${esc(r.inv_no)}</a></td><td>${r.seq}</td><td>${fmtD(r.due_date)}</td><td class="n">${money(r.amount, r.currency)}</td><td class="n">${num(r.paid)}</td><td class="n"><b>${num(r.remain)}</b></td><td class="n ${r.late ? 'red' : ''}">${r.late || ''}</td>
     <td style="white-space:nowrap">${r.remain > 0.004 && P('gl') ? `<button class="btn sm lime" data-pay="${r.id}">تسديد</button>` : ''} ${r.phone && r.remain > 0.004 ? `<button class="btn sm" data-wa="${r.id}">تذكير</button>` : ''}</td></tr>`).join('') || '<tr><td colspan=10 class="mut">لا توجد أقساط</td></tr>'}
   <tr class="tot"><td colspan=7>المجموع (${d.rows.length})</td><td class="n">${num(d.rows.reduce((s, r) => s + r.remain, 0))}</td><td colspan=2></td></tr></table></div></div>`;
  $$('[data-pay]').forEach(b => b.onclick = () => { const r = d.rows.find(x => x.id == b.dataset.pay);
    dlg(`<h3>تسديد القسط ${r.seq} — ${esc(r.party)}</h3><div class="row"><div class="f s"><label>المبلغ</label><input id="ipA" dir="ltr" value="${r.remain}"></div><div class="f s"><label>التاريخ</label><input type="date" id="ipD" value="${today()}"></div><div class="f"><label>الصندوق</label><select id="ipB">${accOpts(M.user.cash_account || set(r.currency === 'USD' ? 'acc_cash_usd' : 'acc_cash_iqd'), a => /^18/.test(a.code))}</select></div></div>
     <div class="row" style="margin-top:12px"><button class="btn pri" id="ipS">تسديد وإصدار سند قبض</button><button class="btn" onclick="closeDlg()">إلغاء</button></div>`);
    $('#ipS').onclick = async () => { try { const x = await post(`/api/installments/${r.id}/pay`, { amount: Number($('#ipA').value), date: $('#ipD').value, cash_account: $('#ipB').value }); closeDlg(); toast('سُدّد القسط'); if (await confirmDlg('طباعة', 'طباعة سند القبض؟', 'طباعة')) printVoucher(x.voucher_id); route(); } catch (e) { toast(e.message); } }; });
  $$('[data-wa]').forEach(b => b.onclick = () => { const r = d.rows.find(x => x.id == b.dataset.wa); window.open(waLink(r.phone, `السيد ${r.party} المحترم\nنذكّركم بالقسط رقم ${r.seq} من الفاتورة ${r.inv_no} بمبلغ ${num(r.remain)} المستحق بتاريخ ${fmtD(r.due_date)}.\n${set('company_ar')}`), '_blank'); });
  setKeys({ exit: () => go('#/') });
};

/* ---------- بطاقة المادة ---------- */
window.itemForm = id => go('#/item/' + (id || 'new'));
V2.item = async id => {
  if (!P('store')) throw new Error('ليست لديك صلاحية'); id = id && id !== 'new' ? Number(id) : null;
  const i = id ? M.items.find(x => x.id === id) : { stock: 1, active: 1, unit: 'قطعة', sale_currency: 'IQD' }; if (id && !i) throw new Error('المادة غير موجودة');
  setTitle(id ? 'المادة: ' + i.name : 'إضافة مادة'); let lv = null; if (id && i.stock) try { lv = await api('/api/stock-level?item_id=' + id); } catch (_) {}
  const hideCost = setOn('opt_hide_cost') && !isAdmin(), PU = ['كارتون', 'ربطة', 'سكيبة', 'صندوق', 'كيس', 'لفة', 'باكيت'];
  $('#view').innerHTML = `<div class="win" style="max-width:1000px;margin:auto"><div class="wb"><div class="fgrid">
    <div class="fl"><label>المادة</label><div class="navs"><button id="nvF">|◀</button><button id="nvP">◀</button><span>${id ? '#' + id : 'جديدة'}</span><button id="nvX">▶</button><button id="nvL">▶|</button></div></div>
    <div class="fl w2"><label>بحث</label><input id="iQ" placeholder="اسم المادة أو الرمز أو الباركود ثم Enter"></div></div>
   <div class="fgrid" style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--line)">
    <div class="fl req w2"><label>اسم المادة</label><input id="iN" value="${esc(i.name || '')}"></div>
    <div class="fl"><label>الرمز</label><input id="iC" dir="ltr" value="${esc(i.code || '')}"></div>
    <div class="fl"><label>الباركود</label><div class="ib"><input id="iB" dir="ltr" value="${esc(i.barcode || '')}"><button class="btn sm" id="iBg" title="توليد باركود">↻</button></div></div>
    <div class="fl"><label>المجموعة</label><input id="iG" list="grl" value="${esc(i.grp || '')}"><datalist id="grl">${[...new Set(M.items.map(x => x.grp).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div class="fl"><label>التصنيف / الفئة</label><input id="iCat" list="cal" value="${esc(i.category || '')}"><datalist id="cal">${[...new Set(['ألواح شمسية', 'انفرترات', 'بطاريات', 'هياكل', 'كيبلات', 'قواطع وحمايات', 'ملحقات', 'خدمات'].concat(M.items.map(x => x.category).filter(Boolean)))].map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div class="fl"><label>النوع</label><select id="iS"><option value="1" ${i.stock ? 'selected' : ''}>مادة مخزنية</option><option value="0" ${!i.stock ? 'selected' : ''}>خدمة (بلا مخزون)</option></select></div>
    <div class="fl"><label>الوحدة</label><input id="iU" list="unl" value="${esc(i.unit || 'قطعة')}"><datalist id="unl">${['قطعة', 'متر', 'كغم', 'لتر', 'متر مربع', 'مجموعة', 'خدمة'].map(u => `<option value="${u}">`).join('')}</datalist></div>
    <div class="fl"><label>وحدة التعبئة</label><select id="iPu"><option value="">لا يوجد</option>${PU.concat(i.pack_unit && !PU.includes(i.pack_unit) ? [i.pack_unit] : []).map(u => `<option ${u === i.pack_unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></div>
    <div class="fl"><label>العدد في التعبئة</label><input id="iPq" type="number" min="2" dir="ltr" value="${i.pack_qty || ''}"></div>
    <div class="fl"><label>سعر المفرد</label><input id="iP1" dir="ltr" inputmode="decimal" value="${i.sale_price ?? ''}"></div><div class="fl"><label>سعر الجملة</label><input id="iP2" dir="ltr" inputmode="decimal" value="${i.price_wholesale ?? ''}"></div><div class="fl"><label>سعر الوكيل</label><input id="iP3" dir="ltr" inputmode="decimal" value="${i.price_agent ?? ''}"></div>
    <div class="fl"><label>عملة السعر</label><select id="iPc">${curOpts(i.sale_currency)}</select></div>
    <div class="fl"><label>حد الطلب</label><input id="iM" dir="ltr" inputmode="decimal" value="${i.min_qty ?? ''}"></div><div class="fl"><label>رقم الرف</label><input id="iSh" value="${esc(i.shelf || '')}"></div><div class="fl"><label>تاريخ الانتهاء</label><input id="iE" type="date" value="${esc(i.expiry || '')}"></div>
    <div class="fl w2"><label>حساب المخزون</label><select id="iIa"><option value="">الافتراضي</option>${accOpts(i.inv_account, a => /^13/.test(a.code))}</select></div><div class="fl w2"><label>حساب الإيراد</label><select id="iRa"><option value="">الافتراضي</option>${accOpts(i.revenue_account, a => a.type === 'revenue')}</select></div>
    <div class="fl w2"><label>ملاحظات</label><input id="iNo" value="${esc(i.notes || '')}"></div><label class="switch"><input type="checkbox" id="iA" ${i.active ? 'checked' : ''}> فعّالة</label>
    ${lv ? `<div class="fl"><label>الرصيد الحالي</label><b>${num(lv.qty)} ${esc(i.unit || '')}</b></div>${hideCost ? '' : `<div class="fl"><label>متوسط الكلفة</label><b>${iqd(lv.avg)}</b></div>`}` : ''}
   </div></div><div class="fbar">${fk('bNew', 'جديد', 'F4')}${fk('bSave', 'حفظ', 'F1', 'pri')}${fk('bSrch', 'بحث', 'F5')}${id && i.stock ? fk('bCard', 'حركة المادة', '') : ''}${fk('bList', 'قائمة المواد', '')}${fk('bExit', 'خروج', 'Esc', 'exit')}</div></div>`;
  const l = () => M.items.slice().sort((a, b) => a.id - b.id);
  const nav = dir => { const L = l(); if (!L.length) return; const k = id ? L.findIndex(x => x.id === id) : -1; const n = dir === 'first' ? L[0] : dir === 'last' ? L[L.length - 1] : dir === 'prev' ? L[Math.max(0, k - 1)] : L[k < 0 ? 0 : Math.min(L.length - 1, k + 1)]; if (n && n.id !== id) go('#/item/' + n.id); };
  $('#nvF').onclick = () => nav('first'); $('#nvP').onclick = () => nav('prev'); $('#nvX').onclick = () => nav('next'); $('#nvL').onclick = () => nav('last');
  $('#iQ').onkeydown = e => { if (e.key !== 'Enter') return; const q = e.target.value.trim(); const f = M.items.find(x => x.barcode === q || x.code === q) || M.items.find(x => x.name.includes(q)); if (f) go('#/item/' + f.id); else toast('لا توجد مادة مطابقة'); };
  $('#iBg').onclick = () => { $('#iB').value = '2' + String(Date.now()).slice(-11); };
  const save = async () => { try { const r = await post('/api/items', { id: id || undefined, name: $('#iN').value, code: $('#iC').value, barcode: $('#iB').value, grp: $('#iG').value, category: $('#iCat').value, stock: $('#iS').value === '1', unit: $('#iU').value,
      pack_unit: $('#iPu').value || null, pack_qty: $('#iPu').value ? Number($('#iPq').value) : null, sale_price: $('#iP1').value, price_wholesale: $('#iP2').value, price_agent: $('#iP3').value, sale_currency: $('#iPc').value,
      min_qty: $('#iM').value, shelf: $('#iSh').value, expiry: $('#iE').value || null, inv_account: $('#iIa').value || null, revenue_account: $('#iRa').value || null, notes: $('#iNo').value, active: $('#iA').checked });
    await loadMeta(); toast('تم الحفظ'); go('#/item/' + r.id); } catch (e) { toast(e.message); } };
  $('#bSave').onclick = save; $('#bNew').onclick = () => go('#/item/new'); $('#bSrch').onclick = () => $('#iQ').focus(); $('#bList').onclick = () => go('#/items'); $('#bExit').onclick = () => go('#/');
  if ($('#bCard')) $('#bCard').onclick = () => openReport('m_moves', { item_id: id });
  setKeys({ save, new: () => go('#/item/new'), search: () => $('#iQ').focus(), exit: () => go('#/') });
  if (!id) $('#iN').focus();
};
/* ---------- إدارة أسعار المواد ---------- */
V2.prices = async () => {
  if (!P('store')) throw new Error('ليست لديك صلاحية'); setTitle('إدارة أسعار المواد');
  $('#view').innerHTML = `<div class="win"><div class="tbar"><div class="fl"><label>بحث</label><input id="pq"></div><div class="fl"><label>الفئة</label><select id="pc"><option value="">الكل</option>${[...new Set(M.items.map(i => i.category).filter(Boolean))].map(c => `<option>${esc(c)}</option>`).join('')}</select></div>
    <div class="fl"><label>تعديل نسبة %</label><div class="ib"><input id="pp" dir="ltr" placeholder="+10 أو -5" style="max-width:90px"><select id="pt"><option value="sale_price">المفرد</option><option value="price_wholesale">الجملة</option><option value="price_agent">الوكيل</option><option value="all">الكل</option></select><button class="btn sm" id="pA">تطبيق على الظاهر</button></div></div></div>
   <div class="igw" style="max-height:64vh"><table class="ig" id="PT" style="min-width:760px"><thead><tr><th>الرمز</th><th>المادة</th><th>الفئة</th><th>العملة</th><th style="width:140px">سعر المفرد</th><th style="width:140px">سعر الجملة</th><th style="width:140px">سعر الوكيل</th></tr></thead><tbody>
   ${M.items.filter(i => i.active).map(i => `<tr data-id="${i.id}" data-c="${esc(i.category || '')}"><td class="ro">${esc(i.code || '')}</td><td class="ro" style="text-align:right;direction:rtl">${esc(i.name)}</td><td class="ro" style="text-align:right;direction:rtl">${esc(i.category || '')}</td><td class="ro">${i.sale_currency === 'USD' ? '$' : 'د.ع'}</td>
     <td><input data-k="sale_price" dir="ltr" value="${i.sale_price ?? ''}"></td><td><input data-k="price_wholesale" dir="ltr" value="${i.price_wholesale ?? ''}"></td><td><input data-k="price_agent" dir="ltr" value="${i.price_agent ?? ''}"></td></tr>`).join('')}</tbody></table></div>
   <div class="fbar">${fk('bSave', 'حفظ التغييرات', 'F1', 'pri')}${fk('bPr', 'طباعة قائمة الأسعار', 'F2')}${fk('bExit', 'خروج', 'Esc', 'exit')}</div></div>`;
  const vis = () => $$('#PT tbody tr').filter(r => r.style.display !== 'none');
  const filt = () => { const q = $('#pq').value.trim(), c = $('#pc').value; $$('#PT tbody tr').forEach(r => r.style.display = (!q || r.innerText.includes(q)) && (!c || r.dataset.c === c) ? '' : 'none'); };
  $('#pq').oninput = filt; $('#pc').onchange = filt;
  $$('#PT input').forEach(x => x.oninput = () => x.closest('tr').dataset.ch = 1);
  $('#pA').onclick = () => { const p = Number($('#pp').value); if (!p) return toast('اكتب النسبة'); const k = $('#pt').value; vis().forEach(r => { r.querySelectorAll('input').forEach(x => { if (k !== 'all' && x.dataset.k !== k) return; const v = Number(x.value); if (x.value !== '' && v >= 0) { x.value = Math.round(v * (1 + p / 100) * 100) / 100; r.dataset.ch = 1; } }); }); toast('طُبّقت النسبة — اضغط حفظ'); };
  const save = async () => { const rows = $$('#PT tbody tr[data-ch]').map(r => { const o = { id: r.dataset.id }; r.querySelectorAll('input').forEach(x => o[x.dataset.k] = x.value); return o; }); if (!rows.length) return toast('لا توجد تغييرات');
    try { const r = await post('/api/items/prices', { rows }); await loadMeta(); toast('حُفظت أسعار ' + r.n + ' مادة'); route(); } catch (e) { toast(e.message); } };
  $('#bSave').onclick = save; $('#bPr').onclick = () => openReport('m_prices'); $('#bExit').onclick = () => go('#/');
  setKeys({ save, print: () => openReport('m_prices'), exit: () => go('#/') });
};
/* ---------- جرد وتعديل أرصدة المواد الحالية ---------- */
V2.count = async () => {
  if (!P('store')) throw new Error('ليست لديك صلاحية'); setTitle('تعديل أرصدة المواد الحالية'); const wh = LS.get('cntW', '') || M.user.warehouse_id || '';
  const d = await api('/api/stock-count' + (wh ? '?warehouse_id=' + wh : '')), whName = (M.warehouses.find(w => w.id == d.warehouse_id) || {}).name || '';
  $('#view').innerHTML = `<div class="win"><div class="tbar"><div class="fl"><label>المخزن</label><select id="cW">${whOpts(d.warehouse_id)}</select></div><div class="fl"><label>بحث رمز / باركود</label><input id="cq"></div><button class="fk" id="cClr">إلغاء البحث</button>
    <label class="switch"><input type="checkbox" id="cDiff"> المختلف فقط</label><span style="flex:1"></span><span class="mut" id="cInfo"></span></div>
   <div class="igw" style="max-height:64vh"><table class="ig" id="CT"><thead><tr><th class="rn">#</th><th>المجموعة</th><th>التصنيف</th><th>الباركود / الرمز</th><th style="min-width:220px">اسم المادة</th><th>الرصيد الحالي</th><th>المخزن</th><th style="width:120px;background:#dff0d0">الرصيد الجديد</th><th>فرق الرصيد</th><th style="width:90px">رقم الرف</th><th>الوحدة</th><th>التعبئة</th><th>مفعّلة</th><th>تفاصيل</th></tr></thead><tbody>
   ${d.rows.map((r, k) => `<tr data-id="${r.id}" data-q="${r.qty}"><td class="rn">${k + 1}</td><td class="ro" style="direction:rtl;text-align:right">${esc(r.grp || '')}</td><td class="ro" style="direction:rtl;text-align:right">${esc(r.category || '')}</td><td class="ro">${esc(r.barcode || r.code || '')}</td><td class="ro" style="direction:rtl;text-align:right"><b>${esc(r.name)}</b></td><td class="ro">${num(r.qty)}</td><td class="ro" style="direction:rtl;text-align:right">${esc(whName)}</td>
     <td><input class="cn" dir="ltr" inputmode="decimal"></td><td class="ro cd"></td><td><input class="cs" value="${esc(r.shelf || '')}"></td><td class="ro" style="direction:rtl">${esc(r.unit || '')}</td><td class="ro" style="direction:rtl">${r.pack_unit ? esc(r.pack_unit) + ' ' + num(r.pack_qty) : ''}</td><td class="c"><input type="checkbox" class="ca" ${r.active ? 'checked' : ''} style="width:auto"></td><td class="c"><a href="#/item/${r.id}">↗</a></td></tr>`).join('')}</tbody>
   <tfoot><tr class="tot"><td colspan=5>المجموع</td><td class="ro" id="cT1"></td><td></td><td class="ro" id="cT2"></td><td class="ro" id="cT3"></td><td colspan=5></td></tr></tfoot></table></div>
   <div class="fbar">${fk('bRef', 'تحديث', '')}${fk('bSrch', 'بحث', 'F5')}${fk('bSave', 'حفظ', 'F1', 'pri')}${fk('bQuick', 'جرد سريع', '')}${fk('bPr', 'طباعة مخصصة', 'F2')}${fk('bExit', 'خروج', 'Esc', 'exit')}</div></div>`;
  const calc = () => { let a = 0, b = 0, c = 0, n = 0; $$('#CT tbody tr').forEach(tr => { const q = Number(tr.dataset.q), v = tr.querySelector('.cn').value; a += q; if (v !== '') { const nv = Number(v); b += nv; c += nv - q; tr.querySelector('.cd').textContent = num(nv - q); tr.querySelector('.cd').style.color = nv - q < 0 ? 'var(--red)' : nv - q > 0 ? '#2d6a0f' : ''; if (nv !== q) n++; } else tr.querySelector('.cd').textContent = ''; });
    $('#cT1').textContent = num(a); $('#cT2').textContent = num(b); $('#cT3').textContent = num(c); $('#cInfo').textContent = n ? n + ' مادة بفرق' : ''; };
  const filt = () => { const q = $('#cq').value.trim(), df = $('#cDiff').checked; $$('#CT tbody tr').forEach(tr => { const v = tr.querySelector('.cn').value; tr.style.display = (!q || tr.innerText.includes(q)) && (!df || (v !== '' && Number(v) !== Number(tr.dataset.q))) ? '' : 'none'; }); };
  $$('#CT .cn').forEach(x => { x.oninput = calc; x.onkeydown = e => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); let n = x.closest('tr').nextElementSibling; while (n && n.style.display === 'none') n = n.nextElementSibling; n && n.querySelector('.cn').focus(); } }; });
  $$('#CT .cs,#CT .ca').forEach(x => x.onchange = () => x.closest('tr').dataset.ch = 1);
  $('#cq').oninput = filt; $('#cDiff').onchange = filt; $('#cClr').onclick = () => { $('#cq').value = ''; filt(); }; $('#cW').onchange = e => { LS.set('cntW', e.target.value); route(); };
  const save = async () => {
    const lines = $$('#CT tbody tr').filter(tr => tr.querySelector('.cn').value !== '' && Number(tr.querySelector('.cn').value) !== Number(tr.dataset.q)).map(tr => ({ item_id: tr.dataset.id, qty: Math.round((Number(tr.querySelector('.cn').value) - Number(tr.dataset.q)) * 1000) / 1000 }));
    const meta = $$('#CT tbody tr[data-ch]').map(tr => ({ id: tr.dataset.id, shelf: tr.querySelector('.cs').value, active: tr.querySelector('.ca').checked }));
    if (!lines.length && !meta.length) return toast('لا توجد تغييرات');
    if (lines.length && !(await confirmDlg('حفظ الجرد', `سيُسجَّل مستند «تسوية جرد» لـ ${lines.length} مادة في ${esc(whName)}: الزيادة على حساب زيادة الجرد والعجز على حساب عجز الجرد. متابعة؟`, 'حفظ'))) return;
    try { if (meta.length) await post('/api/items/shelves', { rows: meta }); let r = null; if (lines.length) r = await post('/api/stock', { type: 'adjust', warehouse_id: d.warehouse_id, memo: 'جرد وتعديل أرصدة ' + whName, lines });
      await loadMeta(); toast('حُفظ الجرد' + (r ? ' — المستند رقم ' + r.id : '')); route(); } catch (e) { toast(e.message); } };
  $('#bSave').onclick = save; $('#bRef').onclick = () => route(); $('#bSrch').onclick = () => $('#cq').focus();
  $('#bQuick').onclick = () => { $$('#CT tbody tr').forEach(tr => { if (tr.style.display !== 'none' && tr.querySelector('.cn').value === '') tr.querySelector('.cn').value = tr.dataset.q; }); calc(); toast('مُلئت الأرصدة الحالية — عدّل المختلف فقط ثم احفظ'); };
  $('#bPr').onclick = () => doPrint(letterhead('ورقة جرد — ' + whName, '—', fmtD(today())) + '<table class="pt"><tr><th>#</th><th>الرمز</th><th>المادة</th><th>الرف</th><th>الرصيد في النظام</th><th>الرصيد الفعلي</th></tr>' + d.rows.map((r, k) => `<tr><td>${k + 1}</td><td>${esc(r.barcode || r.code || '')}</td><td>${esc(r.name)}</td><td>${esc(r.shelf || '')}</td><td>${num(r.qty)}</td><td></td></tr>`).join('') + '</table>');
  $('#bExit').onclick = () => go('#/'); setKeys({ save, search: () => $('#cq').focus(), print: () => $('#bPr').click(), exit: () => go('#/') }); calc();
};

/* ---------- الإعدادات المتقدمة ---------- */
V2.sys = async tab => {
  if (!isAdmin()) throw new Error('للمدير فقط'); setTitle('إعدادات النظام'); tab = tab || 'sales'; const s = Object.assign({}, M.settings);
  const TABS = [['sales', 'إعدادات المبيعات'], ['print', 'إعدادات الطباعة'], ['year', 'السنة المحاسبية'], ['costs', 'إعدادات الكلف'], ['company', 'بيانات الشركة'], ['general', 'إعدادات عامة'], ['wa', 'WhatsApp']];
  const sw = (k, t) => `<label><input type="checkbox" data-s="${k}" ${s[k] === '1' ? 'checked' : ''}> ${t}</label>`;
  const sel = (k, t, opts) => `<label>${t}<select data-s="${k}">${opts.map(([v, x]) => `<option value="${v}" ${String(s[k] || '') === String(v) ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`;
  const cur = [['IQD', 'دينار'], ['USD', 'دولار']], whs = M.warehouses.map(w => [w.id, w.name]), pays = Object.entries(PAYS).filter(([k]) => k !== 'quote');
  const DA = { acc_customers: 'الزبائن', acc_suppliers: 'الموردون', acc_advances: 'الموظفون والعهد', acc_cash_iqd: 'الصندوق – دينار', acc_cash_usd: 'الصندوق – دولار', acc_bank_iqd: 'المصرف – دينار', acc_bank_usd: 'المصرف – دولار', acc_sales: 'إيراد مبيعات المواد', acc_services: 'إيراد الخدمات', acc_sales_returns: 'مردودات المبيعات', acc_cogs: 'كلفة البضاعة المباعة', acc_inventory: 'المخزون الافتراضي', acc_discount_allowed: 'الخصم المسموح به', acc_round_gain: 'فروقات التقريب (زيادة)', acc_tax: 'الضرائب والرسوم', acc_stock_loss: 'عجز الجرد وخسائر المواد', acc_stock_gain: 'زيادة الجرد', acc_opening: 'الأرصدة الافتتاحية', acc_purchases_service: 'مشتريات خدمية', acc_purchase_exp: 'مصاريف الشراء غير الموزعة', acc_salaries: 'الرواتب والأجور' };
  const body = {
    sales: `<div class="opts">${sel('def_sys_cur', 'عملة النظام الافتراضية', [['', 'دينار (ثابتة)']])}${sel('def_sale_cur', 'عملة المبيعات الافتراضية', cur)}${sel('def_pur_cur', 'عملة المشتريات الافتراضية', cur)}
      ${sel('def_wh_sale', 'المخزن الافتراضي للبيع', [['', '—']].concat(whs))}${sel('def_wh_pur', 'المخزن الافتراضي للشراء', [['', '—']].concat(whs))}${sel('def_tier', 'سعر البيع الافتراضي في المبيعات', Object.entries(TIERS))}
      ${sel('def_pay_sale', 'الدفع الافتراضي للمبيعات', pays)}${sel('def_pay_pur', 'الدفع الافتراضي للمشتريات', pays.filter(([k]) => k !== 'installment'))}
      ${sel('def_customer', 'العميل الافتراضي للمبيعات', M.parties.filter(p => ['customer', 'both'].includes(p.kind)).map(p => [p.id, p.name]))}${sel('def_supplier', 'المورد الافتراضي للمشتريات', [['', '—']].concat(M.parties.filter(p => ['supplier', 'both'].includes(p.kind)).map(p => [p.id, p.name])))}
      ${sw('opt_new_after_save', 'فتح فاتورة جديدة بعد الحفظ في المبيعات')}${sw('opt_new_voucher', 'فتح سند جديد بعد الحفظ')}${sw('opt_ask_save', 'السؤال عن الحفظ في المبيعات')}${sw('opt_print_after_save', 'الطباعة مباشرة بعد حفظ الفاتورة')}
      ${sw('opt_hide_cost', 'إخفاء سعر الكلفة (لغير المدير)')}${sw('opt_round', 'استخدام التقريب في المبيعات')}${sel('round_to', 'التقريب لأقرب', [['50', '50'], ['100', '100'], ['250', '250'], ['500', '500'], ['1000', '1000']])}${sel('round_type', 'نوع التقريب', [['nearest', 'متوسط'], ['up', 'للأعلى'], ['down', 'للأسفل']])}
      ${sw('opt_neg_sale', 'سماح البيع بالسالب')}${sw('opt_warn_below_cost', 'تنبيه البيع بأقل من الكلفة')}${sw('opt_show_second_cur', 'عرض إجمالي الفاتورة بالعملة الثانوية')}
      ${sw('opt_last_price', 'اعتماد آخر سعر بيع للمادة للعميل')}${sw('opt_warn_last_price', 'تنبيه بآخر سعر بيع للعميل')}${sw('opt_warn_change_cust', 'رسالة تنبيه عند تغيير العميل في المبيعات')}</div>`,
    print: `<div class="row"><div class="f"><label>ملاحظة أسفل فواتير البيع</label><textarea data-s="invoice_terms">${esc(s.invoice_terms || '')}</textarea></div><div class="f"><label>شروط عروض الأسعار الافتراضية</label><textarea data-s="quote_terms">${esc(s.quote_terms || '')}</textarea></div></div><p class="mut">رأس الصفحة يأخذ اسم الشركة وشعارها وعنوانها وهاتفها من «بيانات الشركة». يمكن قبل كل طباعة إخفاء أي عمود أو جزء وتعديل النص من شاشة «تعديل قبل الطباعة».</p>`,
    year: `<div class="opts"><label>بداية السنة المحاسبية<input type="date" data-s="fiscal_start" value="${esc(s.fiscal_start || today().slice(0, 4) + '-01-01')}"></label><label>قفل الفترة حتى تاريخ<input type="date" data-s="lock_date" value="${esc(s.lock_date || '')}"></label><label>سعر صرف الدولار<input data-s="usd_rate" dir="ltr" value="${esc(s.usd_rate || '')}"></label></div><p class="mut">بعد القفل لا يمكن تسجيل أو إلغاء أو تعديل أي حركة بتاريخ مساوٍ أو أقدم.</p>`,
    costs: `<div class="opts">${Object.entries(DA).map(([k, t]) => `<label>${t}<select data-s="${k}" style="max-width:300px">${accOpts(s[k])}</select></label>`).join('')}</div>`,
    company: `<div class="row" style="align-items:flex-start"><div style="flex:2;min-width:280px"><div class="opts" style="grid-template-columns:1fr"><label>اسم الشركة<input data-s="company_ar" value="${esc(s.company_ar || '')}" style="min-width:60%"></label><label>الاسم بالإنجليزية<input data-s="company_en" dir="ltr" value="${esc(s.company_en || '')}" style="min-width:60%"></label>
      <label>نشاط الشركة<input data-s="company_activity" value="${esc(s.company_activity || '')}" style="min-width:60%"></label><label>عنوان الشركة<input data-s="company_address" value="${esc(s.company_address || '')}" style="min-width:60%"></label><label>الهاتف<input data-s="company_phone" dir="ltr" value="${esc(s.company_phone || '')}" style="min-width:60%"></label>
      <label>موقع الإنترنت<input data-s="company_web" dir="ltr" value="${esc(s.company_web || '')}" style="min-width:60%"></label><label>البريد الإلكتروني<input data-s="company_email" dir="ltr" value="${esc(s.company_email || '')}" style="min-width:60%"></label></div></div>
      <div style="flex:1;min-width:220px;text-align:center;border:1px solid var(--line);border-radius:8px;padding:10px"><img id="lgI" src="${esc(logoUrl())}" style="max-width:100%;max-height:220px;${logoUrl() ? '' : 'display:none'}"><p class="mut" id="lgN">${logoUrl() ? '' : 'لا يوجد شعار'}</p><label class="btn">اختيار صورة<input type="file" id="lgF" accept="image/*" style="display:none"></label> <button class="btn sm red" id="lgX">إزالة</button></div></div>`,
    general: `<div class="row"><div class="f"><label>أنواع حركة الإيرادات (سندات القبض) — مفصولة بفاصلة</label><textarea data-s="mtypes_in">${esc(s.mtypes_in || '')}</textarea></div><div class="f"><label>أنواع حركة المصاريف (سندات الصرف)</label><textarea data-s="mtypes_out">${esc(s.mtypes_out || '')}</textarea></div></div>
      <div class="card" style="margin-top:10px"><h3>النسخ الاحتياطي</h3><p class="mut">نسخة تلقائية يومياً (آخر 60 نسخة) في مجلد البيانات على الحاسبة الأم: data\\backups</p><button class="btn" id="bk">نسخة احتياطية الآن</button><div id="bkl" class="mut" style="margin-top:8px"></div></div>`,
    wa: `<div class="opts" style="grid-template-columns:1fr"><label>رمز الدولة (للأرقام المحلية)<input data-s="wa_cc" dir="ltr" value="${esc(s.wa_cc || '964')}"></label></div><div class="f" style="margin-top:8px"><label>نص رسالة كشف الحساب ({name} الاسم، {balance} الرصيد، {company} اسم الشركة)</label><textarea data-s="wa_msg">${esc(s.wa_msg || 'السيد {name} المحترم\nرصيد حسابكم لدى {company}: {balance}\nمع التقدير')}</textarea></div><p class="mut">الإرسال يفتح واتساب على الجهاز برسالة جاهزة لكل عميل.</p>`
  };
  $('#view').innerHTML = `<div class="win"><div class="tbar"><button class="fk" onclick="go('#/warehouses')">${ic('box', 16)} تعريف المخازن</button><button class="fk" onclick="backupNow()">${ic('db', 16)} نسخ احتياطي</button><button class="fk" onclick="go('#/projects')">${ic('layers', 16)} مراكز الكلف</button>
     <button class="fk" id="mI">دمج المواد</button><button class="fk" id="mP">دمج الحسابات</button><button class="fk" id="pA">${ic('users', 16)} إضافة شركاء</button><button class="fk" onclick="go('#/users2')">المستخدمين</button><button class="fk" onclick="go('#/users')">الأدوار والمهام</button><button class="fk" onclick="go('#/r/audit')">سجل التدقيق</button></div>
   <div class="st"><div class="sd">${TABS.map(([k, t]) => `<button class="${k === tab ? 'on' : ''}" onclick="go('#/sys/${k}')">${t}</button>`).join('')}</div><div class="sc">${body[tab]}</div></div>
   <div class="fbar"><label class="switch" style="margin-inline-end:auto"><span class="mut">الإعدادات عامة لجميع المستخدمين</span></label>${fk('bRst', 'استعادة الإعدادات من قاعدة البيانات', '')}${fk('bSave', 'حفظ', 'F1', 'pri')}${fk('bExit', 'إغلاق', 'Esc', 'exit')}</div></div>`;
  let logo;
  if ($('#lgF')) { $('#lgF').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { const img = new Image(); img.onload = () => { const k = Math.min(1, 480 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      logo = c.toDataURL('image/png'); if (logo.length > 650000) logo = c.toDataURL('image/jpeg', .85); $('#lgI').src = logo; $('#lgI').style.display = ''; $('#lgN').textContent = 'اضغط «حفظ» لاعتماد الشعار'; }; img.src = rd.result; }; rd.readAsDataURL(f); };
    $('#lgX').onclick = () => { logo = ''; $('#lgI').style.display = 'none'; $('#lgN').textContent = 'سيُزال الشعار عند الحفظ'; }; }
  const save = async () => { const b = {}; $$('[data-s]').forEach(x => { if (x.dataset.s === 'def_sys_cur') return; b[x.dataset.s] = x.type === 'checkbox' ? (x.checked ? '1' : '0') : x.value; }); if (logo !== undefined) b.company_logo = logo;
    try { await post('/api/settings', b); await loadMeta(); toast('حُفظت الإعدادات'); route(); } catch (e) { toast(e.message); } };
  $('#bSave').onclick = save; $('#bRst').onclick = async () => { await loadMeta(); route(); toast('أُعيد تحميل الإعدادات المحفوظة'); }; $('#bExit').onclick = () => go('#/');
  if ($('#bk')) { const lb = async () => { try { const l = await api('/api/backups'); $('#bkl').innerHTML = l.slice(0, 8).map(x => esc(x.file) + ' — ' + Math.round(x.size / 1024) + ' KB').join('<br>'); } catch (_) {} }; lb(); $('#bk').onclick = async () => { await backupNow(); lb(); }; }
  const mergeDlg = (kind) => { const isI = kind === 'items', L = isI ? M.items.filter(i => i.active) : M.parties.filter(p => p.active);
    const o = sel0 => L.map(x => `<option value="${x.id}">${esc(x.name)}${isI ? '' : ' (' + (PKN[x.kind] || '') + ')'}</option>`).join('');
    dlg(`<h3>${isI ? 'دمج المواد' : 'دمج الحسابات'}</h3><p class="mut">تُنقل كل الحركات من الأول إلى الثاني، ويُعطَّل الأول. لا يمكن التراجع.</p><div class="f"><label>دمج (يُعطَّل)</label><select id="mgA">${o()}</select></div><div class="f" style="margin-top:8px"><label>في (يبقى)</label><select id="mgB">${o()}</select></div><div class="row" style="margin-top:12px"><button class="btn red" id="mgS">دمج</button><button class="btn" onclick="closeDlg()">إلغاء</button></div>`);
    $('#mgS').onclick = async () => { try { await post('/api/merge/' + kind, { from: $('#mgA').value, to: $('#mgB').value }); await loadMeta(); closeDlg(); toast('تم الدمج'); } catch (e) { toast(e.message); } }; };
  $('#mI').onclick = () => mergeDlg('items'); $('#mP').onclick = () => mergeDlg('parties');
  $('#pA').onclick = () => { const ps = M.partners || [];
    dlg(`<h3>الشركاء ونسب الأرباح</h3><table id="ptT"><tr><th>الشريك</th><th style="width:110px">النسبة %</th><th></th></tr>${ps.map(p => `<tr data-id="${p.id}"><td><input class="pn" value="${esc(p.name)}"></td><td><input class="ps" dir="ltr" value="${p.share}"></td><td><label class="switch"><input type="checkbox" class="pa" ${p.active ? 'checked' : ''}> فعّال</label></td></tr>`).join('')}<tr><td><input class="pn" placeholder="شريك جديد"></td><td><input class="ps" dir="ltr"></td><td></td></tr></table>
     <p class="mut">تُستعمل في تقرير «توزيع أرباح الشركاء». المجموع لا يتجاوز 100%.</p><div class="row" style="margin-top:10px"><button class="btn pri" id="ptS">حفظ</button><button class="btn" onclick="closeDlg()">إغلاق</button></div>`);
    $('#ptS').onclick = async () => { try { for (const tr of $$('#ptT tr').slice(1)) { const n = tr.querySelector('.pn').value.trim(); if (!n) continue; await post('/api/partners', { id: tr.dataset.id, name: n, share: Number(tr.querySelector('.ps').value) || 0, active: tr.querySelector('.pa') ? tr.querySelector('.pa').checked : true }); } await loadMeta(); closeDlg(); toast('حُفظ الشركاء'); } catch (e) { toast(e.message); } }; };
  setKeys({ save, exit: () => go('#/') });
};
V2.settings = () => go('#/sys');
