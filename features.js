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
      HIDEAMT = !HIDEAMT; // يدوي للجلسة دي بس؛ الحالة عند الفتح من إعداد «عرض المبالغ»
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

  /* =====================================================================
   * 5) صورة الفاتورة: بتتصغّر وتتخزن على الموبايل (IndexedDB) مربوطة بالمصروف
   *    ملاحظة: الصور مش جوه ملف النسخة الاحتياطية JSON (عشان الملف يفضل صغير).
   * ===================================================================== */
  let RCPT = new Set();
  const rcLoad = async () => { try { RCPT = new Set((await tx('receipts', 'readonly', st => st.getAllKeys())) || []); } catch (e) { RCPT = new Set(); } };
  rcLoad().then(() => { if (RCPT.size) render(); });
  // تنضيف الصور اللي مصروفها اتمسح (بعد شوية عشان «تراجع» يلحق)
  setTimeout(async () => {
    if (!ready()) return;
    const ids = new Set(S.expenses.map(x => x.id)), dead = [...RCPT].filter(k => !ids.has(k));
    if (!dead.length) return;
    try { await tx('receipts', 'readwrite', st => { dead.forEach(k => st.delete(k)); }); dead.forEach(k => RCPT.delete(k)); } catch (e) {}
  }, 20000);

  function shrinkImg(file, max, q) {
    return new Promise((ok, no) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        c.toBlob(b => b ? ok(b) : no(new Error('blob')), 'image/jpeg', q);
      };
      img.onerror = () => { URL.revokeObjectURL(url); no(new Error('img')); };
      img.src = url;
    });
  }
  const rcGet = id => tx('receipts', 'readonly', st => st.get(id));
  async function rcPut(id, blob) { await tx('receipts', 'readwrite', st => st.put(blob, id)); RCPT.add(id); }
  async function rcDel(id) { await tx('receipts', 'readwrite', st => st.delete(id)); RCPT.delete(id); }

  // خانة الصورة في شاشة الإضافة اليدوية والتعديل
  let rcURL = null;
  const rcBox = () => {
    const has = AD && (AD.rcpt || (AD.edit && RCPT.has(AD.edit) && !AD.rcptDel));
    return `<div class="rcbox" id="rcbox" style="margin-top:12px"><label for="rcIn">🧾 صورة الفاتورة (اختياري)</label>
      ${has ? `<div class="row" style="gap:10px;align-items:center"><img id="rcPrev" alt="صورة الفاتورة" style="width:64px;height:64px;object-fit:cover;border-radius:10px;border:1px solid var(--line,#ddd);cursor:pointer" data-act="rcPreview"><button type="button" class="btn bad sm" data-act="rcRemove">شيل الصورة</button></div>` : ''}
      <input type="file" id="rcIn" accept="image/*" capture="environment" ${has ? 'hidden' : ''}>
      <div class="mut" style="font-size:12.5px;margin-top:4px">بتتحفظ على الموبايل بس، ومش بتدخل في ملف النسخة الاحتياطية.</div></div>`;
  };
  async function rcPaintPrev() {
    const im = document.getElementById('rcPrev'); if (!im || !AD) return;
    let blob = AD.rcpt; if (!blob && AD.edit) { try { blob = await rcGet(AD.edit); } catch (e) {} }
    if (!blob) return;
    if (rcURL) URL.revokeObjectURL(rcURL); rcURL = URL.createObjectURL(blob); im.src = rcURL;
  }
  const origManual = window.adManual;
  window.adManual = function () {
    const h = origManual(), mark = '<div class="row" style="margin-top:14px"><button type="button" class="btn" style="flex:1" data-act="saveExpense">';
    const i = h.indexOf(mark);
    if (i < 0) return h;
    setTimeout(rcPaintPrev, 0);
    return h.slice(0, i) + rcBox() + h.slice(i);
  };
  const rcRepaint = () => { const b = document.getElementById('rcbox'); if (!b) return; const t = document.createElement('div'); t.innerHTML = rcBox(); b.replaceWith(t.firstElementChild); rcPaintPrev(); };
  document.addEventListener('change', async e => {
    if (!e.target || e.target.id !== 'rcIn' || !AD) return;
    const f = e.target.files && e.target.files[0]; if (!f) return;
    try { AD.rcpt = await shrinkImg(f, 1280, 0.72); AD.rcptDel = false; rcRepaint(); toast('🧾 الصورة جاهزة، هتتحفظ مع المصروف'); }
    catch (x) { toast('معرفتش أفتح الصورة، جرّب صورة تانية'); }
  });

  const origSave = A.saveExpense;
  // وريني الصورة
  function rcShow(id, blob) {
    const url = URL.createObjectURL(blob), f = $('#dform'), x = id && S.expenses.find(e => e.id === id);
    f.innerHTML = `<h2 style="margin-top:0">🧾 صورة الفاتورة</h2>${x ? `<div class="mut" style="margin-bottom:8px">${catOf(x.cat).icon} ${esc(catOf(x.cat).name)} • ${fmt2(x.amount)} ${CUR} • ${esc(x.date)}</div>` : ''}
      <img src="${url}" alt="صورة الفاتورة" style="width:100%;max-height:65vh;object-fit:contain;border-radius:10px;background:#000">
      <div class="row" style="margin-top:12px"><button type="button" class="btn sec" id="rcOk" style="flex:1">تم</button>${x ? '<button type="button" class="btn bad" id="rcDelB">🗑️ حذف الصورة</button>' : ''}</div>`;
    f.onsubmit = e => e.preventDefault();
    const done = () => { $('#dlg').close(); URL.revokeObjectURL(url); };
    $('#rcOk').onclick = done;
    const d = $('#rcDelB'); if (d) d.onclick = () => { done(); askC('حذف صورة الفاتورة؟', async () => { await rcDel(id); toast('اتمسحت الصورة'); render(); }, 'حذف'); };
    $('#dlg').showModal();
  }
  Object.assign(A, {
    async saveExpense() {
      const pend = AD && AD.rcpt, drop = AD && AD.rcptDel, edit = AD && AD.edit, before = new Set(S.expenses.map(x => x.id));
      origSave.apply(A, arguments);
      if (AD && document.getElementById('addscr')) return; // ما اتحفظش (مبلغ غلط مثلاً)
      const id = edit || (S.expenses.find(x => !before.has(x.id)) || {}).id;
      if (!id) return;
      try { if (pend) await rcPut(id, pend); else if (drop && edit) await rcDel(id); } catch (e) { toast('⚠️ الصورة ما اتحفظتش: ' + (e.message || e)); }
      if (pend || drop) render();
    },
    rcRemove() { if (!AD) return; AD.rcpt = null; AD.rcptDel = !!AD.edit; rcRepaint(); },
    async rcPreview() { let b = AD && AD.rcpt; if (!b && AD && AD.edit) b = await rcGet(AD.edit); if (b) rcShow(null, b); },
    async rcView(d) { try { const b = await rcGet(d.id); if (b) rcShow(d.id, b); else { RCPT.delete(d.id); render(); toast('الصورة مش موجودة'); } } catch (e) { toast('معرفتش أفتح الصورة'); } }
  });
  const origRow = window.expRow;
  window.expRow = function (x) {
    const h = origRow(x);
    if (!RCPT.has(x.id)) return h;
    return h.replace('<button class="btn sec sm" data-act="rowMenu"', `<button class="btn sec sm" data-act="rcView" data-id="${x.id}" aria-label="صورة الفاتورة">🧾</button><button class="btn sec sm" data-act="rowMenu"`);
  };

  /* =====================================================================
   * 6) المحافظ والأرصدة: رصيد لكل وسيلة دفع (كاش، فيزا، بنك، محفظة…) + تحويلات
   *    الرصيد = الرصيد اللي حددته + الدخل الداخل عليها − المصاريف المدفوعة منها ± التحويلات
   * ===================================================================== */
  const W = () => { if (!S.wallets || typeof S.wallets !== 'object') S.wallets = {}; if (!Array.isArray(S.transfers)) S.transfers = []; return S.wallets; };
  function flows(name) {
    let f = 0;
    S.expenses.forEach(e => { if (e.pay === name) f -= +e.amount || 0; });
    S.income.forEach(x => { if (x.wallet === name) f += +x.amount || 0; });
    (S.transfers || []).forEach(t => { if (t.to === name) f += +t.amount || 0; if (t.from === name) f -= +t.amount || 0; });
    return f;
  }
  const tracked = name => !!(S.wallets && S.wallets[name]);
  const balance = name => ((S.wallets && S.wallets[name] && +S.wallets[name].open) || 0) + flows(name);
  window.walletBalance = balance;
  const walletNames = () => { const s = new Set(payList()); Object.keys(S.wallets || {}).forEach(k => s.add(k)); return [...s]; };
  const sgn = n => (n < 0 ? '−' : '') + fmt2(Math.abs(n)) + ' ' + CUR;

  window.walletCard = function () {
    const names = walletNames(), tr = names.filter(tracked), total = tr.reduce((a, n) => a + balance(n), 0);
    const rows = names.map(n => {
      const on = tracked(n), b = balance(n);
      return `<div class="item"><span>${esc(n)}${on ? '' : ' <span class="mut" style="font-size:12px">(مش متتبّعة)</span>'}</span><span class="row">${on ? `<b style="color:${b < 0 ? 'var(--bad)' : 'inherit'}">${sgn(b)}</b>` : ''}<button class="btn sec sm" data-act="wSet" data-id="${esc(n)}">${on ? '✎' : 'حدد الرصيد'}</button></span></div>`;
    }).join('');
    const last = (S.transfers || []).slice(-5).reverse().map(t => `<div class="item"><span class="mut">${esc(t.date)} • ${esc(t.from)} ← ${esc(t.to)}</span><span class="row"><b>${fmt2(t.amount)}</b><button class="btn bad sm" data-act="wTrDel" data-id="${t.id}" aria-label="حذف التحويل">✕</button></span></div>`).join('');
    return `<div class="card"><h3>👛 المحافظ والأرصدة</h3>
      <div class="mut" style="margin-bottom:8px">حدد رصيد كل محفظة دلوقتي، وبعد كده التطبيق بيحسبه لوحده: المصاريف بتتخصم من وسيلة الدفع بتاعتها، والدخل بيتضاف للمحفظة اللي تختارها.</div>
      ${tr.length ? `<div class="item"><b>إجمالي اللي معاك</b><b>${sgn(total)}</b></div>` : ''}
      ${rows}
      <div class="row wrapx" style="margin-top:10px"><button class="btn sm" data-act="wTransfer" ${names.length < 2 ? 'disabled' : ''}>🔁 تحويل بين محفظتين</button><button class="btn sec sm" data-act="wAdd">+ محفظة جديدة</button></div>
      ${last ? `<div class="mut" style="margin:12px 0 4px">آخر التحويلات</div>${last}` : ''}</div>`;
  };
  const num = v => { const n = typeof calcVal === 'function' ? calcVal(String(v)) : parseFloat(v); return isFinite(n) ? n : NaN; };
  Object.assign(A, {
    wSet(d) {
      const n = d.id, on = tracked(n);
      openForm('رصيد «' + n + '» دلوقتي', [{ k: 'bal', l: 'الرصيد الحالي (اكتب − لو بالسالب، زي كارت ائتمان)', t: 'text', v: on ? Math.round(balance(n) * 100) / 100 : '', ph: '0' }], o => {
        const v = num(String(o.bal).replace('−', '-'));
        if (!isFinite(v)) { toast('اكتب رقم صحيح'); return; }
        W()[n] = { open: v - flows(n) }; save(); render(); toast('✅ اتحدد رصيد ' + n);
      }, on ? '<button type="button" class="btn bad sm" id="wStop" style="margin-top:10px">إيقاف تتبّع المحفظة دي</button>' : '');
      const st = document.getElementById('wStop');
      if (st) st.onclick = () => { $('#dlg').close(); delete W()[n]; save(); render(); toast('اتوقف تتبّع ' + n); };
      const inp = document.querySelector('#dform input[name="bal"]'); if (inp) { inp.setAttribute('inputmode', 'decimal'); inp.setAttribute('dir', 'ltr'); }
    },
    wAdd() {
      openForm('محفظة أو حساب جديد', [{ k: 'name', l: 'الاسم (مثال: بنك مصر، فودافون كاش)' }, { k: 'bal', l: 'الرصيد الحالي', t: 'text', ph: '0', req: false }], o => {
        const n = String(o.name || '').trim(); if (!n) return;
        if (!payList().includes(n)) S.pays = payList().concat(n);
        const v = num(String(o.bal || '0').replace('−', '-'));
        W()[n] = { open: (isFinite(v) ? v : 0) - flows(n) }; save(); render(); toast('✅ اتضافت ' + n);
      });
    },
    wTransfer() {
      const ns = walletNames(), opts = ns.map(n => [n, n]);
      openForm('تحويل بين محفظتين', [
        { k: 'from', l: 'من', t: 'select', opts, v: ns[0] },
        { k: 'to', l: 'إلى', t: 'select', opts, v: ns[1] },
        { k: 'amount', l: 'المبلغ', t: 'number' },
        { k: 'date', l: 'التاريخ', t: 'date', v: todayStr() }
      ], o => {
        if (o.from === o.to) { toast('اختار محفظتين مختلفتين'); return; }
        if (!(o.amount > 0)) { toast('اكتب مبلغ صحيح'); return; }
        W(); S.transfers.push({ id: uid(), date: o.date || todayStr(), from: o.from, to: o.to, amount: o.amount });
        save(); render(); toast('🔁 اتحوّل ' + fmt2(o.amount) + ' من ' + o.from + ' لـ ' + o.to);
      });
    },
    wTrDel(d) { askC('حذف التحويل ده؟', () => { S.transfers = (S.transfers || []).filter(t => t.id !== d.id); save(); render(); }, 'حذف'); },
    // إضافة دخل: نفس الشكل + اختيار المحفظة اللي الفلوس دخلت عليها
    addIncome() {
      const ws = [['', 'بدون محفظة']].concat(walletNames().map(n => [n, n]));
      openForm('إضافة دخل', [
        { k: 'label', l: 'النوع', v: S.income.some(x => x.month === M) ? 'دخل إضافي' : 'المرتب' },
        { k: 'amount', l: 'المبلغ', t: 'number' },
        { k: 'wallet', l: 'دخل على أنهي محفظة؟', t: 'select', opts: ws, v: (UI && UI.lastIncW) || '' }
      ], o => {
        const x = { id: uid(), month: M, label: o.label || 'دخل', amount: o.amount };
        if (o.wallet) { x.wallet = o.wallet; UI.lastIncW = o.wallet; saveUI(); }
        S.income.push(x); save(); render();
      });
    }
  });

  /* =====================================================================
   * 7) «🛡️ الحماية»: كلمة السر (التشفير) + قفل الـ PIN + البصمة في قائمة منسدلة واحدة
   * ===================================================================== */
  window.protectCard = function () {
    const tp = document.createElement('template');
    tp.innerHTML = secCard() + pinCard(); // pinCard بيضيف كارت البصمة بعده (extras.js)
    const parts = [];
    [...tp.content.children].filter(c => c.classList.contains('card')).forEach(c => {
      const h = c.querySelector('h3'); const title = h ? h.innerHTML : ''; if (h) h.remove();
      parts.push(`<div class="psec"><div class="psec-h">${title}</div>${c.innerHTML}</div>`);
    });
    if (!parts.length) return '';
    return `<div class="card"><h3>🛡️ الحماية</h3>${parts.join('')}</div>`;
  };
  if (!document.getElementById('psec-css')) {
    const st = document.createElement('style'); st.id = 'psec-css';
    st.textContent = '.psec{padding:12px 0;border-top:1px dashed var(--line,#d6dde3)}.psec:first-child{border-top:0;padding-top:2px}.psec-h{font-weight:bold;margin-bottom:8px;font-size:15px}';
    document.head.appendChild(st);
  }

  /* =====================================================================
   * 8) حماية إضافية: قفل تلقائي بعد عدم الاستخدام، غطا في قائمة التطبيقات المفتوحة، وسجل محاولات الفتح الغلط
   * ===================================================================== */
  const PKEY = 'masrofi_prot';
  const prot = () => { try { return Object.assign({ idle: 0, cover: true }, JSON.parse(localStorage.getItem(PKEY) || '{}')); } catch (e) { return { idle: 0, cover: true }; } };
  const protSet = o => { try { localStorage.setItem(PKEY, JSON.stringify(Object.assign(prot(), o))); } catch (e) {} };
  const hasLock = () => !!(pinCfg() || CK);
  const lockNowAny = () => { if (pinCfg()) { if (!pinOpen) showPin(); } else if (CK && !LOCKED) A.lockNow(); };

  // (أ) قفل تلقائي لو التطبيق فضل مفتوح من غير لمس
  let lastAct = Date.now();
  ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'].forEach(ev => addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true, capture: true }));
  setInterval(() => {
    const m = +prot().idle; if (!m || !hasLock() || document.hidden || pinOpen || LOCKED) return;
    if (REC && REC.started) { lastAct = Date.now(); return; } // ما نقفلش وسط تسجيل صوتي
    if (Date.now() - lastAct >= m * 60000) { lastAct = Date.now(); lockNowAny(); }
  }, 5000);

  // (ب) غطا وقت الخروج من التطبيق، عشان لقطة «التطبيقات المفتوحة» ما تبينش المبالغ
  const cover = document.createElement('div');
  cover.id = 'privcover'; cover.setAttribute('aria-hidden', 'true');
  cover.innerHTML = '<div style="font-size:46px">🔒</div><div style="margin-top:8px;font-weight:bold">مصروفي</div>';
  cover.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#0f766e;color:#fff;display:none;flex-direction:column;align-items:center;justify-content:center;font-size:18px';
  document.body.appendChild(cover);
  const coverOn = () => { if (prot().cover && hasLock()) cover.style.display = 'flex'; };
  const coverOff = () => { cover.style.display = 'none'; };
  document.addEventListener('visibilitychange', () => { document.hidden ? coverOn() : setTimeout(coverOff, 60); });
  addEventListener('pagehide', coverOn);
  addEventListener('blur', () => { if (!document.querySelector('dialog[open]') && !(REC && REC.started)) coverOn(); });
  addEventListener('focus', coverOff); addEventListener('pageshow', coverOff);
  document.addEventListener('pointerdown', coverOff, true);

  // (ج) سجل محاولات الفتح الغلط (PIN أو بصمة)
  const FKEY = 'masrofi_faillog', FSEEN = 'masrofi_failseen';
  const flog = () => { try { return JSON.parse(localStorage.getItem(FKEY) || '[]'); } catch (e) { return []; } };
  const fadd = how => { try { const l = flog(); l.push({ ts: Date.now(), how }); localStorage.setItem(FKEY, JSON.stringify(l.slice(-30))); } catch (e) {} };
  window.failLog = fadd;
  const origKey = window.pinKey;
  window.pinKey = async function (k) {
    const before = pinFails, wait = pinWait, open = pinOpen;
    const r = await origKey.apply(this, arguments);
    if (open && (pinFails > before || pinWait !== wait)) fadd('pin');
    if (open && !pinOpen) afterUnlock();
    return r;
  };
  function afterUnlock() {
    const seen = +(localStorage.getItem(FSEEN) || 0), n = flog().filter(x => x.ts > seen).length;
    try { localStorage.setItem(FSEEN, String(Date.now())); } catch (e) {}
    if (n) setTimeout(() => toast('⚠️ في ' + n + ' محاولة فتح غلط من آخر مرة — شوفها في «الحماية»'), 600);
  }
  window.afterUnlock = afterUnlock;
  const fT = ts => new Date(ts).toLocaleString('ar-EG-u-nu-latn', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

  function protExtras() {
    if (!hasLock()) return `<div class="psec"><div class="psec-h">⏱️ القفل التلقائي والخصوصية</div><div class="mut">فعّل «قفل التطبيق بـ PIN» أو «كلمة سر» الأول، وبعدها تقدر تختار القفل التلقائي وغطا قائمة التطبيقات.</div></div>`;
    const p = prot(), l = flog().slice().reverse();
    const opts = [[0, 'مش مفعّل'], [1, 'بعد دقيقة'], [3, 'بعد 3 دقايق'], [5, 'بعد 5 دقايق'], [10, 'بعد 10 دقايق']];
    return `<div class="psec"><div class="psec-h">⏱️ القفل التلقائي والخصوصية</div>
      <label for="protIdle">يتقفل لو التطبيق فضل مفتوح من غير ما تلمسه</label>
      <select id="protIdle">${opts.map(o => `<option value="${o[0]}" ${+p.idle === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      <label class="row" style="gap:8px;align-items:flex-start;margin-top:10px;cursor:pointer"><input type="checkbox" id="protCover" ${p.cover ? 'checked' : ''} style="width:auto;margin-top:3px"><span>غطّي التطبيق في قائمة «التطبيقات المفتوحة»<br><span class="mut" style="font-size:12.5px">بيظهر 🔒 بدل المبالغ لما تخرج من التطبيق. ده أقصى اللي المتصفح يسمح بيه؛ على بعض الموبايلات اللقطة ممكن تتاخد قبل الغطا.</span></span></label></div>
      <div class="psec"><div class="psec-h">🚨 محاولات الفتح الغلط</div>
      ${l.length ? l.slice(0, 10).map(x => `<div class="item"><span>${fT(x.ts)}</span><span class="mut">${x.how === 'bio' ? '🖐️ بصمة مش مطابقة' : '🔢 PIN غلط'}</span></div>`).join('') + `<button class="btn sec sm" data-act="failClear" style="margin-top:8px">مسح السجل</button>` : '<div class="mut">✅ مفيش محاولات فتح غلط.</div>'}</div>`;
  }
  const origProt = window.protectCard;
  window.protectCard = function () { const h = origProt(); if (!h) return h; return h.replace(/<\/div>$/, protExtras() + '</div>'); };
  document.addEventListener('change', e => {
    const t = e.target; if (!t) return;
    if (t.id === 'protIdle') { protSet({ idle: +t.value }); lastAct = Date.now(); toast(+t.value ? '⏱️ هيتقفل بعد ' + t.value + ' دقيقة من غير استخدام' : 'القفل التلقائي اتلغى'); }
    if (t.id === 'protCover') { protSet({ cover: t.checked }); toast(t.checked ? '🔒 الغطا متفعّل' : 'الغطا اتلغى'); }
  });
  A.failClear = () => window.bioGuard(() => askC('مسح سجل محاولات الفتح الغلط؟', () => { try { localStorage.removeItem(FKEY); } catch (e) {} render(); }, 'مسح'));

  /* =====================================================================
   * 9) صفحة «المزيد» متقسمة مجموعات
   * ===================================================================== */
  const GROUPS = [
    ['👤 الحساب والشكل', ['m_حسابك', 'm_المظهر', 'm_آلةحاسبةعلمية']],
    ['💰 الفلوس', ['types', 'limits', 'm_المحافظوالأرصدة', 'm_المواسموالمناسبات']],
    ['🛡️ الحماية والنسخ', ['m_عرضالمبالغ', 'm_الحماية', 'm_النسخالاحتياطي', 'm_نسختلقائيةعلىالجهاز']],
    ['📲 التطبيق', ['m_التطبيقوالأوفلاين', 'm_التسجيلالصوتيمنغيرنت', 'm_التحديث']]
  ];
  const origMore = window.viewMore;
  window.viewMore = function () {
    const h = origMore.apply(this, arguments);
    if (typeof calcPage !== 'undefined' && calcPage) return h;
    const tp = document.createElement('template'); tp.innerHTML = h;
    const accs = [...tp.content.querySelectorAll('.acc')];
    if (!accs.length) return h;
    const byId = new Map(accs.map(a => [(a.querySelector('[data-act="toggleDD"]') || {}).dataset ? a.querySelector('[data-act="toggleDD"]').dataset.id : '', a]));
    const used = new Set();
    let out = '';
    GROUPS.forEach(g => {
      const items = g[1].filter(id => byId.has(id)).map(id => { used.add(id); return byId.get(id).outerHTML; });
      if (items.length) out += `<div class="mgrp">${g[0]}</div><div class="card" style="padding-top:2px;padding-bottom:2px">${items.join('')}</div>`;
    });
    const rest = accs.filter(a => !used.has(a.querySelector('[data-act="toggleDD"]').dataset.id) && !/m_إعادةضبط/.test(a.innerHTML.slice(0, 200)));
    const reset = accs.find(a => a.querySelector('[data-act="toggleDD"]').dataset.id === 'm_إعادةضبط');
    if (rest.length || reset) out += `<div class="mgrp">⚙️ أخرى</div><div class="card" style="padding-top:2px;padding-bottom:2px">${rest.concat(reset ? [reset] : []).map(a => a.outerHTML).join('')}</div>`;
    const head = [...tp.content.children].filter(n => !n.classList.contains('card')).map(n => n.outerHTML).join('');
    return head + out;
  };

  /* =====================================================================
   * 10) نسخة كاملة بالصور (ملف واحد فيه البيانات + صور الفواتير)
   * ===================================================================== */
  const blobToURL = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
  async function fullBackup() {
    const raw = await rawData(), rc = {};
    for (const id of RCPT) { try { const b = await rcGet(id); if (b) rc[id] = await blobToURL(b); } catch (e) {} }
    const n = Object.keys(rc).length;
    const txt = JSON.stringify({ masrofiFull: 1, at: Date.now(), data: raw, receipts: rc });
    markBackup(); render();
    await dl('masrofi-full-' + todayStr() + '.json', txt, 'application/json');
    toast('📦 اتصدّرت نسخة كاملة' + (n ? ' (' + n + ' صورة)' : ''));
  }
  async function restoreReceipts(rc) {
    let n = 0;
    for (const [id, url] of Object.entries(rc || {})) {
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(url)) continue;
      try { const b = await (await fetch(url)).blob(); await rcPut(id, b); n++; } catch (e) {}
    }
    return n;
  }
  const origImport = window.importText;
  window.importText = function (txt) {
    let o = null; try { o = JSON.parse(String(txt || '').replace(/^﻿/, '').trim()); } catch (e) {}
    if (o && o.masrofiFull && typeof o.data === 'string') {
      restoreReceipts(o.receipts).then(n => { if (n) { toast('🧾 رجعت ' + n + ' صورة فاتورة'); render(); } });
      return origImport(o.data);
    }
    return origImport(txt);
  };
  A.fullBackup = guard(fullBackup);
  const origMoreCards = window.viewMoreCards;
  window.viewMoreCards = function () {
    return origMoreCards().replace('<button class="btn sec" data-act="shareBackup">', `<button class="btn sec" data-act="fullBackup">📦 نسخة كاملة بالصور</button><button class="btn sec" data-act="shareBackup">`)
      .replace('خد نسخة بشكل دوري عشان لو مسحت بيانات المتصفح أو غيّرت الموبايل.', 'خد نسخة بشكل دوري عشان لو مسحت بيانات المتصفح أو غيّرت الموبايل. «📦 نسخة كاملة بالصور» فيها صور الفواتير كمان (الملف أكبر' + (CK ? '، والصور جواه مش مشفّرة' : '') + ').');
  };

  /* =====================================================================
   * 12) «👁️ عرض المبالغ»: إظهار المبالغ تلقائيًا عند فتح التطبيق أو لأ
   * ===================================================================== */
  const showOnOpen = () => { try { return localStorage.getItem(SHOWKEY) !== '0'; } catch (e) { return true; } };
  // أول مرة بعد التحديث: الإعداد بياخد آخر وضع كان المستخدم عامله بالعين
  try { if (localStorage.getItem(SHOWKEY) === null) { localStorage.setItem(SHOWKEY, localStorage.getItem('masrofi_hide') === '1' ? '0' : '1'); } localStorage.removeItem('masrofi_hide'); } catch (e) {}
  function amountsCard() {
    const on = showOnOpen();
    return `<div class="card"><h3>👁️ عرض المبالغ</h3>
      <label class="row" style="gap:10px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="showOnOpen" ${on ? 'checked' : ''} style="width:auto;margin-top:3px"><span><b>إظهار المبالغ تلقائيًا عند فتح التطبيق</b><br><span class="mut" style="font-size:12.5px">${on
        ? '✅ مفعّل: المبالغ والأرصدة والمعاملات بتظهر عادي أول ما تفتح التطبيق.'
        : '🙈 مش مفعّل: كل المبالغ بتبقى مخفية «•••» أول ما تفتح التطبيق.'}</span></span></label>
      <div class="mut" style="margin-top:8px;font-size:12.5px">في الحالتين تقدر تظهر أو تخفي المبالغ في أي وقت من زرار العين 👁️ اللي جنب الشهر فوق. ده بيغيّر العرض لحد ما تقفل التطبيق بس، والإعداد هنا هو اللي بيتطبق كل مرة تفتح.<br>دلوقتي: <b>${HIDEAMT ? '🙈 مخفية' : '👁️ ظاهرة'}</b></div></div>`;
  }
  const origMoreCards2 = window.viewMoreCards;
  window.viewMoreCards = function () { return origMoreCards2() + amountsCard(); };
  document.addEventListener('change', e => {
    const t = e.target; if (!t || t.id !== 'showOnOpen') return;
    const want = t.checked;
    const apply = () => {
      try { localStorage.setItem(SHOWKEY, want ? '1' : '0'); } catch (x) {}
      HIDEAMT = !want; render();
      toast(want ? '👁️ المبالغ هتظهر تلقائيًا عند فتح التطبيق' : '🙈 المبالغ هتبقى مخفية تلقائيًا عند فتح التطبيق');
    };
    if (want) { t.checked = false; (window.bioGuard || (f => f()))(apply); } // إظهارها تلقائي بيقلل الحماية: بصمة لو مفعّلة
    else apply();
  });

  /* =====================================================================
   * 11) الأرصدة في الرئيسية
   * ===================================================================== */
  const origHome = window.viewHome;
  window.viewHome = function () {
    const h = origHome.apply(this, arguments);
    const tr = walletNames().filter(tracked);
    if (!tr.length) return h;
    const total = tr.reduce((a, n) => a + balance(n), 0);
    const chips = tr.map(n => { const b = balance(n); return `<span class="wchip"><span class="mut">${esc(n)}</span> <b style="color:${b < 0 ? 'var(--bad)' : 'inherit'}">${b < 0 ? '−' : ''}${fmt(Math.abs(b))}</b></span>`; }).join('');
    const card = `<div class="card wcard" data-act="goWallets" role="button" tabindex="0" style="cursor:pointer"><div class="row between"><b>👛 معاك دلوقتي</b><b>${total < 0 ? '−' : ''}${fmt(Math.abs(total))} ${CUR}</b></div><div class="wchips">${chips}</div></div>`;
    const i = h.indexOf('<div class="card"', 1);
    return i > 0 ? h.slice(0, i) + card + h.slice(i) : card + h;
  };
  A.goWallets = () => { tab = 'more'; calcPage = false; openDD = 'm_المحافظوالأرصدة'; render(); scrollTo(0, 0); };
  if (!document.getElementById('v23-css')) {
    const st = document.createElement('style'); st.id = 'v23-css';
    st.textContent = '.mgrp{font-weight:bold;font-size:14px;opacity:.75;margin:16px 6px 6px}.wchips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.wchip{background:var(--soft,rgba(15,118,110,.08));border-radius:999px;padding:3px 10px;font-size:13px}';
    document.head.appendChild(st);
  }

  try { paintChrome(); } catch (e) {}
})();
