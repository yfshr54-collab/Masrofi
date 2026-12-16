/* v2.10: الدخل الثابت (المرتب) بيتسجل لوحده كل شهر في ميعاده.
 * S.recInc = [{id, label, amount, wallet, day, start, end, autoFrom, autoDone:[شهور اتعملت]}]
 * كل دخل اتسجل تلقائي عليه rid. «تراجع» بيشيل الدخل ومش بيرجع يتسجل في نفس الشهر.
 */
(() => {
  const dimOf = m => new Date(+m.slice(0, 4), +m.slice(5), 0).getDate();
  const dayIn = (m, d) => m + '-' + pad(Math.min(+d || 1, dimOf(m)));
  const list = () => (Array.isArray(S.recInc) ? S.recInc : (S.recInc = []));
  const active = (r, m) => (!r.start || r.start <= m) && (!r.end || r.end >= m);
  const posted = (r, m) => S.income.some(x => x.rid === r.id && x.month === m);

  // رسالة «تراجع» عامة (بتستنى لو فيه رسالة تانية ظاهرة)
  window.undoLater = function undoLater(msg, fn, n) {
    n = n || 0;
    let el = document.getElementById('toastu'); const busy = el && el.classList.contains('show');
    if ((busy || performance.now() < 2600) && n < 40) { setTimeout(() => undoLater(msg, fn, n + 1), 500); return; }
    if (!el) { el = document.createElement('div'); el.id = 'toastu'; document.body.appendChild(el); }
    el.innerHTML = '<span></span><button type="button">تراجع</button>'; el.firstChild.textContent = msg; el.classList.add('show');
    el.querySelector('button').onclick = () => { fn(); el.classList.remove('show'); save(); render(); toast('اتلغى ✅'); };
    clearTimeout(undoLater.t); undoLater.t = setTimeout(() => el.classList.remove('show'), 7000);
  };

  window.recIncRun = function () {
    if (LOCKED || LOADING || !Array.isArray(S.recInc) || !S.recInc.length) return [];
    const today = todayStr(), cur = today.slice(0, 7), out = []; let changed = false;
    S.recInc.forEach(r => {
      let m = r.autoFrom || cur; if (r.start && m < r.start) m = r.start;
      if (mdiff(m, cur) > 12) m = addM(cur, -12);
      if (!Array.isArray(r.autoDone)) r.autoDone = [];
      for (; m <= cur; m = addM(m, 1)) {
        if (r.end && m > r.end) break;
        const date = dayIn(m, r.day);
        if (date > today) break;
        if (r.autoDone.includes(m)) continue;
        r.autoDone.push(m); changed = true;
        if (posted(r, m)) continue;
        const wallet = accNames().includes(r.wallet) ? r.wallet : accDefault();
        const x = { id: uid(), month: m, date, label: r.label, amount: r.amount, wallet, rid: r.id, auto: 1 };
        S.income.push(x); out.push(x);
      }
      if (r.autoDone.length > 24) r.autoDone = r.autoDone.slice(-24);
    });
    if (!changed) return out;
    save();
    if (out.length) {
      const ids = out.map(x => x.id);
      undoLater(out.length === 1 ? `💰 اتسجل تلقائيًا: ${out[0].label} على ${out[0].wallet}` : `💰 اتسجل تلقائيًا ${out.length} دخل ثابت`, () => { S.income = S.income.filter(x => !ids.includes(x.id)); });
    }
    return out;
  };
  // أول شهر هيتسجل فيه تلقائي: الشهر ده لو ميعاده لسه ما جاش ومتسجلش، وإلا الشهر الجاي
  const fromFor = r => { const today = todayStr(), cur = today.slice(0, 7); return dayIn(cur, r.day) >= today && !posted(r, cur) ? cur : addM(cur, 1); };

  // للتقويم: الدخل الثابت المتوقع في الفترة
  window.recIncExpected = (from, to) => {
    const out = [];
    list().forEach(r => {
      for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = addM(m, 1)) {
        if (!active(r, m) || (r.autoFrom && m < r.autoFrom)) continue;
        const date = dayIn(m, r.day);
        if (date < from || date > to || posted(r, m) || (r.autoDone || []).includes(m)) continue;
        out.push({ date, r });
      }
    });
    return out;
  };

  // إضافة دخل: اختيار «يتكرر كل شهر»
  A.addIncome = () => {
    const d0 = M === CURM ? +todayStr().slice(8) : 1;
    openForm('إضافة دخل', [
      { k: 'label', l: 'النوع', v: S.income.some(x => x.month === M) ? 'دخل إضافي' : 'المرتب' },
      { k: 'amount', l: 'المبلغ', t: 'number' },
      { k: 'wallet', l: 'يتضاف على أنهي حساب؟', t: 'select', opts: accNames().map(n => [n, n]), v: accNames().includes(ACC_BANK) ? ACC_BANK : accDefault() },
      { k: 'rec', l: 'بيتكرر؟', t: 'select', opts: [['', 'مرة واحدة'], ['1', '🔁 كل شهر — يتسجل لوحده في ميعاده']], v: '' },
      { k: 'day', l: 'يوم نزوله في الشهر (للمتكرر)', t: 'number', v: d0, req: false }
    ], o => {
      const date = M === CURM ? todayStr() : M + '-01', wallet = o.wallet || accDefault();
      const x = { id: uid(), month: M, date, label: o.label || 'دخل', amount: o.amount, wallet };
      if (o.rec === '1') {
        const r = { id: uid(), label: x.label, amount: o.amount, wallet, day: Math.min(28, Math.max(1, Math.round(o.day) || d0)), start: M, end: '', autoFrom: addM(M, 1), autoDone: [M] };
        list().push(r); x.rid = r.id;
      }
      S.income.push(x); save(); render();
      toast('💰 اتضاف ' + fmt2(o.amount) + ' على ' + wallet + (x.rid ? ' • وهيتسجل لوحده كل شهر' : ''));
    });
  };

  function recForm(r) {
    openForm(r ? 'تعديل دخل ثابت' : 'دخل ثابت جديد', [
      { k: 'label', l: 'الاسم (مرتب، إيجار شقة، معاش...)', v: r ? r.label : 'المرتب' },
      { k: 'amount', l: 'المبلغ الشهري', t: 'number', v: r ? r.amount : '' },
      { k: 'wallet', l: 'بيتضاف على أنهي حساب؟', t: 'select', opts: accNames().map(n => [n, n]), v: r && accNames().includes(r.wallet) ? r.wallet : (accNames().includes(ACC_BANK) ? ACC_BANK : accDefault()) },
      { k: 'day', l: 'يوم نزوله (1-28)', t: 'number', v: r ? r.day : 1 },
      { k: 'end', l: 'آخر شهر', t: 'select', opts: [['', 'مستمر']].concat(monthOpts(CURM, 60)), v: r ? r.end || '' : '' }
    ], o => {
      const day = Math.min(28, Math.max(1, Math.round(o.day) || 1));
      const x = r || { id: uid(), start: CURM, autoDone: [] };
      Object.assign(x, { label: o.label || 'دخل', amount: o.amount, wallet: o.wallet, day, end: o.end });
      if (!r) { x.autoFrom = fromFor(x); list().push(x); }
      save(); render();
      if (!r) toast('🔁 هيتسجل لوحده من ' + shortD(dayIn(x.autoFrom, day)));
    });
  }
  A.recAdd = () => recForm(null);
  A.recEdit = d => recForm(list().find(x => x.id === d.id));
  A.recDel = d => askC('وقف الدخل الثابت ده؟ اللي اتسجل قبل كده هيفضل زي ما هو.', () => { S.recInc = list().filter(x => x.id !== d.id); save(); render(); }, 'وقف');

  // قسم في تاب «الثابتة»
  const origFixed = window.viewFixed;
  window.viewFixed = function (c) {
    const rows = list().filter(r => !r.end || r.end >= CURM).map(r => {
      const m = M, done = posted(r, m);
      return `<div class="item"><span>💰 <b>${esc(r.label)}</b><br><span class="mut">يوم ${r.day} • على ${esc(r.wallet)}${r.end ? ' • لحد ' + mName(r.end) : ''}</span></span><span class="row"><b>${fmt(r.amount)}</b>${done ? '<span class="tag ok">✅ اتسجل</span>' : ''}<button class="btn sec sm" data-act="recEdit" data-id="${r.id}" aria-label="تعديل">✎</button><button class="btn bad sm" data-act="recDel" data-id="${r.id}" aria-label="وقف">✕</button></span></div>`;
    }).join('');
    return origFixed.apply(this, arguments) + `<div class="card"><div class="row between"><h3>💵 الدخل الثابت</h3><button class="btn sm" data-act="recAdd">+ دخل ثابت</button></div>
      ${rows || '<div class="mut">المرتب أو أي دخل بييجي كل شهر: سجّله مرة واحدة وهيتسجل لوحده في ميعاده على الحساب اللي تختاره، ومعاه «تراجع».</div>'}</div>`;
  };

  let running = false;
  const origRender = window.render;
  window.render = function () {
    if (!running && !LOCKED && !LOADING) { running = true; try { recIncRun(); } catch (e) { console.warn('recInc', e); } running = false; }
    return origRender.apply(this, arguments);
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !LOCKED && !LOADING && recIncRun().length) render(); });
  render();
})();
