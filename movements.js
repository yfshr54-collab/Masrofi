/* v2.13: تعديل الحركات — تعديل الدخل والتحويل، رسوم التحويل، المرتجع، وتقسيم الفاتورة على أكتر من نوع.
 *
 * - رسوم التحويل: مصروف عادي من الحساب اللي اتحوّل منه، مربوط بالتحويل بـ trid (فبيظهر في المصاريف وبيتعدّل ويتمسح معاه).
 * - المرتجع: جوه المصروف نفسه e.ref=[{id,date,amount,pay}]، و e.amount بيبقى الصافي. حركة الفلوس الراجعة في accounts.js.
 * - التقسيم: كل جزء مصروف مستقل بنوعه، وكلهم معاهم نفس grp.
 */
(() => {
  const accOpts = cur => { const n = accNames(); if (cur && !n.includes(cur)) n.push(cur); return n.map(x => [x, x + ' (' + fmt2(walletBalance(x)) + ')']); };
  const accPick = (k, l, v) => ({ k, l, t: 'select', opts: accOpts(v), v });
  const delBtn = (act, id, label) => `<button type="button" class="btn bad sm" style="margin-top:12px" data-act="${act}" data-id="${esc(id)}">🗑️ ${label}</button>`;
  const close = () => { if ($('#dlg').open) $('#dlg').close(); };

  /* ---------- الدخل ---------- */
  A.incEdit = d => {
    const x = S.income.find(y => y.id === d.id); if (!x) return;
    openForm('تعديل الدخل', [
      { k: 'label', l: 'النوع', v: x.label || 'دخل' },
      { k: 'amount', l: 'المبلغ', t: 'number', v: x.amount },
      { k: 'date', l: 'التاريخ', t: 'date', v: x.date || mFirst(x.month) },
      { k: 'sm', l: '📅 القبض ده بداية شهر جديد؟', t: 'select', opts: SMOPT, v: x.sm ? '1' : '' },
      accPick('wallet', 'دخل على أنهي حساب؟', x.wallet || ACC_BANK)
    ], o => {
      if (!(o.amount > 0)) { toast('اكتب مبلغ صحيح'); return; }
      Object.assign(x, { label: o.label.trim() || 'دخل', amount: r2(o.amount), date: o.date, wallet: o.wallet });
      delete x.sm; msReset(); x.month = mOf(o.date); const ok = o.sm !== '1' || msMark(x);
      save(); render(); toast(ok ? '✅ اتعدّل الدخل • ' + mName(x.month) : SMNO);
    }, delBtn('incDel', x.id, 'حذف الدخل ده'));
  };
  A.incDel = d => { close(); askC('حذف الدخل ده؟ المبلغ هيتشال من رصيد الحساب.', () => { S.income = S.income.filter(x => x.id !== d.id); save(); render(); toast('اتمسح الدخل'); }, 'حذف'); };

  /* ---------- التحويل ورسومه ---------- */
  const feeOf = t => S.expenses.find(e => e.trid === t.id);
  const feeCat = () => (S.cats.find(k => /رسوم|بنك/.test(k.name)) || S.cats.find(k => /اخر/.test(normAr(k.name))) || S.cats[S.cats.length - 1]).id;
  function setFee(t, fee) {
    let e = feeOf(t); fee = r2(+fee || 0);
    if (!(fee > 0)) { if (e) S.expenses = S.expenses.filter(x => x !== e); return; }
    if (!e) { e = { id: uid(), cat: feeCat(), trid: t.id }; S.expenses.push(e); }
    Object.assign(e, { amount: fee, date: t.date, pay: t.from, note: 'رسوم تحويل لـ ' + t.to });
    delete e.ref;
  }
  function transferForm(t) {
    const f = t && feeOf(t);
    openForm(t ? 'تعديل التحويل' : 'تحويل بين حساباتي', [
      accPick('from', 'من', t ? t.from : ACC_BANK), accPick('to', 'إلى', t ? t.to : ACC_CASH),
      { k: 'amount', l: 'المبلغ اللي وصل', t: 'number', v: t ? t.amount : '' },
      { k: 'fee', l: 'رسوم السحب أو التحويل (لو فيه)', t: 'number', v: f ? grossOf(f) : '', req: false, ph: '0' },
      { k: 'date', l: 'التاريخ', t: 'date', v: t ? t.date : todayStr() }
    ], o => {
      if (o.from === o.to) { toast('اختار حسابين مختلفين'); return; }
      if (!(o.amount > 0)) { toast('اكتب مبلغ صحيح'); return; }
      if (!Array.isArray(S.transfers)) S.transfers = [];
      const x = t || { id: uid() }; if (!t) S.transfers.push(x);
      Object.assign(x, { date: o.date || todayStr(), from: o.from, to: o.to, amount: r2(o.amount) });
      setFee(x, o.fee); save(); render();
      const extra = o.fee > 0 ? ' • والرسوم ' + fmt2(o.fee) + ' اتسجلت مصروف' : '';
      toast((walletBalance(o.from) < 0 ? '⚠️ رصيد ' + o.from + ' بقى بالسالب • ' : '🔁 ') + (t ? 'اتعدّل التحويل' : 'اتحوّل ' + fmt2(o.amount) + ' من ' + o.from + ' إلى ' + o.to) + extra);
    }, '<div class="mut" style="font-size:13px;margin-top:6px">الرسوم بتتخصم من حساب «من» وبتتحسب مصروف، والتحويل نفسه لأ.</div>' + (t ? delBtn('wTrDel', t.id, 'حذف التحويل ده') : ''));
  }
  A.wTransfer = () => transferForm(null);
  A.trEdit = d => { const t = (S.transfers || []).find(x => x.id === d.id); if (t) transferForm(t); };
  A.wTrDel = d => {
    const t = (S.transfers || []).find(x => x.id === d.id); if (!t) return; close();
    askC('حذف التحويل ده؟ الفلوس هترجع للحساب اللي اتحولت منه' + (feeOf(t) ? '، ورسومه هتتمسح كمان.' : '.'), () => { setFee(t, 0); S.transfers = S.transfers.filter(x => x !== t); save(); render(); }, 'حذف');
  };

  /* ---------- المرتجع ---------- */
  A.refund = d => {
    const x = S.expenses.find(e => e.id === d.id); if (!x) return;
    const list = (x.ref || []).map(r => `<div class="item"><span>↩️ ${shortD(r.date)}${r.pay ? ' • ' + esc(r.pay) : ''}</span><span class="row"><b>${fmt2(r.amount)}</b><button type="button" class="btn bad sm" data-act="refundDel" data-d="${esc(x.id)}" data-id="${esc(r.id)}" aria-label="إلغاء المرتجع">✕</button></span></div>`).join('');
    if (!(x.amount > 0)) { // رجع كله
      const f = $('#dform'); f.innerHTML = `<h2 style="margin-top:0">↩️ المصروف ده رجع كله</h2>${list}<button type="button" class="btn sec" id="dcancel" style="width:100%;margin-top:12px">تم</button>`;
      f.onsubmit = e => e.preventDefault(); $('#dcancel').onclick = close; if (!$('#dlg').open) $('#dlg').showModal(); return;
    }
    openForm('↩️ مرتجع من «' + (x.note || catOf(x.cat).name) + '»', [
      { k: 'amount', l: 'رجعلك كام؟ (بحد أقصى ' + fmt2(x.amount) + ')', t: 'number', v: x.amount },
      { k: 'date', l: 'رجع يوم', t: 'date', v: todayStr() },
      accPick('pay', 'دخل على أنهي حساب؟', x.pay || accDefault())
    ], o => {
      if (o.amount > x.amount && o.amount === Math.round(x.amount)) o.amount = x.amount; // الحد الأقصى معروض من غير قروش
      if (!(o.amount > 0) || o.amount > x.amount + 0.001) { toast('اكتب مبلغ من 1 لـ ' + fmt2(x.amount)); return; }
      if (!Array.isArray(x.ref)) x.ref = [];
      x.ref.push({ id: uid(), date: o.date || todayStr(), amount: r2(o.amount), pay: o.pay });
      x.amount = r2(x.amount - o.amount); save(); render(); toast('↩️ رجع ' + fmt2(o.amount) + ' على ' + o.pay);
    }, (list ? `<div style="margin-top:12px"><b>اللي رجع قبل كده</b>${list}</div>` : '') + '<div class="mut" style="font-size:13px;margin-top:8px">المبلغ بيتخصم من المصروف نفسه، فمجموع يومه وشهره بيقل، والفلوس بتدخل على الحساب في يوم رجوعها.</div>');
  };
  A.refundDel = d => {
    const x = S.expenses.find(e => e.id === d.d), r = x && (x.ref || []).find(y => y.id === d.id); if (!r) return;
    x.ref = x.ref.filter(y => y !== r); if (!x.ref.length) delete x.ref;
    x.amount = r2(x.amount + r.amount); save(); render(); toast('اتلغى المرتجع'); A.refund({ id: x.id });
  };

  /* ---------- تقسيم الفاتورة ---------- */
  // o: {total, cat, note} والجزء الأول دايمًا = الباقي بعد الأجزاء التانية، فالمجموع مضبوط من غير حساب
  function splitForm(o, done) {
    const f = $('#dform'), cats = v => S.cats.map(k => `<option value="${k.id}" ${k.id === v ? 'selected' : ''}>${k.icon} ${esc(k.name)}</option>`).join('');
    let parts = [{ cat: S.cats.find(k => k.id !== o.cat) ? S.cats.find(k => k.id !== o.cat).id : o.cat, amount: '', note: '' }], first = { cat: o.cat, note: o.note }, total = o.total || '';
    const row = (p, i) => `<div class="rv"><div class="rvl"><select data-sp="cat" data-i="${i}" aria-label="نوع الجزء ${i + 2}">${cats(p.cat)}</select><input class="rvA" data-sp="amount" data-i="${i}" dir="ltr" inputmode="decimal" placeholder="المبلغ" aria-label="مبلغ الجزء ${i + 2}" value="${esc(p.amount)}"></div><div class="rvl" style="margin:0"><input data-sp="note" data-i="${i}" placeholder="وصف (اختياري)" aria-label="وصف الجزء ${i + 2}" value="${esc(p.note)}"><button type="button" class="btn bad sm" data-sp="del" data-i="${i}" aria-label="شيل الجزء">✕</button></div></div>`;
    const rest = () => r2((calcVal(total) || 0) - parts.reduce((a, p) => a + (calcVal(p.amount) || 0), 0));
    const paintRest = () => { const v = rest(), el = $('#spRest'); el.textContent = fmt2(v); el.className = v > 0 ? 'ok' : 'bad'; };
    const paint = () => {
      f.innerHTML = `<div class="split"><h2 style="margin-top:0">✂️ قسّم الفاتورة</h2><label for="spT">إجمالي الفاتورة (${CUR})</label><input id="spT" dir="ltr" inputmode="decimal" value="${esc(total)}" ${o.lock ? 'readonly' : ''}>
        <div class="rv" style="margin-top:12px"><div class="rvl"><select data-sp="fcat" aria-label="النوع الأساسي">${cats(first.cat)}</select><b id="spRest" style="flex:none;min-width:80px;text-align:center"></b></div><div class="mut" style="font-size:12.5px">النوع الأساسي بياخد الباقي لوحده.</div></div>
        ${parts.map(row).join('')}<button type="button" class="btn sec sm" data-sp="add">+ نوع كمان</button>
        <div class="row" style="margin-top:14px"><button class="btn" style="flex:1">حفظ</button><button type="button" class="btn sec" id="dcancel">إلغاء</button></div></div>`;
      $('#dcancel').onclick = close; paintRest();
    };
    paint();
    f.oninput = f.onchange = e => { const t = e.target, k = t.dataset.sp; if (t.id === 'spT') total = t.value; else if (k === 'fcat') first.cat = t.value; else if (k) parts[+t.dataset.i][k] = t.value; paintRest(); };
    f.onclick = e => { const b = e.target.closest('button[data-sp]'); if (!b) return; if (b.dataset.sp === 'add') parts.push({ cat: S.cats[S.cats.length - 1].id, amount: '', note: '' }); else parts.splice(+b.dataset.i, 1); paint(); };
    f.onsubmit = e => {
      e.preventDefault(); const ps = parts.map(p => ({ cat: p.cat, note: p.note.trim(), amount: calcVal(p.amount) }));
      if (!(calcVal(total) > 0)) { toast('اكتب إجمالي الفاتورة'); return; }
      if (!ps.length || ps.some(p => !(p.amount > 0))) { toast('اكتب مبلغ لكل نوع'); return; }
      if (!(rest() > 0)) { toast('الأجزاء أكبر من إجمالي الفاتورة أو قدّه'); return; }
      close(); done({ cat: first.cat, amount: rest() }, ps);
    };
    // الدايلوج مشترك: نشيل المستمعين لما يتقفل
    $('#dlg').addEventListener('close', () => { f.oninput = f.onchange = f.onclick = null; }, { once: true });
    if (!$('#dlg').open) $('#dlg').showModal();
  }
  function pushParts(x, first, ps) {
    x.grp = x.grp || uid(); x.amount = first.amount; x.cat = first.cat;
    ps.forEach(p => S.expenses.push(Object.assign({ id: uid(), amount: p.amount, cat: p.cat, date: x.date, note: p.note || x.note || '', grp: x.grp }, x.pay ? { pay: x.pay } : {})));
    save(); render(); toast('✂️ اتقسمت على ' + (ps.length + 1) + ' أنواع');
  }
  A.splitEx = d => {
    const x = S.expenses.find(e => e.id === d.id); if (!x) return;
    if (x.ref && x.ref.length) { close(); toast('المصروف ده فيه مرتجع. الغي المرتجع الأول وبعدين قسّمه'); return; }
    splitForm({ total: x.amount, cat: x.cat, note: x.note, lock: true }, (first, ps) => pushParts(x, first, ps));
  };
  // من شاشة الإضافة: بنحفظ الجزء الأساسي من نفس زرار «إضافة» (عشان الحساب وصورة الفاتورة)، وبعدين الباقي
  A.splitAdd = () => {
    if (!AD) return;
    splitForm({ total: ($('#eAmt').value || '').trim(), cat: $('#eCat').value, note: $('#eNote').value }, (first, ps) => {
      const had = new Set(S.expenses.map(e => e.id));
      $('#eAmt').value = first.amount; $('#eCat').value = first.cat; A.saveExpense();
      const x = S.expenses.find(e => !had.has(e.id)); if (x) pushParts(x, first, ps);
    });
  };

  /* ---------- بداية الشهر ---------- */
  A.monthStart = () => openForm('📅 شهرك بيبدأ يوم كام؟', [{ k: 'd', l: 'يوم نزول المرتب المعتاد', t: 'select', opts: Array.from({ length: 28 }, (_, i) => [i + 1, i ? 'يوم ' + (i + 1) : 'يوم 1 (الشهر العادي)']), v: msDay() }], o => {
    setMonthStart(o.d); save(); render(); toast(msPlain() ? '📅 رجع الشهر العادي' : '📅 ' + mName(CURM) + ': ' + mRange(CURM));
  }, '<div class="mut" style="font-size:13.5px;margin-top:8px;line-height:1.7">المصاريف والميزانيات و«الفاضل» هيتحسبوا من اليوم ده للي قبله في الشهر اللي بعده. مثلاً لو اخترت 25، شهر يناير يبقى من 25 ديسمبر لـ 24 يناير. لو القبض نزل بدري أو اتأخر، سجّله بتاريخه واختار «بداية شهر جديد»، والشهر هيبدأ من يومها. مفيش حاجة في بياناتك بتتغير، وتقدر ترجعه في أي وقت.</div>');
  const oldCards = window.viewMoreCards;
  window.viewMoreCards = function () {
    return oldCards.apply(this, arguments) + `<div class="card"><h3>📅 بداية الشهر</h3><div class="mut" style="margin-bottom:8px">${msPlain() ? 'شهرك بيبدأ يوم 1.' : `شهرك بيبدأ مع كل قبض، والمعتاد يوم ${msDay()}. دلوقتي ${mName(CURM)}: ${mRange(CURM)}.`} لو القبض نزل في يوم مختلف، سجّله من «+ دخل» واختار «بداية شهر جديد».<br></div><button class="btn" data-act="monthStart">غيّر يوم البداية</button></div>`;
  };
  render();
})();
