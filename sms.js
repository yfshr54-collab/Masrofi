/* اكتشاف العمليات من رسائل البنك (لصق أو مشاركة). مفيش حاجة بتتسجل غير بعد موافقتك الصريحة.
   - بيفرّق بين مصروف ودخل وتحويل بين حساباتك (زي السحب من ATM)
   - بيمنع تكرار نفس الرسالة، وبيحذّرك لو فيه عملية شبهها متسجلة
   - بيربط اسم البنك بحساب في التطبيق ويفتكره */
(() => {
  const BANKS = [['البنك الأهلي', /(الاهلي|nbe|national bank of egypt)/], ['بنك مصر', /(بنك مصر|banque misr|\bmisr\b)/], ['CIB', /(\bcib\b|التجاري الدولي|commercial international)/], ['QNB', /(\bqnb\b|قطر الوطني)/], ['HSBC', /\bhsbc\b/], ['بنك القاهرة', /(بنك القاهره|banque du caire)/], ['بنك الإسكندرية', /(الاسكندريه|alex ?bank)/], ['بنك فيصل', /(فيصل|faisal)/], ['أبوظبي الإسلامي', /(adib|ابوظبي الاسلامي)/], ['أبوظبي التجاري', /(adcb|ابوظبي التجاري)/], ['المصرف المتحد', /(المصرف المتحد|united bank)/], ['بنك البركة', /(البركه|al ?baraka)/], ['كريدي أجريكول', /(credit agricole|كريدي اجريكول)/], ['بنك الإمارات دبي', /(emirates nbd|الامارات دبي)/], ['InstaPay', /(instapay|انستا ?باي)/], ['Vodafone Cash', /(vodafone cash|فودافون كاش)/]];
  const hash = t => { let h = 2166136261; const s = normAr(t).replace(/\s+/g, ' '); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length; };
  const store = () => { if (!S.sms || typeof S.sms !== 'object') S.sms = {}; if (!S.sms.seen) S.sms.seen = {}; if (!S.sms.map) S.sms.map = {}; return S.sms; };
  const r2 = n => Math.round(n * 100) / 100;
  const n2 = n => (+n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const bv = n => HIDEAMT ? '•••' : n2(n); // أرصدة الحسابات تفضل مخفية في وضع الخصوصية

  window.smsAnalyze = function (text) {
    const base = parseSms(text); if (base.err) return base;
    const raw = String(text), low = normAr(raw.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    const bank = (BANKS.find(b => b[1].test(low)) || [''])[0];
    const time = (raw.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/) || [])[0] || '';
    const bal = /(?:رصيد[^\d]{0,22}|balance[^\d]{0,16}|avail[a-z]*[^\d]{0,14})([0-9][0-9,]*(?:\.[0-9]+)?)/.exec(low);
    const income = base.income || /(تم استلام|استلمت|received|credited|deposit)/.test(low);
    let kind = income ? 'income' : 'expense', to = '';
    if (!income && /(سحب|withdraw|\batm\b|صراف)/.test(low)) { kind = 'transfer'; to = ACC_CASH; }
    else if (!income && /(تحويل|transfer|ارسال|sent)/.test(low) && /(فودافون كاش|vodafone cash|محفظه)/.test(low) && bank !== 'Vodafone Cash') { kind = 'transfer'; to = ACC_WALLET; }
    let note = base.note;
    if (!note) { const m = raw.match(/(?:الى|إلى|الي|\bto\b|from|من)\s+([^\n.,;|\d]{2,30})/i); if (m) note = m[1].trim(); }
    if (kind === 'transfer') note = to === ACC_CASH ? 'سحب نقدي' : 'تحويل إلى المحفظة';
    return { kind, to, amount: base.amount, date: base.date || todayStr(), hadDate: !!base.date, time, bank, note, cat: base.cat, balance: bal ? parseFloat(bal[1].replace(/,/g, '')) : null, hash: hash(raw), raw };
  };

  const near = a => {
    const ex = S.expenses.find(e => Math.abs(e.amount - a.amount) < 0.01 && e.date === a.date), inc = S.income.find(x => Math.abs(x.amount - a.amount) < 0.01 && (x.date || '') === a.date);
    return a.kind === 'income' ? inc : ex || (S.transfers || []).find(t => Math.abs(t.amount - a.amount) < 0.01 && t.date === a.date);
  };
  const defAcc = a => {
    const m = store().map[a.bank]; if (m && accNames().includes(m)) return m;
    if (a.bank === 'Vodafone Cash') return ACC_WALLET;
    return accNames().includes(ACC_BANK) ? ACC_BANK : accNames()[0];
  };

  let queue = [];
  function next() {
    const a = queue.shift(); if (!a) return;
    const st = store();
    if (a.err) { toast(a.err); return next(); }
    if (st.seen[a.hash]) { toast('الرسالة دي اتعالجت قبل كده'); return next(); }
    review(a);
  }
  window.smsIncoming = function (text) {
    const parts = String(text || '').split(/\n\s*\n+/).map(s => s.trim()).filter(s => s.length > 8);
    queue = (parts.length ? parts : [String(text || '')]).map(smsAnalyze); next();
  };

  function review(a) {
    const accs = accNames(), f = $('#dform'), total = queue.length ? ' <span class="mut">(باقي ' + queue.length + ')</span>' : '';
    const opts = (cur, list) => (list || accs).map(n => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''}>${esc(n)} (${bv(walletBalance(n))})</option>`).join('');
    const cats = S.cats.map(k => `<option value="${k.id}" ${k.id === (a.cat || (S.cats.find(c => /اخر/.test(normAr(c.name))) || S.cats[S.cats.length - 1]).id) ? 'selected' : ''}>${k.icon} ${esc(k.name)}</option>`).join('');
    const acc = defAcc(a), dup = near(a);
    f.innerHTML = `<h2 style="margin-top:0">📩 تم اكتشاف عملية${total}</h2>
      <div id="smsQ" class="call" style="margin-bottom:8px"></div>
      ${dup ? '<div class="warnbox" style="margin-bottom:8px">⚠️ فيه عملية بنفس المبلغ والتاريخ متسجلة بالفعل. اتأكد إنها مش نفس العملية قبل الموافقة.</div>' : ''}
      <label>نوع العملية</label><select name="kind"><option value="expense" ${a.kind === 'expense' ? 'selected' : ''}>💸 مصروف</option><option value="income" ${a.kind === 'income' ? 'selected' : ''}>💰 دخل / إيداع</option><option value="transfer" ${a.kind === 'transfer' ? 'selected' : ''}>🔁 تحويل بين حساباتي</option></select>
      <label>المبلغ (${CUR})</label><input name="amount" type="text" inputmode="decimal" dir="ltr" value="${a.amount}">
      <label id="lfrom">الحساب</label><select name="acc">${opts(acc)}</select>
      <div id="rto"><label>إلى حساب</label><select name="to">${opts(a.to || (accs.find(n => n !== acc) || acc))}</select></div>
      <div id="rcat"><label>التصنيف</label><select name="cat">${cats}</select></div>
      <label>الوصف</label><input name="note" type="text" value="${esc(a.note)}">
      <label>التاريخ${a.time ? ' <span class="mut">• الوقت ' + esc(a.time) + '</span>' : ''}</label><input name="date" type="date" value="${a.date}">
      <div class="mut" style="margin:8px 0">${a.bank ? 'البنك: <b>' + esc(a.bank) + '</b>' : 'مش واضح اسم البنك في الرسالة'}${a.balance != null ? ' • الرصيد بعد العملية حسب الرسالة: <b>' + bv(a.balance) + '</b>' : ''}</div>
      <div id="smsBal" class="mut" style="margin-bottom:8px"></div>
      <details style="margin-bottom:10px"><summary class="mut">نص الرسالة</summary><div style="white-space:pre-wrap;font-size:13px;margin-top:6px;direction:auto">${esc(a.raw)}</div></details>
      <div class="row"><button type="button" class="btn" id="smsOk" style="flex:1">✅ موافقة وتسجيل</button><button type="button" class="btn bad" id="smsNo">رفض</button></div>`;
    f.onsubmit = e => e.preventDefault();
    const g = n => f.elements[n], cur = () => ({ kind: g('kind').value, amount: parseFloat(String(g('amount').value).replace(/,/g, '')), acc: g('acc').value, to: g('to').value });
    const paint = () => {
      const c = cur();
      $('#rto').hidden = c.kind !== 'transfer'; $('#rcat').hidden = c.kind !== 'expense';
      $('#lfrom').textContent = c.kind === 'transfer' ? 'من حساب' : c.kind === 'income' ? 'يدخل على حساب' : 'اتدفع من حساب';
      const sentence = c.kind === 'transfer' ? `تحويل بقيمة ${n2(c.amount)} من «${c.acc}» إلى «${c.to}»` : c.kind === 'income' ? `إيداع بقيمة ${n2(c.amount)} على «${c.acc}»` : `مصروف بقيمة ${n2(c.amount)} من «${c.acc}»`;
      $('#smsQ').textContent = `تم اكتشاف ${sentence}. هل تريد تسجيل هذه العملية في التطبيق؟`;
      const delta = c.kind === 'income' ? c.amount : -c.amount, now = walletBalance(c.acc);
      $('#smsBal').textContent = isFinite(c.amount) ? `رصيد «${c.acc}» هيبقى ${bv(r2(now + delta))} بعد التسجيل` + (a.balance != null && c.kind !== 'transfer' && Math.abs(now + delta - a.balance) > 0.5 && a.bank && defAcc(a) === c.acc ? ` (البنك بيقول ${bv(a.balance)}، ممكن تعمل مطابقة بعدها)` : '') : '';
    };
    f.oninput = f.onchange = paint; paint();
    $('#smsNo').onclick = () => { store().seen[a.hash] = Date.now(); save(); $('#dlg').close(); toast('اتتجاهلت العملية'); setTimeout(next, 250); };
    $('#smsOk').onclick = () => {
      const c = cur(); if (!(c.amount > 0)) { toast('اكتب مبلغ صحيح'); return; }
      if (c.kind === 'transfer' && c.acc === c.to) { toast('اختار حسابين مختلفين'); return; }
      const date = g('date').value || todayStr(), note = g('note').value.trim(), st = store(), id = uid(), extra = { sref: a.hash };
      if (a.time) extra.t = a.time;
      if (c.kind === 'expense') S.expenses.push(Object.assign({ id, amount: c.amount, cat: g('cat').value, date, note, pay: c.acc }, extra));
      else if (c.kind === 'income') S.income.push(Object.assign({ id, month: date.slice(0, 7), date, label: note || 'إيداع', amount: c.amount, wallet: c.acc }, extra));
      else { if (!Array.isArray(S.transfers)) S.transfers = []; S.transfers.push(Object.assign({ id, date, from: c.acc, to: c.to, amount: c.amount }, extra)); }
      if (a.bank) st.map[a.bank] = c.acc;
      st.seen[a.hash] = Date.now();
      const ks = Object.keys(st.seen); if (ks.length > 400) ks.sort((x, y) => st.seen[x] - st.seen[y]).slice(0, ks.length - 400).forEach(k => delete st.seen[k]);
      accUsed(c.acc); save(); $('#dlg').close(); if (AD) closeAdd(); setDay(date);
      toast('✅ اتسجلت • رصيد ' + c.acc + ' دلوقتي ' + accMoney(walletBalance(c.acc))); setTimeout(next, 600);
    };
    if (!$('#dlg').open) $('#dlg').showModal();
  }

  A.smsPaste = A.pasteSms = function () {
    const f = $('#dform');
    f.innerHTML = '<h2 style="margin-top:0">📩 رسالة من البنك</h2><div class="mut">الزق نص الرسالة (ممكن أكتر من رسالة، سيب سطر فاضي بينهم). هتشوف العملية وتوافق أو ترفض قبل ما يتسجل أي حاجة.</div><textarea id="smsTxt" rows="6" style="margin-top:8px" placeholder="الزق الرسالة هنا"></textarea><div id="smsErr" class="warn" style="font-size:13px;min-height:18px"></div><div class="row" style="margin-top:6px"><button type="button" class="btn" id="smsGo" style="flex:1">تحليل</button><button type="button" class="btn sec" id="dcancel">إلغاء</button></div>';
    f.onsubmit = e => e.preventDefault(); f.oninput = f.onchange = null;
    $('#dcancel').onclick = () => $('#dlg').close();
    $('#smsGo').onclick = () => { const t = $('#smsTxt').value; if (!t.trim()) { $('#smsErr').textContent = 'الزق نص الرسالة الأول'; return; } $('#dlg').close(); setTimeout(() => smsIncoming(t), 80); };
    if (!$('#dlg').open) $('#dlg').showModal();
    setTimeout(() => { const t = $('#smsTxt'); if (t) t.focus(); }, 60);
  };
})();
