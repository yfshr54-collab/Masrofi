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
  window.paintChrome = paintChrome;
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
    inc.forEach(d => { const x = { id: uid(), month: mOf(date), date, label: (d.note || '').trim() || 'دخل', amount: d.amount, wallet: d.pay || ACC_BANK }; S.income.push(msAuto(x)); });
    const incMsg = inc.length ? '💰 اتسجل دخل ' + fmt2(sum(inc, 'amount')) : '';
    if (exp.length) { origCommit(exp, date); if (incMsg) setTimeout(() => toast(incMsg), 50); return; }
    if (!inc.length) return;
    save(); closeAdd(); setDay(date); toast(incMsg + ' (' + mName(mOf(date)) + ')');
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
  // كل مصروف ليه لحد 5 صور: القديم متخزن Blob واحد، والجديد قايمة Blobs
  const RCMAX = 5, THUMB = new Map();
  const rcGet = async id => { const v = await tx('receipts', 'readonly', st => st.get(id)); return !v ? [] : Array.isArray(v) ? v : [v]; };
  async function rcDel(id) { await tx('receipts', 'readwrite', st => st.delete(id)); RCPT.delete(id); THUMB.delete(id); }
  async function rcPut(id, pics) { if (!pics.length) return rcDel(id); await tx('receipts', 'readwrite', st => st.put(pics, id)); RCPT.add(id); THUMB.delete(id); }
  // صورة صغيرة لقايمة المصاريف (بتتعمل مرة واحدة)
  async function thumb(id) {
    if (THUMB.has(id)) return THUMB.get(id);
    const [b] = await rcGet(id); if (!b) return '';
    const im = await createImageBitmap(b), c = document.createElement('canvas'), n = Math.min(im.width, im.height); c.width = c.height = 88;
    c.getContext('2d').drawImage(im, (im.width - n) / 2, (im.height - n) / 2, n, n, 0, 0, 88, 88); im.close();
    const u = c.toDataURL('image/jpeg', .7); THUMB.set(id, u); return u;
  }
  onHook('afterRender', async () => { for (const im of document.querySelectorAll('img[data-rc]:not([src])')) { try { const u = await thumb(im.dataset.rc); if (u) im.src = u; } catch (e) {} } }, 60);

  // خانة الصورة في الإضافة اليدوية والتعديل: AD.pics = الصور اللي على الشاشة، و AD.picsCh = اتغيرت
  let urls = [];
  const rcBox = () => {
    const pics = AD && AD.pics || [];
    return `<div class="rcbox" id="rcbox" style="margin-top:12px"><b style="font-size:14px">🧾 صورة الفاتورة أو الحاجة (اختياري)</b>
      ${pics.length ? `<div class="rcs">${pics.map((b, i) => `<span><img data-rcp="${i}" data-act="rcPreview" data-id="${i}" alt="صورة ${i + 1}"><button type="button" data-act="rcRemove" data-id="${i}" aria-label="شيل الصورة">✕</button></span>`).join('')}</div>` : ''}
      ${pics.length < RCMAX ? `<div class="row wrapx" style="margin-top:8px"><label class="btn sec sm" for="rcIn">📷 صوّر</label><label class="btn sec sm" for="rcGal">🖼️ من الصور</label></div>
      <input type="file" id="rcIn" accept="image/*" capture="environment" hidden><input type="file" id="rcGal" accept="image/*" multiple hidden>` : ''}
      <div class="mut" style="font-size:12.5px;margin-top:4px">على الموبايل بس. عشان تدخل في النسخة الاحتياطية خد «📦 نسخة كاملة بالصور».</div></div>`;
  };
  function rcPaintPrev() {
    urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
    document.querySelectorAll('#rcbox img[data-rcp]').forEach(im => { const b = AD && AD.pics && AD.pics[+im.dataset.rcp]; if (b) urls.push(im.src = URL.createObjectURL(b)); });
  }
  const rcRepaint = () => { const b = document.getElementById('rcbox'); if (!b) return; const t = document.createElement('div'); t.innerHTML = rcBox(); b.replaceWith(t.firstElementChild); rcPaintPrev(); };
  const origManual = window.adManual;
  window.adManual = function () {
    const h = origManual(), i = h.indexOf('<label for="eCat">'); if (i < 0) return h;
    if (AD && AD.edit && !AD.pics && RCPT.has(AD.edit)) { const a = AD; rcGet(a.edit).then(p => { if (AD === a && !a.pics) { a.pics = p; rcRepaint(); } }).catch(() => {}); }
    setTimeout(rcPaintPrev, 0);
    return h.slice(0, i) + rcBox() + h.slice(i);
  };
  // بترجّع الصور بعد التصغير، واللي ما اتفتحتش بنقول عليها
  async function rcRead(files, room) {
    const out = []; let bad = 0;
    for (const f of [...files].slice(0, room)) { try { out.push(await shrinkImg(f, 1280, 0.72)); } catch (e) { bad++; } }
    if (bad) toast('معرفتش أفتح الصورة، جرّب صورة تانية'); else if (files.length > room) toast('أقصى حاجة ' + RCMAX + ' صور للمصروف');
    return { out, ok: !bad && files.length <= room };
  }
  document.addEventListener('change', async e => {
    const t = e.target; if (!t || (t.id !== 'rcIn' && t.id !== 'rcGal') || !AD || !t.files.length) return;
    const a = AD; if (a.edit && !a.pics && RCPT.has(a.edit)) a.pics = await rcGet(a.edit);
    const r = await rcRead(t.files, RCMAX - (a.pics || []).length); if (AD !== a || !r.out.length) return;
    a.pics = (a.pics || []).concat(r.out); a.picsCh = true; rcRepaint(); if (r.ok) toast('🧾 الصورة جاهزة، هتتحفظ مع المصروف');
  });

  const origSave = A.saveExpense;
  const closeDlg = () => { if ($('#dlg').open) $('#dlg').close(); };
  // عرض الصور (id = مصروف متسجل: ينفع تضيف وتحذف. من غيره = معاينة بس)
  function rcShow(id, pics) {
    const us = pics.map(b => URL.createObjectURL(b)), f = $('#dform'), x = id && S.expenses.find(e => e.id === id);
    f.innerHTML = `<h2 style="margin-top:0">🧾 صورة الفاتورة</h2>${x ? `<div class="mut" style="margin-bottom:8px">${catOf(x.cat).icon} ${esc(catOf(x.cat).name)} • ${money(x.amount)} • ${esc(x.date)}</div>` : ''}
      ${us.map((u, i) => `<div style="margin-bottom:10px"><img src="${u}" alt="صورة ${i + 1}" style="width:100%;max-height:65vh;object-fit:contain;border-radius:10px;background:#000">${x ? `<button type="button" class="btn bad sm" data-rm="${i}" style="margin-top:6px">🗑️ حذف الصورة</button>` : ''}</div>`).join('') || '<div class="mut">لسه مفيش صور للمصروف ده.</div>'}
      ${x && pics.length < RCMAX ? '<div class="row wrapx" style="margin-top:10px"><label class="btn sm" for="rvCam">📷 صوّر</label><label class="btn sec sm" for="rvGal">🖼️ من الصور</label></div><input type="file" id="rvCam" accept="image/*" capture="environment" hidden><input type="file" id="rvGal" accept="image/*" multiple hidden>' : ''}
      <button type="button" class="btn sec" id="rcOk" style="width:100%;margin-top:12px">تم</button>`;
    f.onsubmit = e => e.preventDefault();
    $('#dlg').addEventListener('close', () => us.forEach(u => URL.revokeObjectURL(u)), { once: true });
    $('#rcOk').onclick = closeDlg;
    const put = async (np, msg) => { try { await rcPut(id, np); if (msg) toast(msg); } catch (e) { toast('⚠️ الصورة ما اتحفظتش: ' + (e.message || e)); } render(); };
    f.querySelectorAll('[data-rm]').forEach(b => { b.onclick = () => { closeDlg(); askC('حذف الصورة دي؟', () => put(pics.filter((_, i) => i !== +b.dataset.rm), 'اتمسحت الصورة'), 'حذف'); }; });
    ['rvCam', 'rvGal'].forEach(k => { const n = document.getElementById(k); if (n) n.onchange = async () => { const r = await rcRead(n.files, RCMAX - pics.length); if (!r.out.length) return; closeDlg(); await put(pics.concat(r.out), r.ok ? '🧾 اتحفظت الصورة' : ''); }; });
    if (!$('#dlg').open) $('#dlg').showModal();
  }
  window.rcAdd = true;
  const rcOpen = async d => { try { const p = await rcGet(d.id); closeDlg(); rcShow(d.id, p); } catch (e) { toast('معرفتش أفتح الصورة'); } };
  Object.assign(A, {
    async saveExpense() {
      const pics = AD && AD.picsCh && AD.pics, edit = AD && AD.edit, before = new Set(S.expenses.map(x => x.id));
      origSave.apply(A, arguments);
      if (AD && document.getElementById('addscr')) return; // ما اتحفظش (مبلغ غلط مثلاً)
      const id = edit || (S.expenses.find(x => !before.has(x.id)) || {}).id;
      if (!id || !pics) return;
      try { await rcPut(id, pics); } catch (e) { toast('⚠️ الصورة ما اتحفظتش: ' + (e.message || e)); }
      render();
    },
    rcRemove(d) { if (!AD || !AD.pics) return; AD.pics = AD.pics.filter((_, i) => i !== +d.id); AD.picsCh = true; rcRepaint(); },
    rcPreview(d) { const b = AD && AD.pics && AD.pics[+d.id]; if (b) rcShow(null, [b]); },
    rcAdd: rcOpen, rcView: rcOpen
  });
  const origRow = window.expRow;
  window.expRow = function (x) {
    const h = origRow(x);
    if (!RCPT.has(x.id)) return h;
    // «إخفاء المبالغ» بيخفي صورة الفاتورة كمان
    return h.replace('<div class="item"><span>', `<div class="item"><span><button type="button" class="rcth" data-act="rcView" data-id="${x.id}" aria-label="صورة الفاتورة">${HIDEAMT ? '🧾' : `<img data-rc="${x.id}" ${THUMB.has(x.id) ? `src="${THUMB.get(x.id)}"` : ''} alt="">`}</button> `);
  };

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
  // الأكثر استخدامًا فوق. الكلمات بتساعد البحث يلاقي القسم حتى لو اسمه مختلف
  const GROUPS = [
    ['💰 الفلوس', ['m_المحافظوالأرصدة', 'types', 'limits', 'm_بدايةالشهر', 'm_المواسموالمناسبات']],
    ['🛡️ بياناتك وأمانها', ['m_النسخالاحتياطي', 'm_نسختلقائيةعلىالجهاز', 'm_الحماية', 'm_عرضالمبالغ']],
    ['🔔 التنبيهات', ['m_الإشعارات']],
    ['📲 التطبيق', ['m_التحديث', 'm_سجلالإصدارات', 'm_التطبيقوالأوفلاين', 'm_التسجيلالصوتيمنغيرنت']],
    ['👤 الحساب والشكل', ['m_حسابك', 'm_المظهر', 'm_آلةحاسبةعلمية']]
  ];
  const KW = {
    'm_المحافظوالأرصدة': 'حساب حسابات محفظه رصيد ارصده كارت فيزا بنك تحويل انستاباي فودافون كاش ائتمان ارشيف',
    types: 'انواع فئات تصنيف ايقونه', limits: 'حد حدود ميزانيه ميزانيات',
    'm_بدايةالشهر': 'مرتب راتب يوم الشهر فتره',
    'm_المواسموالمناسبات': 'رمضان عيد مدارس موسم',
    'm_النسخالاحتياطي': 'نسخه احتياطيه باك اب تصدير استيراد json csv excel اكسل xlsx طباعه drive جوجل دمج',
    'm_نسختلقائيةعلىالجهاز': 'نسخه تلقائيه استرجاع', 'm_الحماية': 'قفل pin بن بصمه كلمه سر باسورد تشفير امان',
    'm_عرضالمبالغ': 'اخفاء مبالغ خصوصيه عين', 'm_الإشعارات': 'اشعارات تذكير تنبيه منبه',
    'm_التحديث': 'تحديث نسخه جديده', 'm_سجلالإصدارات': 'جديد تحديثات اصدار اصدارات',
    'm_التطبيقوالأوفلاين': 'تثبيت اوفلاين نت انترنت', 'm_التسجيلالصوتيمنغيرنت': 'صوت مايك تسجيل كلام',
    'm_حسابك': 'اسم صوره بروفايل', 'm_المظهر': 'ثيم داكن فاتح ليلي الوان شكل', 'm_آلةحاسبةعلمية': 'حاسبه كاسيو',
    'm_إعادةضبط': 'مسح حذف بيانات'
  };
  const nrm = s => String(s || '').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  let MQ = '';
  function mFilter() {
    const a = document.getElementById('app'); if (!a || tab !== 'more') return;
    const q = nrm(MQ).trim(); let any = 0;
    a.querySelectorAll('.acc').forEach(el => {
      const b = el.querySelector('[data-act="toggleDD"]'), id = b ? b.dataset.id : '';
      const hit = !q || q.split(/\s+/).every(w => nrm(el.querySelector('.acc-n') ? el.querySelector('.acc-n').textContent : '').includes(w) || nrm(KW[id]).includes(w));
      el.hidden = !hit; if (hit) any++;
    });
    a.querySelectorAll('.mgrp').forEach(g => { const card = g.nextElementSibling, vis = card && [...card.querySelectorAll('.acc')].some(x => !x.hidden); g.hidden = !vis; if (card) card.hidden = !vis; });
    const none = document.getElementById('mnone'); if (none) none.hidden = !!any;
  }
  document.addEventListener('input', e => { if (e.target && e.target.id === 'msearch') { MQ = e.target.value; mFilter(); } });
  onHook('afterRender', () => { if (tab === 'more' && MQ) mFilter(); });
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
    const search = `<input id="msearch" type="search" class="msearch" value="${esc(MQ)}" placeholder="🔎 دوّر: نسخة، بصمة، إشعارات، Excel…" aria-label="بحث في المزيد" autocomplete="off"><div id="mnone" class="mut" style="text-align:center;margin:12px 0" hidden>مفيش حاجة بالاسم ده</div>`;
    return head + search + out;
  };

  /* =====================================================================
   * 10) نسخة كاملة بالصور (ملف واحد فيه البيانات + صور الفواتير)
   * ===================================================================== */
  const blobToURL = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
  async function fullBackup() {
    const raw = await rawData(), rc = {};
    for (const id of RCPT) { try { const b = await rcGet(id); if (b.length) { const u = await Promise.all(b.map(blobToURL)); rc[id] = u.length > 1 ? u : u[0]; } } catch (e) {} }
    const n = Object.keys(rc).length;
    const txt = JSON.stringify({ masrofiFull: 1, at: Date.now(), data: raw, receipts: rc });
    markBackup(); render();
    await dl('masrofi-full-' + todayStr() + '.json', txt, 'application/json');
    toast('📦 اتصدّرت نسخة كاملة' + (n ? ' (' + n + ' صورة)' : ''));
  }
  async function restoreReceipts(rc) {
    let n = 0;
    for (const [id, url] of Object.entries(rc || {})) {
      const us = (Array.isArray(url) ? url : [url]).filter(u => typeof u === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(u)).slice(0, RCMAX);
      if (!us.length) continue;
      try { await rcPut(id, await Promise.all(us.map(async u => (await fetch(u)).blob()))); n += us.length; } catch (e) {}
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

  if (!document.getElementById('v23-css')) {
    const st = document.createElement('style'); st.id = 'v23-css';
    st.textContent = '.rcs{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.rcs span{position:relative}.rcs img{width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid var(--bd);display:block}.rcs button{position:absolute;top:-6px;left:-6px;width:26px;height:26px;border-radius:50%;border:0;background:var(--bad);color:#fff;font-weight:bold}.rcbox label.btn{margin:0;color:inherit;cursor:pointer}.rcth{border:0;background:none;padding:0;vertical-align:middle;font-size:22px;line-height:1}.rcth img{width:44px;height:44px;object-fit:cover;border-radius:8px;border:1px solid var(--bd);display:block}.mgrp{font-weight:bold;font-size:14px;opacity:.75;margin:16px 6px 6px}';
    document.head.appendChild(st);
  }

  try { paintChrome(); } catch (e) {}
})();
