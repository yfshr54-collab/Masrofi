/* مدير ميزانيتي — إضافات v2.2: إخفاء المبالغ، نسخ تلقائية على الجهاز، مشاركة النسخة،
 * بصمة للعمليات الحساسة، صورة الفاتورة، والمحافظ والأرصدة.
 * بيتحمّل بعد index.html و voice-offline.js و extras.js.
 */
(function () {
  'use strict';
  const dayMs = 864e5;

  /* ---------- قاعدة بيانات صغيرة على الجهاز (IndexedDB) للنسخ التلقائية وصور الفواتير ---------- */
  let dbP = null;
  function db() {
    if (!dbP) dbP = new Promise((res, rej) => {
      if (!window.indexedDB) { rej(new Error('noidb')); return; }
      const r = indexedDB.open('masrofi-extra', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('snaps')) d.createObjectStore('snaps', { keyPath: 'ts' });
        if (!d.objectStoreNames.contains('receipts')) d.createObjectStore('receipts');
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbP;
  }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode), st = t.objectStore(store);
      let out; const r = fn(st);
      if (r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  }
  window.MDB = { tx };

  const isMore = () => typeof tab !== 'undefined' && tab === 'more';
  const ready = () => !LOCKED && !LOADING && !(typeof pinOpen !== 'undefined' && pinOpen);
  // البيانات بالشكل اللي متخزّنة بيه (مشفّرة لو في كلمة سر)
  async function rawData() { await saveChain; return CK ? (LASTP || localStorage.getItem(KEY)) : JSON.stringify(S); }

  /* =====================================================================
   * 1) إخفاء المبالغ (زرار 👁️ جنب الشهر فوق)
   * ===================================================================== */
  function paintChrome() {
    const eye = document.querySelector('.eyebtn');
    if (eye) { eye.textContent = HIDEAMT ? '🙈' : '👁️'; eye.setAttribute('aria-pressed', HIDEAMT); eye.title = HIDEAMT ? 'إظهار المبالغ' : 'إخفاء المبالغ'; }
    const dot = typeof updBadge === 'function' && updBadge();
    document.querySelectorAll('#morebtn,#nav [data-id="more"]').forEach(b => {
      const has = b.querySelector('.updot');
      if (dot && !has) { const i = document.createElement('i'); i.className = 'updot'; i.setAttribute('aria-label', 'في تحديث متاح'); b.appendChild(i); }
      if (!dot && has) has.remove();
    });
  }
  const origRender = window.render;
  window.render = function () { const r = origRender.apply(this, arguments); try { paintChrome(); } catch (e) {} return r; };

  /* =====================================================================
   * 2) نسخ تلقائية يومية على الجهاز (آخر 7) + مشاركة النسخة لـ Google Drive
   * ===================================================================== */
  let SNAPS = [];          // [{ts,n,enc}] من غير البيانات نفسها
  let snapsLoaded = false;
  async function loadSnaps() {
    try { SNAPS = ((await tx('snaps', 'readonly', st => st.getAll())) || []).map(x => ({ ts: x.ts, n: x.n, enc: x.enc })).sort((a, b) => b.ts - a.ts); }
    catch (e) { SNAPS = []; }
    snapsLoaded = true;
  }
  async function takeSnap(manual) {
    if (!ready()) return false;
    if (!S.expenses.length && !S.income.length) { if (manual) toast('مفيش بيانات لسه عشان ناخد منها نسخة'); return false; }
    const raw = await rawData();
    if (!raw) return false;
    const rec = { ts: Date.now(), n: S.expenses.length, enc: !!CK, raw };
    await tx('snaps', 'readwrite', st => st.put(rec));
    await loadSnaps();
    const extra = SNAPS.slice(7);
    if (extra.length) await tx('snaps', 'readwrite', st => { extra.forEach(x => st.delete(x.ts)); });
    await loadSnaps();
    return true;
  }
  async function autoSnap() {
    if (!ready()) return;
    if (!snapsLoaded) await loadSnaps();
    if (SNAPS[0] && Date.now() - SNAPS[0].ts < 20 * 3600e3) return;
    try { if (await takeSnap(false) && isMore()) render(); } catch (e) {}
  }
  loadSnaps().then(() => { if (isMore()) render(); });
  setTimeout(autoSnap, 6000);
  setInterval(autoSnap, 15 * 60e3);

  const fDT = ts => new Date(ts).toLocaleString('ar-EG-u-nu-latn', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  window.snapCard = function () {
    const list = SNAPS.length
      ? SNAPS.map(x => `<div class="item"><span>${fDT(x.ts)} <span class="mut">• ${x.n} مصروف${x.enc ? ' • 🔐' : ''}</span></span><button class="btn sec sm" data-act="snapRestore" data-id="${x.ts}">↩️ استرجاع</button></div>`).join('')
      : '<div class="mut">لسه مفيش نسخ تلقائية. أول نسخة هتتاخد لوحدها.</div>';
    return `<div class="card"><h3>🗂️ نسخ تلقائية على الجهاز</h3>
      <div class="mut" style="margin-bottom:8px">التطبيق بياخد نسخة لوحده كل يوم (بيحتفظ بآخر 7) عشان لو مسحت حاجة بالغلط أو استوردت ملف غلط ترجع. النسخ دي جوه الموبايل نفسه، فلو اتمسحت بيانات المتصفح أو ضاع الموبايل هتروح معاه — عشان كده شارك نسخة لـ Google Drive كل أسبوع.</div>
      ${list}
      <button class="btn sec sm" data-act="snapNow" style="margin-top:8px">📸 خد نسخة دلوقتي</button></div>`;
  };

  async function shareBackup() {
    const raw = await rawData();
    const name = 'masrofi-backup-' + todayStr() + (CK ? '-encrypted' : '') + '.json';
    let file = null;
    try { file = new File([raw], name, { type: 'application/json' }); } catch (e) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'نسخة احتياطية — مصروفي' });
        markBackup(); render(); toast('✅ اتشاركت النسخة');
      } catch (e) { if (e && e.name === 'AbortError') toast('اتلغت المشاركة'); else toast('المشاركة ما نفعتش، هنحفظ الملف بدلها'), origA.export.call(A); }
      return;
    }
    toast('المتصفح ده ما بيدعمش المشاركة، هنحفظ الملف وانت ارفعه على Drive');
    origA.export.call(A);
  }

  /* =====================================================================
   * 3) بصمة قبل العمليات الحساسة (لو الفتح بالبصمة مفعّل)
   * ===================================================================== */
  const origA = {};
  ['reset', 'export', 'csv', 'copyBackup', 'import'].forEach(k => { origA[k] = A[k]; });
  const guard = fn => function (d) { const self = this; (window.bioGuard || (f => f()))(() => fn.call(self, d)); };
  Object.assign(A, {
    reset: guard(origA.reset),
    export: guard(origA.export),
    csv: guard(origA.csv),
    copyBackup: guard(origA.copyBackup),
    import: guard(origA.import),
    shareBackup: guard(shareBackup),
    hideAmt() {
      HIDEAMT = !HIDEAMT;
      try { localStorage.setItem('masrofi_hide', HIDEAMT ? '1' : '0'); } catch (e) {}
      render(); toast(HIDEAMT ? '🙈 المبالغ مخفية' : '👁️ المبالغ ظاهرة');
    },
    snapNow() { takeSnap(true).then(ok => { if (ok) { toast('✅ اتاخدت نسخة'); render(); } }).catch(() => toast('ما قدرناش ناخد نسخة')); },
    snapRestore: guard(function (d) {
      const ts = +d.id, x = SNAPS.find(s => s.ts === ts);
      if (!x) return;
      askC('ترجع لبيانات يوم ' + fDT(ts) + '؟ (هيتاخد نسخة من الوضع الحالي الأول، وتقدر ترجعله)', async () => {
        try {
          await takeSnap(false);
          const rec = await tx('snaps', 'readonly', st => st.get(ts));
          if (!rec) { toast('النسخة مش موجودة'); return; }
          importText(rec.raw);
        } catch (e) { toast('ما قدرناش نسترجع: ' + (e.message || e)); }
      }, 'استرجاع');
    })
  });

  /* =====================================================================
   * 4) صوت أذكى: التاريخ («امبارح»)، الدخل («قبضت المرتب»)، وتصحيح الكلمات من مفرداتك
   *    (بيشتغل على الصوت والكتابة. Whisper في المتصفح ما بيقبلش قائمة كلمات مسبقة،
   *     فالتصحيح بيحصل بعد التحويل بمقارنة كل كلمة بأقرب كلمة من تصنيفاتك وأوصافك.)
   * ===================================================================== */
  const NA = w => normAr(w);
  const YEST = new Set(['امبارح', 'مبارح', 'امبارحه', 'امس', 'الامس', 'البارحه', 'بارح', 'إمبارح'].map(NA));
  const TODAYW = new Set(['النهارده', 'النهارد', 'انهارده', 'نهارده', 'النهاردة'].map(NA));
  const INCV = new Set(['قبضت', 'قبضنا', 'استلمت', 'استلمنا', 'جالي', 'جالى', 'نزلي', 'نزل', 'اتحولي', 'وصلني', 'كسبت'].map(NA));
  const INCN = new Set(['مرتب', 'المرتب', 'مرتبي', 'راتب', 'الراتب', 'راتبي', 'مرتبى', 'راتبى', 'حوافز', 'الحوافز', 'حافز', 'مكافاه', 'المكافاه', 'بونص', 'البونص', 'عموله', 'العموله', 'دخل', 'ارباح', 'الارباح'].map(NA));
  const shiftDay = off => { const d = new Date(); d.setDate(d.getDate() + off); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  function pullDate(text) {
    const t = String(text || '').split(/\s+/).filter(Boolean), out = [];
    let off = null;
    const base = w => { const n = NA(w); return n.length > 3 && n[0] === 'و' ? n.slice(1) : n; };
    for (let i = 0; i < t.length; i++) {
      const n = base(t[i]), nx = t[i + 1] ? base(t[i + 1]) : '';
      if (n === 'اول' && YEST.has(nx)) { off = -2; i++; continue; }
      if (n === 'من' && (nx === 'يومين')) { off = -2; i++; continue; }
      if (YEST.has(n)) { off = -1; continue; }
      if (TODAYW.has(n)) { off = 0; continue; }
      out.push(t[i]);
    }
    return { text: out.join(' '), off };
  }
  function markIncome(d) {
    const ws = String(d.note || '').split(/\s+/).filter(Boolean);
    const hasV = ws.some(w => INCV.has(NA(w))), noun = ws.find(w => INCN.has(NA(w)));
    if (!hasV && !noun) return d;
    const rest = ws.filter(w => !INCV.has(NA(w)));
    let label = rest.join(' ').trim();
    if (!label) label = 'دخل';
    else if (noun && rest.length === 1 && /مرتب|راتب/.test(NA(noun))) label = 'المرتب';
    return Object.assign(d, { kind: 'income', note: label, guess: false });
  }
  const origParse = window.parseMulti;
  window.parseMulti = function (text) {
    const r = pullDate(text);
    const ds = origParse(r.text).map(markIncome);
    if (AD && !AD.edit) { if (r.off !== null) AD.date = shiftDay(r.off); AD.vdate = r.off; }
    return ds;
  };

  // تصحيح تقريبي بكلماتك: «مواصلت» → «مواصلات»، «سوبرمركت» → «سوبرماركت»
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let best = i;
      for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < best) best = cur[j]; }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  let VOC = null, VOCN = 0;
  function vocab() {
    if (VOC && VOCN === S.expenses.length) return VOC;
    const m = new Map(), add = w => { const n = NA(w); if (n.length >= 3 && !/\d/.test(n) && !m.has(n)) m.set(n, w); };
    S.cats.forEach(k => k.name.split(/\s+/).forEach(add));
    KWM.forEach(x => x[1].forEach(add));
    PAYKW.forEach(g => g[1].forEach(add));
    INCV.forEach(add); INCN.forEach(add); YEST.forEach(add); TODAYW.forEach(add);
    const cnt = new Map();
    S.expenses.slice(-600).forEach(e => String(e.note || '').split(/\s+/).forEach(w => { const n = NA(w); if (n.length >= 3) cnt.set(n, (cnt.get(n) || 0) + 1); }));
    cnt.forEach((c, n) => { if (c >= 2) add(n); });
    VOC = m; VOCN = S.expenses.length; return m;
  }
  const SKIP = () => new Set([].concat(Object.keys(NUMW), [...CURW], FILLW.map(NA), CONNW.map(NA), GENW.map(NA)));
  function fuzzyFix(text) {
    const voc = vocab(), skip = SKIP();
    return String(text || '').split(/\s+/).filter(Boolean).map(w => {
      const n = NA(w);
      if (n.length < 4 || /\d/.test(n) || skip.has(n) || voc.has(n)) return w;
      const pre = n[0] === 'و' && voc.has(n.slice(1)) ? null : (n[0] === 'و' ? 'و' : '');
      if (pre === null) return w;
      const core = pre ? n.slice(1) : n;
      if (core.length < 4 || skip.has(core)) return w;
      const max = core.length >= 6 ? 2 : 1;
      let best = null, bd = max + 1, tie = false;
      voc.forEach((orig, v) => {
        if (v.length < 4) return;
        if (max === 1 && v[0] !== core[0]) return;
        const d = lev(core, v, max);
        if (d < bd) { bd = d; best = orig; tie = false; } else if (d === bd && best !== orig) tie = true;
      });
      if (!best || bd > max || tie) return w;
      return (pre ? 'و' : '') + best;
    }).join(' ');
  }
  window.fuzzyFix = fuzzyFix;
  const origFix = window.asrFix;
  if (origFix) window.asrFix = t => fuzzyFix(origFix(t));

  // شاشة المراجعة: نوع كل سطر (مصروف/دخل) + التاريخ اللي اتفهم
  const origReview = window.adReview;
  window.adReview = function () {
    const html = origReview();
    if (!AD || !AD.review) return html;
    const tp = document.createElement('template'); tp.innerHTML = html;
    tp.content.querySelectorAll('.rv').forEach((rv, i) => {
      const d = AD.review[i]; if (!d) return;
      const inc = d.kind === 'income', first = rv.querySelector('.rvl');
      const sel = document.createElement('select');
      sel.dataset.rv = 'kind'; sel.dataset.i = i; sel.setAttribute('aria-label', 'نوع العملية'); sel.style.cssText = 'width:auto;min-width:130px;padding-top:6px;padding-bottom:6px';
      sel.innerHTML = `<option value="exp" ${inc ? '' : 'selected'}>💸 مصروف</option><option value="income" ${inc ? 'selected' : ''}>💰 دخل</option>`;
      const kr = document.createElement('div'); kr.style.cssText = 'margin-bottom:6px'; kr.appendChild(sel);
      if (first) rv.insertBefore(kr, first);
      if (inc) {
        const cs = rv.querySelector('select[data-rv="cat"]'); if (cs) cs.style.display = 'none';
        const nt = rv.querySelector('input[data-rv="note"]'); if (nt) nt.placeholder = 'نوع الدخل (المرتب، حوافز…)';
        const ps = rv.querySelector('select[data-rv="pay"]'); if (ps && ps.options[0]) ps.options[0].textContent = 'بدون محفظة';
        rv.classList.add('rvinc');
      }
    });
    let out = tp.innerHTML;
    if (AD.vdate !== undefined && AD.vdate !== null) out = out.replace('<b>راجع قبل الحفظ</b>', `<b>راجع قبل الحفظ</b><div class="mut" style="margin:6px 0 2px;font-size:13px">📅 فهمت إن التاريخ: <b>${['أول امبارح', 'امبارح', 'النهارده'][AD.vdate + 2]}</b> (تقدر تغيّره من فوق)</div>`);
    return out;
  };
  document.addEventListener('change', e => {
    const t = e.target;
    if (!AD || !AD.review || !t.dataset || t.dataset.rv !== 'kind') return;
    const d = AD.review[+t.dataset.i]; if (!d) return;
    d.kind = t.value === 'income' ? 'income' : undefined; d.guess = false; adPaint();
  });

  // الحفظ: سطور الدخل تروح للدخل، والباقي مصاريف عادي
  const origCommit = window.adCommit;
  window.adCommit = function (drafts, date) {
    const inc = drafts.filter(d => d.kind === 'income'), exp = drafts.filter(d => d.kind !== 'income');
    inc.forEach(d => { const x = { id: uid(), month: date.slice(0, 7), date, label: (d.note || '').trim() || 'دخل', amount: d.amount }; if (d.pay) x.wallet = d.pay; S.income.push(x); });
    const incMsg = inc.length ? '💰 اتسجل دخل ' + fmt2(sum(inc, 'amount')) : '';
    if (exp.length) { origCommit(exp, date); if (incMsg) setTimeout(() => toast(incMsg), 50); return; }
    if (!inc.length) return;
    save(); closeAdd(); setDay(date); toast(incMsg + ' (' + mName(date.slice(0, 7)) + ')');
  };

  try { paintChrome(); } catch (e) {}
})();
