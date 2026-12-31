/* v2.10: الجمعيات.
 * S.gam = [{id, name, amount (القسط الشهري), n (عدد الشهور/الأعضاء), turn (دورك رقم كام), start (أول شهر),
 *           day (يوم الدفع), pre (1 = بتدفع مقدم: قسط يناير ميعاده في ديسمبر), pay (الحساب اللي بتدفع منه), inst:[{id, m, date, amount, pay}], got:{date, amount, wallet}|null}]
 * القسط بيتخصم من الحساب (زي التحويش) ومش بيتحسب مصروف. القبض بيدخل على الحساب ومش بيتحسب دخل،
 * لأنه فلوسك راجعة. القسط بيتحسب على الشهر بتاعه (p.m) مهما كان تاريخ الدفع، ضمن الادخار والتزامات الشهر.
 */
(() => {
  const dimOf = m => new Date(+m.slice(0, 4), +m.slice(5), 0).getDate();
  const dayIn = (m, d) => m + '-' + pad(Math.min(+d || 1, dimOf(m)));
  const list = () => (Array.isArray(S.gam) ? S.gam : (S.gam = []));
  // ميعاد دفع قسط شهر m، والشهر اللي ميعاد قسطه في الشهر العادي c
  const dueD = window.gamDue = (g, m) => dayIn(g.pre ? addM(m, -1) : m, g.day);
  const labOf = window.gamLab = (g, c) => g.pre ? addM(c, 1) : c;
  const months = g => Array.from({ length: g.n }, (_, i) => addM(g.start, i));
  const paidM = (g, m) => (g.inst || []).some(p => p.m === m);
  const turnM = g => addM(g.start, g.turn - 1);
  const total = g => g.amount * g.n;
  window.gamInfo = g => {
    const ms = months(g), paid = ms.filter(m => paidM(g, m)), cur = labOf(g, calMonth());
    const late = ms.filter(m => m < cur && !paidM(g, m)), next = ms.find(m => !paidM(g, m)) || null;
    const paidSum = (g.inst || []).reduce((a, p) => a + p.amount, 0);
    return { ms, paid: paid.length, late, next, paidSum, turn: turnM(g), end: ms[ms.length - 1], total: total(g), done: !next && !!g.got };
  };

  // الشهر: القسط ضمن الادخار (اتدفع) والتزامات الشهر (لسه)
  const origCalc = window.calc;
  window.calc = function (m) {
    const c = origCalc.apply(this, arguments);
    let paid = 0, due = 0;
    list().forEach(g => {
      (g.inst || []).forEach(p => { if (p.m === m) paid += p.amount; });
      if (months(g).includes(m) && !paidM(g, m)) due += g.amount; // قسط يناير بيتحسب على يناير، حتى لو اتدفع في ديسمبر
    });
    if (paid || due) {
      c.gamPaid = paid; c.gamDue = due;
      c.saveNow += paid; c.saveDue += due; c.cash -= paid; c.free -= paid + due;
      if (c.daysLeft) c.daily = c.free / c.daysLeft;
    }
    return c;
  };

  function gamForm(g) {
    openForm(g ? 'تعديل الجمعية' : '🤝 جمعية جديدة', [
      { k: 'name', l: 'الاسم (مثلاً: جمعية الشغل)', v: g ? g.name : '' },
      { k: 'amount', l: 'القسط الشهري', t: 'number', v: g ? g.amount : '' },
      { k: 'n', l: 'عدد الشهور (عدد الأعضاء)', t: 'number', v: g ? g.n : 10 },
      { k: 'turn', l: 'دورك تقبض في الشهر رقم كام؟', t: 'number', v: g ? g.turn : 1 },
      { k: 'start', l: 'أول شهر', t: 'select', opts: monthOpts(addM(calMonth(), -24), 48), v: g ? g.start : calMonth() },
      { k: 'day', l: 'يوم دفع القسط (1-28)', t: 'number', v: g ? g.day : 1 },
      { k: 'pre', l: 'ميعاد الدفع', t: 'select', opts: [['', 'في نفس الشهر (قسط يناير في يناير)'], ['1', 'مقدم (قسط يناير بيتدفع في ديسمبر)']], v: g && g.pre ? '1' : '' },
      Object.assign(accField('بتدفع القسط من أنهي حساب؟'), { v: g && accNames().includes(g.pay) ? g.pay : accDefault() })
    ], o => {
      const n = Math.round(o.n), turn = Math.round(o.turn);
      if (!(o.amount > 0) || !(n >= 2 && n <= 60)) { toast('اكتب قسط صحيح وعدد شهور من 2 لـ 60'); return; }
      if (!(turn >= 1 && turn <= n)) { toast('دورك لازم يكون من 1 لـ ' + n); return; }
      const x = g || { id: uid(), inst: [], got: null };
      Object.assign(x, { name: o.name || 'جمعية', amount: o.amount, n, turn, start: o.start, day: Math.min(28, Math.max(1, Math.round(o.day) || 1)), pay: o.pay, pre: o.pre ? 1 : 0 });
      if (!g) list().unshift(x);
      save(); render(); toast(g ? '✅ اتعدلت' : `🤝 اتضافت: هتقبض ${fmt(total(x))} في ${mName(turnM(x))}`);
    });
  }
  A.gamAdd = () => gamForm(null);
  A.gamEdit = d => gamForm(list().find(x => x.id === d.id));
  A.gamDel = d => askC('مسح الجمعية؟ أقساطها والقبض هيتشالوا من أرصدة حساباتك.', () => { S.gam = list().filter(x => x.id !== d.id); save(); render(); }, 'مسح');
  A.gamPay = d => {
    const g = list().find(x => x.id === d.id); if (!g) return;
    const un = months(g).filter(m => !paidM(g, m)); if (!un.length) { toast('كل الأقساط اتدفعت 🎉'); return; }
    openForm('قسط «' + g.name + '»', [
      { k: 'm', l: 'القسط ده بتاع شهر إيه؟ (هيتحسب عليه مهما كان تاريخ الدفع)', t: 'select', opts: un.map(m => [m, mName(m)]), v: un[0] },
      { k: 'amount', l: 'المبلغ', t: 'number', v: g.amount },
      { k: 'date', l: 'تاريخ الدفع', t: 'date', v: todayStr() },
      Object.assign(accField('دفعت من أنهي حساب؟'), { v: accNames().includes(g.pay) ? g.pay : accDefault() })
    ], o => {
      if (!(o.amount > 0)) return;
      if (!Array.isArray(g.inst)) g.inst = [];
      g.inst.push({ id: uid(), m: o.m, date: o.date || todayStr(), amount: o.amount, pay: o.pay });
      accUsed(o.pay); save(); render(); toast('✅ اتسجل قسط ' + mName(o.m) + ' من ' + o.pay);
    });
  };
  A.gamInstDel = d => { const g = list().find(x => x.id === d.d); if (!g) return; g.inst = (g.inst || []).filter(p => p.id !== d.id); save(); render(); };
  A.gamGot = d => {
    const g = list().find(x => x.id === d.id); if (!g) return;
    openForm('🎉 قبضت «' + g.name + '»', [
      { k: 'amount', l: 'المبلغ اللي قبضته', t: 'number', v: total(g) },
      { k: 'date', l: 'التاريخ', t: 'date', v: todayStr() },
      { k: 'wallet', l: 'دخل على أنهي حساب؟', t: 'select', opts: accNames().map(n => [n, n]), v: accNames().includes(g.pay) ? g.pay : accDefault() }
    ], o => { if (!(o.amount > 0)) return; g.got = { date: o.date || todayStr(), amount: o.amount, wallet: o.wallet }; save(); render(); toast('🎉 مبروك! اتضاف ' + fmt2(o.amount) + ' على ' + o.wallet); });
  };
  A.gamGotUndo = d => askC('إلغاء تسجيل القبض؟ المبلغ هيتشال من رصيد الحساب.', () => { const g = list().find(x => x.id === d.id); if (g) g.got = null; save(); render(); }, 'إلغاء القبض');

  function gamCard(g) {
    const i = gamInfo(g), cur = labOf(g, calMonth()), thisDue = i.ms.includes(cur) && !paidM(g, cur);
    let status = '';
    if (i.late.length) status += `<div class="call red" style="margin:8px 0">⏰ متأخر ${i.late.length} قسط (${i.late.map(mName).join('، ')})</div>`;
    if (thisDue) status += `<div class="mut" style="margin:6px 0">قسط ${mName(cur)} يوم ${g.pre ? shortD(dueD(g, cur)) : g.day}: <b>${fmt(g.amount)}</b></div>`;
    else if (i.ms.includes(cur)) status += '<div class="mut" style="margin:6px 0">✅ قسط الشهر ده اتدفع</div>';
    else if (cur < g.start) status += `<div class="mut" style="margin:6px 0">بتبدأ ${mName(g.start)}</div>`;
    const turnTxt = g.got ? `✅ قبضت ${fmt(g.got.amount)} يوم ${shortD(g.got.date)} على ${esc(g.got.wallet)} <button class="link" data-act="gamGotUndo" data-id="${g.id}">إلغاء</button>`
      : cur >= i.turn ? `🎉 دورك تقبض (${mName(i.turn)}) <button class="btn sm" data-act="gamGot" data-id="${g.id}">قبضت</button>`
      : `هتقبض <b>${fmt(i.total)}</b> في ${mName(i.turn)} (بعد ${mdiff(cur, i.turn)} شهر)`;
    const log = (g.inst || []).slice().sort((a, b) => b.date.localeCompare(a.date)).map(p => `<div class="item"><span>${mName(p.m)} <span class="mut">• ${p.date} • ${esc(p.pay || '')}</span></span><span class="row"><b>${fmt(p.amount)}</b><button class="btn bad sm" data-act="gamInstDel" data-d="${g.id}" data-id="${p.id}" aria-label="حذف القسط">✕</button></span></div>`).join('');
    return `<div class="card" data-ent="gam" data-id="${g.id}"><div class="row between"><h3 style="margin:0">🤝 ${esc(g.name)}</h3><span class="row"><button class="btn sec sm" data-act="gamEdit" data-id="${g.id}">تعديل</button><button class="btn bad sm" data-act="gamDel" data-id="${g.id}">حذف</button></span></div>
      <div class="grid" style="margin:10px 0"><div class="kpi"><small>القسط الشهري</small><b>${fmt(g.amount)}</b></div><div class="kpi"><small>دفعت</small><b class="ok">${i.paid} من ${g.n}</b></div><div class="kpi"><small>إجمالي اللي دفعته</small><b>${fmt(i.paidSum)}</b></div><div class="kpi"><small>دورك</small><b>${g.turn} من ${g.n}</b></div></div>
      ${prog(i.paid / g.n * 100, 'var(--pri2)')}
      <div style="margin:8px 0">${turnTxt}</div>${status}
      <div class="row">${i.next ? `<button class="btn sm" data-act="gamPay" data-id="${g.id}">+ دفعت قسط</button>` : '<span class="tag ok">كل الأقساط اتدفعت</span>'}</div>
      ${log ? `<details style="margin-top:10px"><summary class="mut">سجل الأقساط (${g.inst.length})</summary>${log}</details>` : ''}
      <div class="mut" style="font-size:12px;margin-top:6px">من ${mName(g.start)} لـ ${mName(i.end)} • يوم ${g.day}${g.pre ? ' (مقدم)' : ''} • القسط بيتحسب على الشهر بتاعه • القسط مش بيتحسب مصروف، والقبض مش بيتحسب دخل.</div></div>`;
  }

  // تاب المدخرات
  const origGoals = window.viewGoals;
  window.viewGoals = function (c) {
    const gs = list(), head = `<div class="row between" style="margin-top:16px"><h2>🤝 الجمعيات</h2><button class="btn" data-act="gamAdd">+ جمعية</button></div>`;
    const body = gs.length ? gs.map(gamCard).join('') : '<div class="card mut">سجّل الجمعية مرة واحدة: القسط وعدد الشهور ودورك. التطبيق هيفكّرك بالقسط، ويقولك فاضل كام وهتقبض إمتى.</div>';
    return origGoals.apply(this, arguments) + head + body;
  };

  // تنبيه في الرئيسية: قسط قرب أو متأخر، أو دورك تقبض
  attnAdd('gam', () => {
    if (M !== CURM) return null;
    const today = todayStr(), lines = []; let lvl = 0;
    list().forEach(g => {
      const i = gamInfo(g), cur = labOf(g, calMonth());
      if (i.late.length) lvl = 2, lines.push(`<div class="item"><span>🤝 ${esc(g.name)} — متأخر ${i.late.length} قسط</span><button class="btn sm" data-act="gamPay" data-id="${g.id}">دفعت</button></div>`);
      else if (i.ms.includes(cur) && !paidM(g, cur)) { const dd = Math.round((toD(dueD(g, cur)) - toD(today)) / 864e5); if (dd <= 3) lvl = Math.max(lvl, dd < 0 ? 2 : 1), lines.push(`<div class="item"><span>🤝 قسط ${esc(g.name)} — ${dd < 0 ? 'اتأخر ' + (-dd) + ' يوم' : dd === 0 ? 'النهاردة' : 'بعد ' + dd + ' يوم'}</span><span class="row"><b>${fmt(g.amount)}</b><button class="btn sm" data-act="gamPay" data-id="${g.id}">دفعت</button></span></div>`); }
      if (!g.got && cur >= i.turn) lines.push(`<div class="item"><span>🎉 دورك تقبض ${esc(g.name)}</span><button class="btn sm" data-act="gamGot" data-id="${g.id}">قبضت</button></div>`);
    });
    return lines.length ? { lvl, html: lines.join('') } : null;
  }, 30);

  // التذكيرات
  window.reminderHooks = window.reminderHooks || [];
  window.reminderHooks.push((ds, priv, push, endOf, tsOf, addDay) => {
    list().forEach(g => {
      const m = labOf(g, ds.slice(0, 7));
      const name = priv ? 'الجمعية' : g.name;
      if (months(g).includes(m) && !paidM(g, m) && dueD(g, m) === ds) {
        push({ id: 'gm:' + g.id + ':' + ds, at: tsOf(ds, '10:00'), until: endOf(addDay(ds, 1)), title: '🤝 قسط ' + name + ' النهاردة', body: 'بعد ما تدفعه دوس «دفعت قسط» في مصروفي.' });
        const pd = addDay(ds, -1);
        push({ id: 'gp:' + g.id + ':' + ds, at: tsOf(pd, '20:00'), until: endOf(pd), title: '⏰ بكرة قسط ' + name, body: 'جهّز القسط.' });
      }
      if (!g.got && turnM(g) === m && dueD(g, m) === ds) push({ id: 'gt:' + g.id + ':' + ds, at: tsOf(ds, '10:00'), until: endOf(addDay(ds, 3)), title: '🎉 النهاردة دورك تقبض ' + name, body: 'لما تقبض سجّلها في مصروفي عشان تدخل على حسابك.' });
    });
  });

  render();
})();
