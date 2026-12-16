/* الحسابات والأرصدة: كاش و Instapay و Vodafone Cash وأي حساب تاني
 * الرصيد = رصيد البداية + الدخل − المصاريف − سداد الديون − التحويش ± التحويلات
 * الأرصدة دايماً محسوبة من السجل نفسه، فمفيش رقم متخزن ممكن يختلف عنه. */
const ACC_CASH = 'كاش', ACC_BANK = 'Instapay', ACC_WALLET = 'Vodafone Cash';
const ACC_MAIN = [ACC_CASH, ACC_BANK, ACC_WALLET];
(() => {
  const ALIAS = {
    'حساب بنكي': ACC_BANK, 'instapay': ACC_BANK, 'انستاباي': ACC_BANK, 'انستا باي': ACC_BANK,
    'محفظة إلكترونية': ACC_WALLET, 'vodafone cash': ACC_WALLET, 'فودافون كاش': ACC_WALLET, 'cash': ACC_CASH
  };
  const canon = n => { const k = String(n || '').trim(); return ALIAS[k] || ALIAS[k.toLowerCase()] || k; };
  const r2 = n => Math.round(n * 100) / 100;

  // كل حركات الفلوس في أي حالة (الحالية أو ملف مستورد)
  function moves(s) {
    const out = [];
    const add = (acc, amt, date, label, ref) => { if (acc) out.push({ acc, amt: +amt || 0, date: date || '', label, ref }); };
    (s.expenses || []).forEach(e => add(e.pay, -e.amount, e.date, e.note || (typeof catOf === 'function' && catOf(e.cat).name) || 'مصروف'));
    (s.income || []).forEach(x => add(x.wallet, +x.amount, x.date || (x.month ? x.month + '-01' : ''), '💰 ' + (x.label || 'دخل'), { inc: x.id }));
    (s.debts || []).forEach(d => (d.pays || []).forEach(p => add(p.pay, -p.amount, p.date, '💳 سداد ' + (d.title || 'دين'))));
    (s.goals || []).forEach(g => (g.contribs || []).forEach(p => add(p.pay, -p.amount, p.date, '🎯 تحويش ' + (g.name || ''))));
    (s.adjust || []).forEach(a => add(a.acc, a.amount, a.date, '⚖️ تسوية ' + (a.note || 'مطابقة الرصيد'), { adj: a.id }));
    (s.gam || []).forEach(g => {
      (g.inst || []).forEach(p => add(p.pay, -p.amount, p.date, '🤝 قسط جمعية ' + (g.name || '')));
      if (g.got) add(g.got.wallet, +g.got.amount, g.got.date, '🤝 قبض جمعية ' + (g.name || ''));
    });
    (s.transfers || []).forEach(t => {
      add(t.from, -t.amount, t.date, '🔁 تحويل إلى ' + t.to, { tr: t.id });
      add(t.to, +t.amount, t.date, '🔁 تحويل من ' + t.from, { tr: t.id });
    });
    return out;
  }
  // لو الحساب ليه «تاريخ رصيد افتتاحي»، الحركات اللي قبله مش بتدخل في رصيده
  const sinceOf = (s, n) => (((s && s.accMeta) || {})[n] || {}).since || '';
  // أثناء الرسم الواحد الحركات مبتتغيرش، فبنحسبها مرة واحدة بدل مرة لكل حساب (core.js بيفتح ويقفل الذاكرة دي)
  let memo = null;
  window.accMemo = on => { memo = on === 'reset' ? (memo && { f: {} }) : on ? { f: {} } : null; };
  const mv = s => s === S && memo ? (memo.m || (memo.m = moves(S))) : moves(s);
  const flows = (s, n) => {
    if (s === S && memo && n in memo.f) return memo.f[n];
    const since = sinceOf(s, n), v = mv(s).reduce((a, m) => m.acc === n && (!since || m.date >= since) ? a + m.amt : a, 0);
    if (s === S && memo) memo.f[n] = v;
    return v;
  };
  window.accMoves = s => moves(s || S);

  /* ترقية البيانات القديمة (مرة واحدة): ولا سجل بيتمسح، وأرصدة المحافظ المتحددة زي ما هي.
     الحساب اللي مكانش متتبّع بيبدأ من صفر لحد ما المستخدم يكتب رصيده. */
  window.accUpgrade = function (s) {
    if (!s || s.accV) return s;
    const w = s.wallets && typeof s.wallets === 'object' ? s.wallets : {};
    if (!Array.isArray(s.transfers)) s.transfers = [];
    new Set(moves(s).map(m => m.acc)).forEach(n => { if (!w[n]) w[n] = { open: -flows(s, n), auto: 1 }; });
    // توحيد الأسماء القديمة (حساب بنكي ← Instapay، محفظة إلكترونية ← Vodafone Cash)
    const nw = {};
    Object.keys(w).forEach(k => {
      const c = canon(k), v = w[k];
      if (!nw[c]) { nw[c] = { open: +v.open || 0 }; if (v.auto) nw[c].auto = 1; }
      else { nw[c].open += +v.open || 0; if (!v.auto) delete nw[c].auto; }
    });
    s.wallets = nw;
    (s.expenses || []).forEach(e => { if (e.pay) e.pay = canon(e.pay); });
    (s.income || []).forEach(x => { if (x.wallet) x.wallet = canon(x.wallet); });
    s.transfers.forEach(t => { t.from = canon(t.from); t.to = canon(t.to); });
    if (Array.isArray(s.pays) && s.pays.length) s.pays = [...new Set(ACC_MAIN.concat(s.pays.map(canon)))];
    else if (nw['بطاقة (فيزا)']) s.pays = ACC_MAIN.concat('بطاقة (فيزا)');
    s.accV = 1;
    return s;
  };
  function upgradeNow() {
    if (LOCKED || LOADING || !S || S.accV) return;
    accUpgrade(S);
    if (UI.lastPay) UI.lastPay = canon(UI.lastPay);
    delete UI.lastIncW; saveUI();
  }

  // accAll: كل الحسابات (للإجمالي). accNames: اللي مش مؤرشفة (للاختيار والعرض)
  window.accAll = () => {
    const s = new Set(payList());
    Object.keys(S.wallets || {}).forEach(k => s.add(k));
    mv(S).forEach(m => s.add(m.acc));
    return [...s];
  };
  window.accNames = () => accAll().filter(n => !((S.accMeta || {})[n] || {}).arch);
  // اسم الحساب زي ما بيتعرض (accmeta.js بيزود أيقونة النوع وسطر الكارت). extras: سطور إضافية اختيارية
  window.accLabel = n => esc(n);
  window.accExtra = { summary: () => '', archived: () => '' };
  window.walletBalance = n => r2((+((S.wallets || {})[n] || {}).open || 0) + flows(S, n));
  window.accTotal = () => r2(accAll().reduce((a, n) => a + walletBalance(n), 0));
  window.accDefault = () => accNames().includes(UI.lastPay) ? UI.lastPay : ACC_CASH;
  window.accNeedsSetup = () => !S.accSet && ACC_MAIN.some(n => !(S.wallets || {})[n] || S.wallets[n].auto);
  window.accMoney = n => (n < 0 ? '−' : '') + money(Math.abs(n));
  window.accField = (label, none) => ({ k: 'pay', l: label || 'من أنهي حساب؟', t: 'select', opts: accNames().map(n => [n, n + ' (' + fmt2(walletBalance(n)) + ')']).concat(none ? [['', none]] : []), v: accDefault() });
  window.accUsed = n => { if (n) { UI.lastPay = n; saveUI(); } };

  const num = v => { const n = calcVal(String(v).replace('−', '-')); return isFinite(n) ? n : NaN; };
  const setBal = (n, v) => { if (!S.wallets) S.wallets = {}; S.wallets[n] = { open: r2(v - flows(S, n)) }; };
  const decimal = () => document.querySelectorAll('#dform input[type="text"]').forEach(i => { if (i.name !== 'name') { i.setAttribute('inputmode', 'decimal'); i.setAttribute('dir', 'ltr'); } });
  const done = msg => { save(); render(); if (msg) toast(msg); };

  window.walletCard = function () {
    const names = accNames();
    const rows = names.map(n => {
      const b = walletBalance(n);
      return `<div class="item" data-act="accLog" data-id="${esc(n)}" role="button" tabindex="0" style="cursor:pointer"><span>${accLabel(n)}</span><b style="color:${b < 0 ? 'var(--bad)' : 'inherit'}">${accMoney(b)} ‹</b></div>`;
    }).join('');
    const last = (S.transfers || []).slice(-5).reverse().map(t => `<div class="item"><span class="mut">${esc(t.date)} • من ${esc(t.from)} إلى ${esc(t.to)}</span><span class="row"><b>${fmt2(t.amount)}</b><button class="btn bad sm" data-act="wTrDel" data-id="${t.id}" aria-label="حذف التحويل">✕</button></span></div>`).join('');
    return `<div class="card"><h3>👛 المحافظ والأرصدة</h3>
      <div class="item"><b>إجمالي فلوسي</b><b>${accMoney(accTotal())}</b></div>${accExtra.summary()}
      ${rows}
      <div class="mut" style="margin:6px 0">دوس على أي حساب تشوف حركاته أو تظبط رصيده.</div>${accExtra.archived()}
      <div class="row wrapx" style="margin-top:10px"><button class="btn sm" data-act="wTransfer">🔁 تحويل بين الحسابات</button><button class="btn sec sm" data-act="wAdd">+ حساب جديد</button><button class="btn sec sm" data-act="accSetup">✎ ظبط الأرصدة</button></div>
      ${last ? `<div class="mut" style="margin:12px 0 4px">آخر التحويلات</div>${last}` : ''}</div>`;
  };

  Object.assign(A, {
    accSetup() {
      const names = accNames();
      openForm('معاك كام دلوقتي في كل حساب؟', names.map((n, i) => ({ k: 'b' + i, l: n, t: 'text', req: false, v: (S.wallets || {})[n] && !S.wallets[n].auto ? walletBalance(n) : '', ph: String(walletBalance(n)) })), o => {
        const vals = names.map((n, i) => String(o['b' + i] || '').trim());
        if (vals.some(v => v && !isFinite(num(v)))) { toast('اكتب أرقام صحيحة'); return; }
        names.forEach((n, i) => { if (vals[i]) setBal(n, num(vals[i])); else if (ACC_MAIN.includes(n) && !(S.wallets || {})[n]) setBal(n, walletBalance(n)); });
        S.accSet = true; done('✅ اتحددت الأرصدة');
      });
      decimal();
    },
    accBal(d) {
      const n = d.id;
      openForm('رصيد «' + n + '» دلوقتي', [{ k: 'bal', l: 'الرصيد الفعلي (اكتب − لو بالسالب)', t: 'text', v: walletBalance(n) }], o => {
        const v = num(o.bal);
        if (!isFinite(v)) { toast('اكتب رقم صحيح'); return; }
        setBal(n, v); done('✅ اتحدد رصيد ' + n);
      });
      decimal();
    },
    accLog(d) {
      const n = d.id, names = accNames();
      const since = sinceOf(S, n), list = moves(S).filter(m => m.acc === n && (!since || m.date >= since)).sort((a, b) => b.date.localeCompare(a.date));
      const rows = list.slice(0, 60).map(m => `<div class="item"><span><span class="mut">${esc(m.date)}</span> ${esc(m.label)}${m.ref && m.ref.inc ? `<select data-incacc="${esc(m.ref.inc)}" data-from="${esc(n)}" aria-label="الحساب اللي دخل عليه" style="display:block;width:auto;padding:4px 8px;margin-top:4px;font-size:13px">${names.map(x => `<option ${x === n ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : ''}</span><span class="row"><b style="color:var(--${m.amt < 0 ? 'bad' : 'ok'});white-space:nowrap">${m.amt < 0 ? '−' : '+'}${fmt2(Math.abs(m.amt))}</b>${m.ref && m.ref.adj ? `<button type="button" class="btn bad sm" data-act="adjDel" data-id="${esc(m.ref.adj)}" data-acc="${esc(n)}" aria-label="إلغاء التسوية">✕</button>` : ''}</span></div>`).join('');
      const removable = !ACC_MAIN.includes(n) && !list.length && !walletBalance(n);
      const f = $('#dform');
      f.innerHTML = `<h2 style="margin-top:0">${esc(n)}</h2><div class="item"><b>الرصيد دلوقتي</b><b>${accMoney(walletBalance(n))}</b></div>
        <div style="max-height:45vh;overflow:auto">${rows || '<div class="mut" style="padding:10px 0">لسه مفيش حركات على الحساب ده.</div>'}</div>
        <div class="row wrapx" style="margin-top:12px"><button type="button" class="btn sm" data-act="accRec" data-id="${esc(n)}">⚖️ مطابقة الرصيد</button><button type="button" class="btn sec sm" data-act="accBal" data-id="${esc(n)}">✎ ظبط الرصيد</button>${removable ? `<button type="button" class="btn bad sm" data-act="accDel" data-id="${esc(n)}">حذف الحساب</button>` : ''}<button type="button" class="btn sec sm" id="dcancel">قفل</button></div>`;
      f.onsubmit = e => e.preventDefault();
      $('#dcancel').onclick = () => $('#dlg').close();
      if (!$('#dlg').open) $('#dlg').showModal();
    },
    accRec(d) {
      const n = d.id, calcB = walletBalance(n), f = $('#dform');
      const R = x => (x < 0 ? '−' : '') + Math.abs(x).toLocaleString('en-US', { maximumFractionDigits: 2 });
      f.innerHTML = `<h2 style="margin-top:0">⚖️ مطابقة رصيد «${esc(n)}»</h2><div class="item"><span>التطبيق حاسب</span><b>${R(calcB)} ${CUR}</b></div>
        <label for="rcAct">الرصيد الفعلي اللي معاك دلوقتي</label><input id="rcAct" type="text" inputmode="decimal" dir="ltr" placeholder="${calcB}" autocomplete="off">
        <div id="rcDiff" class="mut" style="margin:10px 0;min-height:22px"></div>
        <div class="row wrapx"><button type="button" class="btn" id="rcAdj" hidden>سجّل تسوية</button><button type="button" class="btn sec" id="rcAlt" hidden></button><button type="button" class="btn sec" id="dcancel">إلغاء</button></div>
        <div class="mut" style="margin-top:8px;font-size:12.5px">التسوية بتصحّح الرصيد وبتظهر في حركات الحساب، ومش بتتحسب مصروف ولا دخل.</div>`;
      f.onsubmit = e => e.preventDefault();
      let diff = 0; const inp = $('#rcAct');
      inp.oninput = () => {
        const v = num(inp.value); diff = isFinite(v) ? r2(v - calcB) : 0;
        $('#rcDiff').innerHTML = !inp.value.trim() || !isFinite(v) ? '' : diff === 0 ? '✅ مطابق، مفيش فرق' : `الفرق: <b style="color:var(--${diff < 0 ? 'bad' : 'ok'})">${diff < 0 ? '−' : '+'}${R(Math.abs(diff))}</b> ${diff < 0 ? '(الفعلي أقل)' : '(الفعلي أكتر)'}`;
        $('#rcAdj').hidden = !diff; $('#rcAlt').hidden = !diff; $('#rcAlt').textContent = diff < 0 ? 'سجّله كمصروف غير مسجّل' : 'سجّله كدخل';
      };
      $('#rcAdj').onclick = () => { if (!Array.isArray(S.adjust)) S.adjust = []; S.adjust.push({ id: uid(), date: todayStr(), acc: n, amount: diff }); $('#dlg').close(); done('⚖️ اتسجلت تسوية ' + (diff < 0 ? '−' : '+') + fmt2(Math.abs(diff)) + ' على ' + n); };
      $('#rcAlt').onclick = () => {
        const date = todayStr();
        if (diff < 0) { const oc = S.cats.find(k => /اخر/.test(normAr(k.name))) || S.cats[S.cats.length - 1]; S.expenses.push({ id: uid(), amount: -diff, cat: oc.id, date, note: 'فرق مطابقة الرصيد', pay: n }); }
        else S.income.push({ id: uid(), month: date.slice(0, 7), date, label: 'فرق مطابقة الرصيد', amount: diff, wallet: n });
        $('#dlg').close(); done('✅ اتسجل الفرق على ' + n);
      };
      $('#dcancel').onclick = () => $('#dlg').close();
      if (!$('#dlg').open) $('#dlg').showModal();
      setTimeout(() => inp.focus(), 50);
    },
    adjDel(d) { S.adjust = (S.adjust || []).filter(a => a.id !== d.id); save(); render(); A.accLog({ id: d.acc }); toast('اتلغت التسوية'); },
    accDel(d) {
      const n = d.id; $('#dlg').close();
      delete (S.wallets || {})[n];
      S.pays = payList().filter(x => x !== n);
      if (UI.lastPay === n) { delete UI.lastPay; saveUI(); }
      done('اتمسح حساب ' + n);
    },
    wAdd() {
      openForm('حساب أو محفظة جديدة', [{ k: 'name', l: 'الاسم (مثال: بنك مصر، اتصالات كاش)' }, { k: 'bal', l: 'الرصيد الحالي', t: 'text', ph: '0', req: false }], o => {
        const n = canon(o.name); if (!n) return;
        if (accNames().includes(n)) { toast('الحساب ده موجود بالفعل'); return; }
        const v = num(String(o.bal || '0'));
        S.pays = payList().concat(n); setBal(n, isFinite(v) ? v : 0); done('✅ اتضاف ' + n);
      });
      decimal();
    },
    wTransfer() {
      const opts = accNames().map(n => [n, n + ' (' + fmt2(walletBalance(n)) + ')']);
      openForm('تحويل بين حساباتي', [
        { k: 'from', l: 'من', t: 'select', opts, v: ACC_BANK },
        { k: 'to', l: 'إلى', t: 'select', opts, v: ACC_CASH },
        { k: 'amount', l: 'المبلغ', t: 'number' },
        { k: 'date', l: 'التاريخ', t: 'date', v: todayStr() }
      ], o => {
        if (o.from === o.to) { toast('اختار حسابين مختلفين'); return; }
        if (!(o.amount > 0)) { toast('اكتب مبلغ صحيح'); return; }
        if (!Array.isArray(S.transfers)) S.transfers = [];
        S.transfers.push({ id: uid(), date: o.date || todayStr(), from: o.from, to: o.to, amount: o.amount });
        done((walletBalance(o.from) < 0 ? '⚠️ رصيد ' + o.from + ' بقى بالسالب • ' : '🔁 ') + 'اتحوّل ' + fmt2(o.amount) + ' من ' + o.from + ' إلى ' + o.to);
      });
    },
    wTrDel(d) { askC('حذف التحويل ده؟ الفلوس هترجع للحساب اللي اتحولت منه.', () => { S.transfers = (S.transfers || []).filter(t => t.id !== d.id); done(); }, 'حذف'); },
    // الدخل بيروح Instapay تلقائياً، وتقدر تغيّره
    addIncome() {
      openForm('إضافة دخل', [
        { k: 'label', l: 'النوع', v: S.income.some(x => x.month === M) ? 'دخل إضافي' : 'المرتب' },
        { k: 'amount', l: 'المبلغ', t: 'number' },
        { k: 'wallet', l: 'يتضاف على أنهي حساب؟', t: 'select', opts: accNames().map(n => [n, n]), v: ACC_BANK }
      ], o => {
        S.income.push({ id: uid(), month: M, date: M === CURM ? todayStr() : M + '-01', label: o.label || 'دخل', amount: o.amount, wallet: o.wallet || ACC_BANK });
        done('💰 اتضاف ' + fmt2(o.amount) + ' على ' + (o.wallet || ACC_BANK));
      });
    },
    // اختيار حساب الدفع في شاشة الإضافة
    adAcc(d) {
      if (!AD) return;
      AD.acc = d.id; accUsed(d.id);
      if (AD.review) { adPaint(); return; }
      document.querySelectorAll('#addscr [data-act="adAcc"]').forEach(b => { const on = b.dataset.id === d.id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    }
  });

  document.addEventListener('change', e => {
    const id = e.target.dataset && e.target.dataset.incacc; if (!id) return;
    const x = S.income.find(y => y.id === id); if (!x) return;
    x.wallet = e.target.value; done('✅ الدخل اتنقل على ' + x.wallet);
    A.accLog({ id: e.target.dataset.from });
  });

  const st = document.createElement('style');
  st.textContent = '.accpick{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.accpick button{border:1px solid var(--bd);background:var(--card);color:var(--tx);border-radius:12px;padding:6px 12px;font:inherit;font-size:14px;line-height:1.3}.accpick button small{display:block;opacity:.65;font-size:11px}.accpick button.on{border-color:var(--pri);background:var(--pri);color:var(--onpri)}';
  document.head.appendChild(st);

  onHook('beforeRender', upgradeNow, 0);
})();
