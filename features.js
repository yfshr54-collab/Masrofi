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

  try { paintChrome(); } catch (e) {}
})();
