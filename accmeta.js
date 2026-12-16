/* v2.10: ترقية الحسابات — نوع لكل حساب، كارت ائتمان (حد ومتاح ويوم الكشف وآخر ميعاد سداد)،
 * رصيد افتتاحي في تاريخ معيّن، وأرشفة الحساب اللي اتقفل.
 * البيانات في S.accMeta[اسم الحساب] = {type, limit, stmt, due, since, arch}، منفصلة عن S.wallets
 * (اللي فيها رصيد البداية بس) عشان أي ظبط للرصيد ما يمسحهاش.
 */
(() => {
  const TYPES = [
    ['cash', '💵', 'كاش'], ['bank', '🏦', 'حساب بنكي'], ['debit', '🏧', 'كارت خصم مباشر (Debit)'], ['credit', '💳', 'كارت ائتمان (Credit)'],
    ['prepaid', '🎫', 'كارت مسبق الدفع'], ['ewallet', '📱', 'محفظة إلكترونية'], ['other', '📦', 'أخرى']
  ];
  const T = Object.fromEntries(TYPES.map(t => [t[0], t]));
  const r2 = n => Math.round(n * 100) / 100;
  const meta = n => (S.accMeta || {})[n] || {};
  const setMeta = (n, o) => { if (!S.accMeta || typeof S.accMeta !== 'object') S.accMeta = {}; const m = Object.assign({}, S.accMeta[n] || {}, o); Object.keys(m).forEach(k => { if (m[k] === '' || m[k] == null || m[k] === false || m[k] === 0) delete m[k]; }); S.accMeta[n] = m; };
  const guess = n => {
    const s = String(n || '').toLowerCase();
    if (s === 'كاش' || s === 'cash') return 'cash';
    if (/vodafone|فودافون|اتصالات|etisalat|اورنج|أورنج|orange|we ?pay|محفظ|wallet|فوري/.test(s)) return 'ewallet';
    if (/ائتمان|credit|كريديت/.test(s)) return 'credit';
    if (/instapay|انستا|إنستا|بنك|bank|nbe|cib|qnb|hsbc|الاهلي|الأهلي|مصر|حساب/.test(s)) return 'bank';
    if (/فيزا|visa|كارت|بطاق|ميزه|ميزة|meeza|master/.test(s)) return 'debit';
    if (/كاش|cash|نقد/.test(s)) return 'cash';
    return 'other';
  };
  window.accType = n => T[meta(n).type] ? meta(n).type : guess(n);
  window.accIcon = n => T[accType(n)][1];
  const isCredit = n => accType(n) === 'credit';
  window.accIsCredit = isCredit;
  const dimOf = m => new Date(+m.slice(0, 4), +m.slice(5), 0).getDate();
  const dayIn = (m, d) => m + '-' + pad(Math.min(+d, dimOf(m)));

  // كارت الائتمان: المستخدم من الحد، المتاح، وآخر ميعاد السداد الجاي
  window.ccInfo = n => {
    const m = meta(n), bal = walletBalance(n), owed = Math.max(0, -bal), lim = +m.limit || 0;
    const today = todayStr(), cur = today.slice(0, 7);
    let due = null;
    if (m.due) { due = dayIn(cur, m.due); if (due < today) due = dayIn(addM(cur, 1), m.due); }
    return { owed, lim, avail: lim ? r2(lim - owed) : null, due, stmt: +m.stmt || 0, dueDay: +m.due || 0 };
  };
  // سطر صغير تحت اسم الحساب
  window.accSub = n => {
    if (!isCredit(n)) return '';
    const c = ccInfo(n), bits = [];
    if (c.lim) bits.push('متاح ' + fmt(c.avail) + ' من ' + fmt(c.lim));
    if (c.owed && c.due) bits.push('السداد ' + shortD(c.due));
    return bits.length ? `<br><small class="mut" style="font-size:12px">${bits.join(' • ')}</small>` : '';
  };
  const ORDER = TYPES.map(t => t[0]);
  // ملخص حسب النوع لو فيه أكتر من نوع
  window.accTypeSummary = () => {
    const by = {}; accNames().forEach(n => { const t = accType(n); by[t] = (by[t] || 0) + walletBalance(n); });
    const ks = ORDER.filter(t => t in by); if (ks.length < 2) return '';
    return `<div class="mut" style="font-size:13px;margin-top:4px">${ks.map(t => `${T[t][1]} ${by[t] < 0 ? '−' : ''}${fmt(Math.abs(by[t]))}`).join(' &nbsp;•&nbsp; ')}</div>`;
  };
  window.archTotal = () => r2(accAll().filter(n => meta(n).arch).reduce((a, n) => a + walletBalance(n), 0));

  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,،\s]/g, '').replace('−', '-')); return isFinite(n) ? n : NaN; };
  const typeSel = v => `<select name="type" id="atype">${TYPES.map(t => `<option value="${t[0]}" ${t[0] === v ? 'selected' : ''}>${t[1]} ${t[2]}</option>`).join('')}</select>`;
  const dayOpts = v => '<option value="">—</option>' + Array.from({ length: 28 }, (_, i) => `<option ${+v === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('');
  const ccBlock = m => `<div id="accc" style="border:1px dashed var(--bd);border-radius:12px;padding:4px 10px 10px;margin-top:10px">
      <label>الحد الائتماني للكارت</label><input name="limit" type="number" inputmode="decimal" min="0" step="any" value="${m.limit || ''}" placeholder="مثلاً 20000">
      <div class="row" style="gap:8px"><div style="flex:1"><label>يوم قفل الكشف</label><select name="stmt">${dayOpts(m.stmt)}</select></div><div style="flex:1"><label>آخر يوم للسداد</label><select name="due">${dayOpts(m.due)}</select></div></div>
      <div class="mut" style="font-size:12.5px;margin-top:6px">رصيد الكارت بيبان بالسالب = المبلغ اللي عليك. السداد بيبقى «تحويل» من حسابك للكارت، فما بيتحسبش مصروف مرتين.</div></div>`;
  const toggleCC = () => { const b = $('#accc'), t = $('#atype'); if (b && t) b.hidden = t.value !== 'credit'; const l = $('#abalL'); if (l && t) l.textContent = t.value === 'credit' ? 'المبلغ اللي عليك للكارت دلوقتي' : (l.dataset.def || l.textContent); };

  // حساب جديد: النوع + الاسم + الرصيد + (اختياري) تاريخ الرصيد
  A.wAdd = () => {
    const f = $('#dform');
    f.innerHTML = `<h2 style="margin-top:0">حساب أو محفظة جديدة</h2>
      <label>نوع الحساب</label>${typeSel('bank')}
      <label>الاسم</label><input name="name" required placeholder="مثال: البنك الأهلي، فيزا مشتريات، اتصالات كاش" autocomplete="off">
      <label id="abalL" data-def="الرصيد">الرصيد</label><input name="bal" type="text" inputmode="decimal" dir="ltr" placeholder="0" autocomplete="off">
      <label>تاريخ الرصيد ده (اختياري)</label><input name="since" type="date">
      <div class="mut" style="font-size:12.5px">لو حددت تاريخ، المصاريف والحركات اللي قبله على الحساب ده مش هتتحسب في رصيده. لو سبته فاضي، الرصيد ده هو رصيدك النهاردة.</div>
      ${ccBlock({})}
      <div class="row" style="margin-top:14px"><button class="btn" style="flex:1">حفظ الحساب</button><button type="button" class="btn sec" id="dcancel">إلغاء</button></div>`;
    $('#atype').onchange = toggleCC; toggleCC();
    f.elements.name.oninput = () => { const g = guess(f.elements.name.value); if (g !== 'other' && !f.dataset.touched) { $('#atype').value = g; toggleCC(); } };
    $('#atype').addEventListener('change', () => { f.dataset.touched = '1'; });
    f.onsubmit = e => {
      e.preventDefault();
      const n = f.elements.name.value.trim(); if (!n) return;
      if (accAll().includes(n)) { toast('الحساب ده موجود بالفعل'); return; }
      let v = String(f.elements.bal.value || '').trim() ? num(f.elements.bal.value) : 0;
      if (!isFinite(v)) { toast('اكتب رقم صحيح للرصيد'); return; }
      const type = $('#atype').value, since = f.elements.since.value;
      if (type === 'credit') v = -Math.abs(v);
      S.pays = payList().concat(n);
      setMeta(n, { type, since, limit: type === 'credit' ? Math.max(0, num(f.elements.limit.value) || 0) : 0, stmt: type === 'credit' ? +f.elements.stmt.value || 0 : 0, due: type === 'credit' ? +f.elements.due.value || 0 : 0 });
      if (!S.wallets) S.wallets = {};
      if (since) S.wallets[n] = { open: r2(v) };
      else { S.wallets[n] = { open: 0 }; S.wallets[n].open = r2(v - walletBalance(n)); }
      $('#dlg').close(); save(); render(); toast('✅ اتضاف ' + n);
    };
    $('#dcancel').onclick = () => $('#dlg').close();
    $('#dlg').showModal();
  };

  // إعدادات حساب موجود
  A.accEdit = d => {
    const n = d.id, m = meta(n), f = $('#dform');
    f.innerHTML = `<h2 style="margin-top:0">⚙️ إعدادات «${esc(n)}»</h2>
      <label>نوع الحساب</label>${typeSel(accType(n))}
      ${ccBlock(m)}
      <div style="border:1px dashed var(--bd);border-radius:12px;padding:4px 10px 10px;margin-top:10px">
        <label>رصيد افتتاحي في تاريخ معيّن (اختياري)</label>
        <div class="row" style="gap:8px"><input name="obal" type="text" inputmode="decimal" dir="ltr" placeholder="المبلغ" style="flex:1" value="${m.since ? (S.wallets[n] || {}).open || 0 : ''}"><input name="since" type="date" style="flex:1" value="${esc(m.since || '')}"></div>
        <div class="mut" style="font-size:12.5px;margin-top:6px">مثال: «كان معايا 1000 يوم 1 ديسمبر». الحركات اللي قبل التاريخ ده على الحساب ده بتفضل في السجل بس مش بتدخل في رصيده. امسح التاريخ عشان ترجع للطريقة العادية.</div>
      </div>
      <label class="row" style="gap:10px;margin-top:12px;cursor:pointer"><input type="checkbox" name="arch" ${m.arch ? 'checked' : ''} style="width:auto"><span><b>🗄️ أرشفة الحساب</b><br><small class="mut">بيختفي من القوايم والاختيارات، وحركاته القديمة بتفضل زي ما هي، ورصيده بيفضل محسوب في الإجمالي.</small></span></label>
      <div class="row" style="margin-top:14px"><button class="btn" style="flex:1">حفظ</button><button type="button" class="btn sec" id="dcancel">إلغاء</button></div>`;
    $('#atype').onchange = toggleCC; toggleCC();
    f.onsubmit = e => {
      e.preventDefault();
      const type = $('#atype').value, since = f.elements.since.value, ob = String(f.elements.obal.value || '').trim();
      if (since && ob && !isFinite(num(ob))) { toast('اكتب رقم صحيح للرصيد الافتتاحي'); return; }
      const arch = f.elements.arch.checked;
      if (arch && !m.arch && accNames().length < 2) { toast('لازم يفضل حساب واحد على الأقل'); return; }
      const was = walletBalance(n);
      setMeta(n, { type, arch, limit: type === 'credit' ? Math.max(0, num(f.elements.limit.value) || 0) : 0, stmt: type === 'credit' ? +f.elements.stmt.value || 0 : 0, due: type === 'credit' ? +f.elements.due.value || 0 : 0 });
      if (since && ob) { setMeta(n, { since }); if (!S.wallets) S.wallets = {}; S.wallets[n] = { open: r2(num(ob)) }; }
      else if (!since && m.since) { setMeta(n, { since: '' }); if (!S.wallets) S.wallets = {}; S.wallets[n] = { open: 0 }; S.wallets[n].open = r2(was - walletBalance(n)); }
      if (arch && UI.lastPay === n) { delete UI.lastPay; saveUI(); }
      $('#dlg').close(); save(); render(); toast(arch && !m.arch ? '🗄️ اتأرشف ' + n : '✅ اتحفظت إعدادات ' + n);
    };
    $('#dcancel').onclick = () => $('#dlg').close();
    if (!$('#dlg').open) $('#dlg').showModal();
  };

  // سداد الكارت = تحويل من حساب تاني للكارت
  A.ccPay = d => {
    const n = d.id, c = ccInfo(n), from = accNames().filter(x => x !== n && !isCredit(x));
    if (!from.length) { toast('ضيف حساب تدفع منه الأول'); return; }
    openForm('💳 سداد ' + n, [
      { k: 'from', l: 'تدفع من', t: 'select', opts: from.map(x => [x, x + ' (' + fmt2(walletBalance(x)) + ')']), v: from.includes(UI.lastPay) ? UI.lastPay : from[0] },
      { k: 'amount', l: 'المبلغ (عليك ' + fmt(c.owed) + ')', t: 'number', v: c.owed ? r2(c.owed) : '' },
      { k: 'date', l: 'التاريخ', t: 'date', v: todayStr() }
    ], o => {
      if (!(o.amount > 0)) { toast('اكتب مبلغ صحيح'); return; }
      if (!Array.isArray(S.transfers)) S.transfers = [];
      S.transfers.push({ id: uid(), date: o.date || todayStr(), from: o.from, to: n, amount: o.amount });
      save(); render(); toast('💳 اتسدد ' + fmt2(o.amount) + ' لـ ' + n + ' من ' + o.from);
    });
  };

  // حركات الحساب: أزرار الإعدادات والسداد، ومعلومات الكارت
  const origLog = A.accLog;
  A.accLog = function (d) {
    const r = origLog.apply(this, arguments), n = d.id, f = $('#dform'), row = f.querySelector('.row.wrapx');
    if (row) row.insertAdjacentHTML('afterbegin', (isCredit(n) ? `<button type="button" class="btn sm" data-act="ccPay" data-id="${esc(n)}">💳 سداد الكارت</button>` : '') + `<button type="button" class="btn sec sm" data-act="accEdit" data-id="${esc(n)}">⚙️ إعدادات الحساب</button>`);
    const h = f.querySelector('h2'); if (h) h.textContent = accIcon(n) + ' ' + n + (meta(n).arch ? ' (مؤرشف)' : '');
    const info = [];
    if (isCredit(n)) {
      const c = ccInfo(n);
      if (c.lim) info.push(`المستخدم ${fmt(c.owed)} من ${fmt(c.lim)} • المتاح <b>${fmt(c.avail)}</b>`);
      if (c.stmt) {
        const today = todayStr(), cur = today.slice(0, 7);
        let st = dayIn(cur, c.stmt); if (st >= today) st = dayIn(addM(cur, -1), c.stmt);
        const spent = accMoves().filter(x => x.acc === n && x.amt < 0 && x.date > st && x.date <= today).reduce((a, x) => a - x.amt, 0);
        info.push(`مصاريف الكشف الحالي (من بعد ${shortD(st)}): ${fmt(spent)}`);
      }
      if (c.due && c.owed) info.push(`آخر ميعاد للسداد: <b>${dayName(c.due)} ${shortD(c.due)}</b>`);
    }
    if (meta(n).since) info.push(`📅 الرصيد محسوب من ${shortD(meta(n).since)} ${meta(n).since.slice(0, 4)}`);
    const it = f.querySelector('.item');
    if (info.length && it) it.insertAdjacentHTML('afterend', `<div class="mut" style="font-size:13px;margin:6px 0;line-height:1.7">${info.join('<br>')}</div>`);
    return r;
  };
  const origDel = A.accDel;
  A.accDel = function (d) { if (S.accMeta) delete S.accMeta[d.id]; return origDel.apply(this, arguments); };

  // كارت «المحافظ والأرصدة» في المزيد
  const origWC = window.walletCard;
  window.walletCard = function () {
    const dv = document.createElement('div'); dv.innerHTML = origWC.apply(this, arguments);
    dv.querySelectorAll('[data-act="accLog"]').forEach(el => { const n = el.dataset.id, sp = el.querySelector('span'); if (sp) sp.innerHTML = accIcon(n) + ' ' + esc(n) + accSub(n); });
    const tot = dv.querySelector('.item'); if (tot) tot.insertAdjacentHTML('afterend', accTypeSummary());
    const arch = accAll().filter(n => meta(n).arch);
    if (arch.length) {
      const btns = dv.querySelector('.row.wrapx');
      if (btns) btns.insertAdjacentHTML('beforebegin', `<div class="mut" style="margin:10px 0 4px">🗄️ مؤرشفة</div>` + arch.map(n => `<div class="item" data-act="accLog" data-id="${esc(n)}" role="button" tabindex="0" style="cursor:pointer;opacity:.7"><span>${accIcon(n)} ${esc(n)}</span><b>${accMoney(walletBalance(n))} ‹</b></div>`).join(''));
    }
    return dv.innerHTML;
  };

  // الرئيسية: أيقونة النوع، وتنبيه سداد الكارت
  const origHome = window.viewHome;
  window.viewHome = function (c) {
    const dv = document.createElement('div'); dv.innerHTML = origHome.apply(this, arguments);
    const hero = dv.querySelector('#hcash');
    if (hero) {
      const rows = [...hero.querySelectorAll('[data-act="accLog"]')];
      if (rows.length) {
        const box = rows[0].parentElement;
        // الترتيب زي ما المستخدم رتّبه بالضغطة المطولة، بس بأيقونة النوع
        rows.forEach(el => { const n = el.dataset.id, sp = el.querySelector('span'); if (sp) sp.innerHTML = accIcon(n) + ' ' + esc(n) + accSub(n); });
        const at = archTotal();
        if (at) box.insertAdjacentHTML('beforeend', `<div class="item" style="opacity:.7"><span>🗄️ حسابات مؤرشفة</span><b>${accMoney(at)}</b></div>`);
      }
      const big = hero.querySelector('#htotal'); if (big) big.insertAdjacentHTML('afterend', accTypeSummary());
      if (M === CURM) {
        const today = todayStr(), soon = accNames().filter(isCredit).map(n => ({ n, c: ccInfo(n) })).filter(x => x.c.owed > 0 && x.c.due && (toD(x.c.due) - toD(today)) / 864e5 <= 3);
        if (soon.length) hero.insertAdjacentHTML('afterend', `<div class="call">${soon.map(x => { const dd = Math.round((toD(x.c.due) - toD(today)) / 864e5); return `<div class="item"><span>💳 سداد ${esc(x.n)} — ${dd === 0 ? 'النهاردة آخر يوم' : 'باقي ' + dd + ' يوم'}</span><span class="row"><b>${fmt(x.c.owed)}</b><button class="btn sm" data-act="ccPay" data-id="${esc(x.n)}">سداد</button></span></div>`; }).join('')}</div>`);
      }
    }
    return dv.innerHTML;
  };

  // تذكير بميعاد سداد الكارت (للإشعارات والتقويم)
  window.reminderHooks = window.reminderHooks || [];
  window.reminderHooks.push((ds, priv, push, endOf, tsOf, addDay) => {
    accNames().filter(isCredit).forEach(n => {
      const m = meta(n); if (!m.due || walletBalance(n) >= 0 || dayIn(ds.slice(0, 7), m.due) !== ds) return;
      const name = priv ? 'الكارت' : n;
      push({ id: 'cc:' + n + ':' + ds, at: tsOf(ds, '10:00'), until: endOf(ds), title: '💳 النهاردة آخر يوم لسداد ' + name, body: 'سدد من مصروفي ← الحساب ← «سداد الكارت».' });
      const pd = addDay(ds, -2);
      push({ id: 'cp:' + n + ':' + ds, at: tsOf(pd, '20:00'), until: endOf(pd), title: '⏰ بعد يومين آخر ميعاد لسداد ' + name, body: 'جهّز المبلغ عشان ما يتحسبش عليك فوايد.' });
    });
  });

  render();
})();
