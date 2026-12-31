/* v2.10: تقويم الفلوس الجاية — مواعيد الثابت والدخل الثابت والجمعيات وسداد الكروت على تقويم واحد،
 * ورصيدك المتوقع كل يوم (من إجمالي فلوسك النهاردة، واختياري: ناقص متوسط صرفك اليومي).
 * سداد الكارت «تحويل» بين حساباتك، فبيظهر بس ما بيغيّرش الإجمالي.
 */
(() => {
  const dimOf = m => new Date(+m.slice(0, 4), +m.slice(5), 0).getDate();
  const dayIn = (m, d) => m + '-' + pad(Math.min(+d || 1, dimOf(m)));
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const addDay = (ds, n) => { const d = toD(ds); d.setDate(d.getDate() + n); return ymd(d); };
  const r2 = n => Math.round(n * 100) / 100;

  // كل الحركات المتوقعة من النهاردة لحد «to». المتأخر بيتحط النهاردة.
  window.upcomingItems = function (to) {
    const today = todayStr(), cur = today.slice(0, 7), out = [];
    const put = (date, amt, label, icon, o) => { const late = date < today; out.push(Object.assign({ date: late ? today : date, amt, label, icon, late }, o || {})); };
    // المصاريف الثابتة (بفترات التطبيق، والباقي بالشهر العادي)
    for (let m = CURM; m <= mOf(to); m = addM(m, 1)) {
      (S.fixed || []).forEach(f => {
        if (f.start > m || (f.end && f.end < m)) return;
        if (S.expenses.some(e => e.fid === f.id && mOf(e.date) === m)) return;
        if (f.auto && (f.autoFrom || '') <= m && (f.autoDone || []).includes(m)) return;
        const d = fixedDueOf(f, m); if (d > to || (d < today && m !== CURM)) return;
        put(d, -f.amount, f.name, '📌');
      });
    }
    for (let m = cur; m <= to.slice(0, 7); m = addM(m, 1)) {
      // الجمعيات
      (S.gam || []).forEach(g => {
        const i = gamInfo(g), x = gamLab(g, m), d = gamDue(g, x);
        if (i.ms.includes(x) && !(g.inst || []).some(p => p.m === x) && d <= to && (d >= today || m === cur)) put(d, -g.amount, 'قسط ' + g.name, '🤝');
        if (!g.got && i.turn === x && d <= to && (d >= today || m === cur)) put(d, +i.total, 'قبض ' + g.name, '🎉');
      });
      // الكروت الائتمانية
      accNames().filter(accIsCredit).forEach(n => {
        const c = ccInfo(n); if (!c.owed || !c.dueDay) return;
        const d = dayIn(m, c.dueDay); if (d < today || d > to || m !== c.due.slice(0, 7)) return;
        put(d, -c.owed, 'سداد ' + n, '💳', { neutral: true });
      });
    }
    // الجمعيات المتأخرة من شهور فاتت
    (S.gam || []).forEach(g => gamInfo(g).late.forEach(m => put(gamDue(g, m), -g.amount, 'قسط ' + g.name + ' (' + mName(m) + ')', '🤝')));
    // الدخل الثابت
    recIncExpected(today, to).forEach(x => put(x.date, +x.r.amount, x.r.label, '💰'));
    return out.sort((a, b) => a.date.localeCompare(b.date) || a.amt - b.amt);
  };

  // متوسط الصرف اليومي (من غير الثابت) في آخر 30 يوم
  const avgDaily = () => { const today = todayStr(), from = addDay(today, -30); return S.expenses.filter(e => !e.fid && e.date > from && e.date <= today).reduce((a, e) => a + e.amount, 0) / 30; };

  // الرصيد المتوقع لكل يوم من النهاردة لحد to
  window.projection = function (to, useAvg) {
    const today = todayStr(), items = upcomingItems(to), avg = useAvg ? Math.round(avgDaily()) : 0, days = {};
    let bal = accTotal(), min = { bal: Infinity, date: today };
    for (let d = today; d <= to; d = addDay(d, 1)) {
      const its = items.filter(x => x.date === d);
      bal += its.reduce((a, x) => a + (x.neutral ? 0 : x.amt), 0) - (d > today ? avg : 0);
      days[d] = { bal: r2(bal), items: its };
      if (bal < min.bal) min = { bal: r2(bal), date: d };
    }
    return { days, items, avg, min, end: r2(bal) };
  };

  const amt = x => `<b style="color:var(--${x.neutral ? 'mut' : x.amt < 0 ? 'bad' : 'ok'});white-space:nowrap">${x.amt < 0 ? '−' : '+'}${fmt(Math.abs(x.amt))}</b>`;
  const itemRow = x => `<div class="item"><span>${x.icon} ${esc(x.label)} <span class="mut" style="font-size:12px">— ${x.late ? 'متأخر' : dayName(x.date) + ' ' + shortD(x.date)}${x.neutral ? ' • تحويل' : ''}</span></span>${amt(x)}</div>`;

  let CM = null, SEL = null;
  const useAvg = () => UI.calAvg !== false;
  A.calMoney = () => { CM = CM && CM >= calMonth() ? CM : todayStr().slice(0, 7); SEL = null; paint(); if (!$('#dlg').open) $('#dlg').showModal(); };
  A.calNav = d => { const n = addM(CM, +d.id), cur = todayStr().slice(0, 7); if (n < cur || mdiff(cur, n) > 2) return; CM = n; SEL = null; paint(); };
  A.calSel = d => { SEL = SEL === d.id ? null : d.id; paint(); };
  A.calAvgTog = () => { UI.calAvg = !useAvg(); saveUI(); paint(); };

  function paint() {
    const f = $('#dform'), today = todayStr(), cur = today.slice(0, 7), last = dayIn(CM, 31);
    const P = projection(last, useAvg()), first = CM + '-01', dim = dimOf(CM);
    const start = (toD(first).getDay() + 1) % 7; // السبت أول الأسبوع
    const WDS = ['سبت', 'حد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة'];
    let cells = WDS.map(w => `<div class="calh">${w}</div>`).join('') + '<div></div>'.repeat(start);
    for (let i = 1; i <= dim; i++) {
      const ds = CM + '-' + pad(i), p = P.days[ds], its = p ? p.items : [];
      const neg = p && p.bal < 0, past = ds < today;
      const dots = its.slice(0, 3).map(x => `<i style="background:var(--${x.neutral ? 'mut' : x.amt < 0 ? 'bad' : 'ok'})"></i>`).join('');
      cells += `<button type="button" class="calc2${ds === today ? ' today' : ''}${SEL === ds ? ' sel' : ''}${neg ? ' neg' : ''}${past ? ' past' : ''}" data-act="calSel" data-id="${ds}" ${past ? 'disabled' : ''} aria-label="${shortD(ds)}${its.length ? '، ' + its.length + ' حركة' : ''}"><span>${i}</span><em>${dots}</em></button>`;
    }
    const sel = SEL && P.days[SEL];
    const monthItems = P.items.filter(x => x.date.slice(0, 7) === CM);
    const detail = sel ? `<div class="card" style="margin:10px 0;padding:10px"><b>${dayName(SEL)} ${shortD(SEL)}</b>${sel.items.map(itemRow).join('') || '<div class="mut">مفيش مواعيد اليوم ده.</div>'}<div class="item"><span>الرصيد المتوقع آخر اليوم</span><b style="color:var(--${sel.bal < 0 ? 'bad' : 'ok'})">${accMoney(sel.bal)}</b></div></div>` : '';
    const endM = P.days[last];
    f.innerHTML = `<h2 style="margin-top:0">📆 الفلوس الجاية</h2>
      <div class="row between" style="margin-bottom:6px"><button type="button" class="btn sec sm" data-act="calNav" data-id="-1" ${CM <= cur ? 'disabled' : ''} aria-label="الشهر اللي فات">›</button><b>${mName(CM)}</b><button type="button" class="btn sec sm" data-act="calNav" data-id="1" ${mdiff(cur, CM) >= 2 ? 'disabled' : ''} aria-label="الشهر الجاي">‹</button></div>
      <div class="calg">${cells}</div>${detail}
      <div class="item"><span>فلوسك النهاردة</span><b>${accMoney(accTotal())}</b></div>
      <div class="item"><span>المتوقع آخر ${mName(CM)}</span><b style="color:var(--${endM && endM.bal < 0 ? 'bad' : 'ok'})">${endM ? accMoney(endM.bal) : '—'}</b></div>
      <div class="item"><span>أقل رصيد متوقع</span><b style="color:var(--${P.min.bal < 0 ? 'bad' : 'inherit'})">${accMoney(P.min.bal)} <small class="mut">(${shortD(P.min.date)})</small></b></div>
      ${P.min.bal < 0 ? `<div class="call red" style="margin-top:8px">⚠️ على الحساب ده فلوسك هتخلص يوم ${dayName(P.min.date)} ${shortD(P.min.date)}. أجّل مصروف أو حوّل من حساب تاني.</div>` : ''}
      <label class="row" style="gap:10px;margin:10px 0;cursor:pointer"><input type="checkbox" data-act="calAvgTog" ${useAvg() ? 'checked' : ''} style="width:auto"><span>احسب متوسط صرفك اليومي كمان (${fmtA(P.avg || avgDaily())} في اليوم)</span></label>
      <h3 style="margin:12px 0 4px">مواعيد ${mName(CM)}</h3>${monthItems.map(itemRow).join('') || '<div class="mut">مفيش مواعيد في الشهر ده.</div>'}
      <div class="mut" style="font-size:12px;margin-top:8px">بيحسب: المصاريف الثابتة، والدخل الثابت، وأقساط الجمعيات وقبضها، وسداد الكروت. الديون والمدخرات مش داخلة لأن مالهاش يوم محدد.</div>
      <div class="row" style="margin-top:12px"><button type="button" class="btn sec" id="dcancel" style="flex:1">قفل</button></div>`;
    f.onsubmit = e => e.preventDefault();
    $('#dcancel').onclick = () => $('#dlg').close();
  }

  // كارت الرئيسية: الجاي في 7 أيام
  homeSlot('upcoming', () => {
    if (M !== CURM || (UI.homeShow || {}).upcoming === false) return '';
    const to = addDay(todayStr(), 7), P = projection(to, false);
    // المدفوعات المتأخرة ظاهرة فوق في «محتاج انتباهك»، فمش بنكررها هنا (بس داخلة في الرصيد المتوقع)
    const its = P.items.filter(x => !(x.late && x.amt < 0)), lateN = P.items.length - its.length;
    if (!its.length) return '';
    return `<div class="card" id="upc"><div class="row between"><h3>📆 الجاي في 7 أيام</h3><button class="btn sec sm" data-act="calMoney">التقويم</button></div>
      ${its.slice(0, 5).map(itemRow).join('')}${its.length > 5 ? `<div class="mut">و${its.length - 5} كمان…</div>` : ''}${lateN ? `<div class="mut" style="font-size:13px">+ ${lateN} متأخر محسوب في الرصيد (فوق في «محتاج انتباهك»)</div>` : ''}
      <div class="item"><span>رصيدك بعدها</span><b style="color:var(--${P.end < 0 ? 'bad' : 'ok'})">${accMoney(P.end)}</b></div></div>`;
  }, 40);
  // زرار في تاب الثابتة
  const origFixed = window.viewFixed;
  window.viewFixed = function () {
    return origFixed.apply(this, arguments).replace(/(<div class="row between"><h2>📌 المصاريف الثابتة<\/h2>)/, '$1<button class="btn sec" data-act="calMoney">📆 التقويم</button>');
  };

  const st = document.createElement('style');
  st.textContent = '.calg{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}.calh{text-align:center;font-size:11px;opacity:.65;padding:2px 0}' +
    '.calc2{border:1px solid var(--bd);background:var(--card);color:var(--tx);border-radius:10px;min-height:46px;padding:4px 0;font:inherit;display:flex;flex-direction:column;align-items:center;gap:3px;cursor:pointer}' +
    '.calc2 span{font-size:14px}.calc2 em{display:flex;gap:2px;min-height:7px}.calc2 i{width:7px;height:7px;border-radius:50%;display:block}' +
    '.calc2.today{border-color:var(--pri);border-width:2px}.calc2.sel{background:var(--pri);color:var(--onpri)}.calc2.neg{background:#fee2e2;color:#7f1d1d}.calc2.past{opacity:.35;cursor:default}';
  document.head.appendChild(st);
  render();
})();
