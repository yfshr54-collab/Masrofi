/* v2.9: ميزانية شهرية لكل نوع + تنبيه عند 80% و100%، وتسجيل المصاريف الثابتة تلقائيًا في ميعادها.
 * - الميزانية هي نفس «الحد الشهري» بتاع النوع (k.limit) وبتشمل المصاريف الثابتة.
 * - التنبيه بيطلع مرة واحدة لما توصل 80% ومرة لما تعدّي 100% (في الشهر الحالي)، ومن غير مبالغ.
 * - الثابت التلقائي (f.auto) بيتسجل يوم الاستحقاق من الحساب f.pay. f.autoDone فيه الشهور اللي اتعملت،
 *   فلو لغيت التسجيل («تراجع» أو مسح) مش هيرجع يتسجل تاني في نفس الشهر.
 */
(() => {
  const LVKEY = 'masrofi_budget_lv';
  const level = p => p >= 100 ? 2 : p >= 80 ? 1 : 0;
  const color = p => p >= 100 ? 'var(--bad)' : p >= 80 ? 'var(--warn)' : 'var(--ok)';
  const dueOf = (f, m) => mDay(m, f.day);
  window.fixedDueOf = dueOf;

  /* ---------- الميزانيات ---------- */
  const spentBy = m => { const o = {}; S.expenses.forEach(e => { if (mOf(e.date) === m) o[e.cat] = (o[e.cat] || 0) + e.amount; }); return o; };
  window.budgetRows = m => {
    const by = spentBy(m);
    return S.cats.filter(k => k.limit > 0).map(k => { const v = by[k.id] || 0, carry = carryOf(k, m), lim = k.limit + carry; return { k, v, lim, carry, p: v / lim * 100 }; }).sort((a, b) => b.p - a.p);
  };
  const rowHtml = r => `<div style="margin:8px 0"><div class="row between"><span>${r.k.icon} ${esc(r.k.name)}</span><span class="${r.p > 100 ? 'bad' : 'mut'}">${fmt(r.v)} من ${fmt(r.lim)} <small>(${Math.round(r.p)}%)</small></span></div>${prog(r.p, color(r.p))}${r.p < 100 ? `<div class="mut" style="font-size:12px">باقي ${fmt(r.lim - r.v)}${r.carry ? ` • منهم ${fmt(r.carry)} مترحّل من الشهر اللي فات` : ''}</div>` : ''}</div>`;
  window.budgetRowHtml = rowHtml;

  function longToast(msg) {
    toast(msg); const e = $('#toast'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 5000);
  }
  const readLv = () => { try { return JSON.parse(localStorage.getItem(LVKEY) || 'null'); } catch (e) { return null; } };
  // بيقارن مستوى كل نوع (أقل من 80 / 80 / 100) بآخر مرة، ويطلّع تنبيه لو طلع لمستوى أعلى
  window.budgetWatch = function (silent) {
    if (LOCKED || LOADING) return null;
    const m = CURM, rows = budgetRows(m), lv = {}, st = readLv();
    rows.forEach(r => { lv[r.k.id] = level(r.p); });
    const prev = st ? (st.m === m ? st.lv || {} : {}) : null;
    try { localStorage.setItem(LVKEY, JSON.stringify({ m, lv })); } catch (e) {}
    if (!prev || silent) return null;
    const up = rows.filter(r => lv[r.k.id] > (prev[r.k.id] || 0));
    if (!up.length) return null;
    const r = up[0], over = lv[r.k.id] === 2;
    const msg = (over ? `🚨 عدّيت ميزانية ${r.k.icon} ${r.k.name} (${Math.round(r.p)}%)` : `⚠️ صرفت ${Math.round(r.p)}% من ميزانية ${r.k.icon} ${r.k.name}`) + (up.length > 1 ? ` (وكمان ${up.length - 1} نوع تاني)` : '');
    longToast(msg);
    return msg;
  };

  // متوسط صرف كل نوع في آخر 3 شهور فيها مصاريف (شامل الثابت)
  function avg3() {
    const cur = CURM, sums = {}; let n = 0;
    for (let i = 1; i <= 3; i++) {
      const m = addM(cur, -i), by = spentBy(m);
      if (!Object.keys(by).length) continue; n++;
      for (const k in by) sums[k] = (sums[k] || 0) + by[k];
    }
    const o = {}; if (n) for (const k in sums) o[k] = sums[k] / n;
    return o;
  }

  A.budgetsEdit = () => {
    const f = $('#dform'), av = avg3();
    f.innerHTML = `<h2 style="margin-top:0">🚦 ميزانية كل نوع في الشهر</h2>
      <div class="mut">اكتب أقصى مبلغ عايز تصرفه في كل نوع في الشهر (شامل المصاريف الثابتة). فاضي أو 0 = بدون ميزانية. التطبيق هينبهك لما توصل 80% ولما تعدّي 100%.</div>
      ${Object.keys(av).length ? '<button type="button" class="btn sec sm" id="bSug" style="margin:10px 0 2px">💡 اقترح من متوسط آخر 3 شهور</button>' : ''}` +
      S.cats.map(k => `<label>${k.icon} ${esc(k.name)}${av[k.id] ? ` <span class="mut" style="font-size:12px">— متوسطك ${fmtA(av[k.id])}</span>` : ''}</label><input name="b_${esc(k.id)}" type="number" inputmode="decimal" step="any" min="0" value="${k.limit || ''}" placeholder="بدون ميزانية"><label class="sw" style="font-size:13px;margin:2px 0 8px"><input type="checkbox" name="r_${esc(k.id)}" ${k.roll ? 'checked' : ''}> 🔄 الفاضل يترحّل للشهر اللي بعده</label>`).join('') +
      '<div class="row" style="margin-top:14px"><button class="btn" style="flex:1">حفظ</button><button type="button" class="btn sec" id="dcancel">إلغاء</button></div>';
    const sug = $('#bSug');
    if (sug) sug.onclick = () => {
      let n = 0;
      S.cats.forEach(k => { const v = av[k.id]; if (v > 0) { f.elements['b_' + k.id].value = Math.ceil(v / 50) * 50; n++; } });
      toast('اتملى ' + n + ' نوع من متوسطك، راجعهم وبعدين احفظ');
    };
    f.onsubmit = e => {
      e.preventDefault();
      S.cats.forEach(k => { const el = f.elements['b_' + k.id]; if (el) setCatLimit(k, parseFloat(el.value), f.elements['r_' + k.id].checked); });
      $('#dlg').close(); save(); toast('اتحفظت الميزانيات ✅'); render();
    };
    $('#dcancel').onclick = () => $('#dlg').close();
    $('#dlg').showModal();
  };

  // الرئيسية: كارت كامل (لو مختاره من «تخصيص الرئيسية») أو تنبيه للأنواع اللي وصلت 80%
  homeSlot('budget', () => {
    const rows = budgetRows(M);
    if (!rows.length) return '';
    let card = '';
    if ((UI.homeShow || {}).budgets) card = `<div class="card"><div class="row between"><h3>🚦 ميزانيات ${mName(M)}</h3><button class="btn sec sm" data-act="budgetsEdit" aria-label="تعديل الميزانيات">✎</button></div>${rows.map(rowHtml).join('')}</div>`;
    return card;
  }, 30);
  // تنبيه الأنواع اللي وصلت 80% (جوه «محتاج انتباهك»)، لو الكارت الكامل مش ظاهر
  attnAdd('budget', () => {
    const rows = budgetRows(M);
    if (!rows.length || (UI.homeShow || {}).budgets || M !== CURM) return null;
    const hot = rows.filter(r => r.p >= 80), over = hot.some(r => r.p >= 100);
    return hot.length ? { lvl: over ? 2 : 1, html: `<b>${over ? '🚨 عدّيت ميزانية' : '🚦 ميزانية قربت تخلص'}</b>${hot.map(rowHtml).join('')}` } : null;
  }, 40);

  /* ---------- الثابت التلقائي ---------- */
  window.autoFixedRun = function () {
    if (LOCKED || LOADING || !Array.isArray(S.fixed)) return [];
    const today = todayStr(), cur = CURM, posted = []; let changed = false;
    S.fixed.forEach(f => {
      if (!f.auto) return;
      let m = f.autoFrom || cur; if (f.start && m < f.start) m = f.start;
      if (mdiff(m, cur) > 12) m = addM(cur, -12);
      if (!Array.isArray(f.autoDone)) f.autoDone = [];
      for (; m <= cur; m = addM(m, 1)) {
        if (f.end && m > f.end) break;
        const due = dueOf(f, m);
        if (due > today) break;
        if (f.autoDone.includes(m)) continue;
        f.autoDone.push(m); changed = true;
        if (S.expenses.some(e => e.fid === f.id && mOf(e.date) === m)) continue; // اتدفع يدوي
        const pay = accNames().includes(f.pay) ? f.pay : accDefault();
        const e = { id: uid(), amount: f.amount, cat: f.cat, date: due, note: f.name, fid: f.id, pay, auto: 1 };
        S.expenses.push(e); posted.push({ e, f });
      }
      if (f.autoDone.length > 24) f.autoDone = f.autoDone.slice(-24);
    });
    if (!changed) return posted;
    save();
    if (posted.length) {
      const one = posted[0];
      const msg = posted.length === 1 ? `🔁 اتسجل تلقائيًا: ${one.f.name} من ${one.e.pay}` : `🔁 اتسجل تلقائيًا ${posted.length} مصاريف ثابتة`;
      showUndo(msg, posted.map(x => x.e.id), 0);
    }
    return posted;
  };
  // رسالة «تراجع» بتستنى لحد ما رسالة «اتحدّث التطبيق» (بتطلع بعد ثانيتين من الفتح) تخلص، عشان ما تتغطاش
  function showUndo(msg, ids, n) {
    const el = document.getElementById('toastu'), busy = el && el.classList.contains('show');
    if ((busy || performance.now() < 2600) && n < 40) { setTimeout(() => showUndo(msg, ids, n + 1), 500); return; }
    toastUndo(msg, ids);
  }
  // أول ميعاد هيتسجل فيه تلقائيًا لما المستخدم يفعّله: الشهر ده لو الميعاد لسه ما جاش، وإلا الشهر الجاي
  window.autoFromFor = f => { const today = todayStr(), cur = CURM; return dueOf(f, cur) >= today ? cur : addM(cur, 1); };

  let lvInit = false;
  onHook('beforeRender', () => {
    if (!lvInit) { lvInit = true; if (!readLv()) budgetWatch(true); }
    autoFixedRun();
  }, 20);
  onHook('afterSave', () => { if (lvInit) budgetWatch(); });
  // اليوم ممكن يتغير والتطبيق مفتوح في الخلفية
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !LOCKED && !LOADING) { if (autoFixedRun().length) render(); } });

  render();
})();
