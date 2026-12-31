/* ترتيب الكروت (ضغطة مطولة أو وضع «ترتيب» بمقبض) + إخفاء/إظهار الكروت + ترتيب القوائم.
   التخطيط محفوظ جوه البيانات نفسها (S.layout) فبيدخل في النسخة الاحتياطية والدمج. */
(() => {
  const SEL = ':scope > .card, :scope > .call, :scope > details, :scope > section';
  const CARD = '.card,.call,details,section';
  const HOLD = 450, SLOP = 9;
  const app = () => document.getElementById('app');
  const items = () => { const a = app(); return a ? [...a.querySelectorAll(SEL)] : []; };
  // كروت شاشة الإضافة: التاريخ والحساب، والإدخال، والإضافة السريعة
  const adItems = () => [...document.querySelectorAll('#addscr .adin > .card[id]')];
  let EDIT = null;

  /* ---------- المفاتيح: ثابتة حتى لو اسم الشهر أو الأرقام اتغيروا ---------- */
  const MNRE = new RegExp(MN.join('|'), 'g');
  const norm = s => String(s || '').replace(MNRE, '').replace(/[\d\s,.:%−+٠-٩‹›()\-–—]+/g, '').slice(0, 24);
  const heading = el => { const h = el.querySelector('h3,summary,.acc-n,b'); return h ? h.textContent : ''; };
  const keys = els => { const seen = {}; return els.map((el, i) => {
    const t = norm(el.id || heading(el)) || ('#' + i);
    const k = (el.id ? 'id:' : el.tagName[0] + ':') + t; seen[k] = (seen[k] || 0) + 1; return seen[k] > 1 ? k + '~' + seen[k] : k; }); };

  function lay() {
    if (!S.layout || typeof S.layout !== 'object') S.layout = {};
    const L = S.layout; if (!L.order || typeof L.order !== 'object') L.order = {}; if (!L.hide || typeof L.hide !== 'object') L.hide = {};
    // ترحيل الترتيب القديم (v2.6) من تخزين الجهاز لجوه البيانات
    if (!L.mig && !LOCKED && !LOADING) {
      L.mig = 1;
      if (UI.order && typeof UI.order === 'object') {
        Object.keys(UI.order).forEach(t => { if (Array.isArray(UI.order[t]) && !L.order[t]) L.order[t] = UI.order[t].map(k => { const i = k.indexOf(':'); return k.slice(0, i + 1) + norm(k.slice(i + 1)); }); });
        delete UI.order; saveUI();
      }
      save();
    }
    return L;
  }
  const hidden = (t, k) => ((lay().hide[t]) || []).includes(k);

  function apply() {
    const els = items(); if (!els.length) return;
    const ks = keys(els), L = lay(), saved = L.order[tab];
    if (saved && saved.length && els.length > 1) {
      const known = els.map((e, i) => i).filter(i => saved.includes(ks[i]) && !els[i].dataset.ent); // كروت الديون والأهداف والجمعيات ترتيبها في البيانات نفسها
      const sorted = known.slice().sort((a, b) => saved.indexOf(ks[a]) - saved.indexOf(ks[b]));
      const out = els.slice(); known.forEach((pos, n) => { out[pos] = els[sorted[n]]; });
      if (!out.every((e, i) => e === els[i])) { const anchor = els[els.length - 1].nextSibling, par = els[0].parentNode; out.forEach(e => par.insertBefore(e, anchor)); }
    }
    items().forEach((el, i, all) => { const k = keys(all)[i]; const h = hidden(tab, k); el.style.display = h && !EDIT ? 'none' : ''; el.classList.toggle('rhid', !!(h && EDIT)); });
  }

  function decorate() {
    const a = app(); if (!a || a.querySelector('.rbar')) return;
    if (EDIT) {
      const ks = keys(items());
      items().forEach((el, i) => {
        const h = hidden(tab, ks[i]);
        el.insertAdjacentHTML('afterbegin', `<div class="rh"><span class="rg" aria-label="اسحب لترتيب الكارت">⠿ اسحب هنا</span><button type="button" class="btn sec sm" data-act="rToggle" data-id="${esc(ks[i])}">${h ? '🚫 مخفي — إظهار' : '👁 إخفاء'}</button></div>`);
      });
      a.insertAdjacentHTML('beforeend', '<div class="rbar edit noprint"><button class="btn" data-act="rEdit" style="flex:1">✓ تم</button><button class="btn sec" data-act="rReset">↺ الترتيب الأصلي</button></div>');
    } else if (items().length > 1) {
      a.insertAdjacentHTML('beforeend', `<div class="rbar noprint"><button class="btn sec sm" data-act="rEdit">↕ ترتيب الكروت</button>${tab === 'home' ? '' : '<button class="btn sec sm" data-act="rCfg">⚙️ تخصيص الشاشة</button>'}</div>`);
    }
  }

  const oldRender = window.render;
  window.render = function () {
    if (EDIT && EDIT !== tab) { EDIT = null; document.body.classList.remove('redit'); }
    const r = oldRender.apply(this, arguments);
    try { apply(); decorate(); } catch (e) { console.error(e); }
    return r;
  };
  const saveOrder = () => { lay().order[tab] = keys(items()); save(); toast('✅ اتحفظ الترتيب'); };

  /* ---------- محرك السحب (للكروت والصفوف) ---------- */
  let timer = 0, drag = null, pend = null, swallow = 0;
  const pt = e => (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
  const cancel = () => { clearTimeout(timer); timer = 0; pend = null; };

  function begin(p) {
    const el = p.el, r = el.getBoundingClientRect();
    drag = { el, sibs: p.sibs, done: p.done, y: p.y, last: p.y, ty: 0, top0: r.top, raf: 0, dlg: !!el.closest('dialog'), box: el.closest('#addscr') || window };
    el.classList.add('rdrag'); document.body.classList.add('rdon');
    try { getSelection().removeAllRanges(); } catch (e) {}
    try { navigator.vibrate && navigator.vibrate(18); } catch (e) {}
    drag.raf = requestAnimationFrame(tick);
  }
  function tick() {
    const d = drag; if (!d) return;
    if (!d.dlg) { if (d.last < 90) d.box.scrollBy(0, -12); else if (d.last > innerHeight - 110) d.box.scrollBy(0, 12); }
    place(d); d.raf = requestAnimationFrame(tick);
  }
  function place(d) {
    const el = d.el, sibs = d.sibs().filter(s => s !== el);
    const r = el.getBoundingClientRect(); let nat = r.top - d.ty;
    const want = d.top0 + (d.last - d.y), mid = want + r.height / 2;
    const before = new Map(sibs.map(s => [s, s.getBoundingClientRect().top]));
    let moved = false;
    for (const s of sibs) {
      const b = s.getBoundingClientRect(), c = b.top + b.height / 2;
      const elAfter = s.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING;
      if (elAfter && mid < c) { s.parentNode.insertBefore(el, s); moved = true; break; }
      if (!elAfter && mid > c) { s.parentNode.insertBefore(el, s.nextSibling); moved = true; break; }
    }
    if (moved) {
      nat = el.getBoundingClientRect().top - d.ty;
      sibs.forEach(s => { const dy = before.get(s) - s.getBoundingClientRect().top; if (Math.abs(dy) > 1) { s.style.transition = 'none'; s.style.transform = `translateY(${dy}px)`; s.getBoundingClientRect(); s.style.transition = 'transform .18s'; s.style.transform = ''; } });
      try { navigator.vibrate && navigator.vibrate(6); } catch (e) {}
    }
    d.ty = want - nat; el.style.transform = `translateY(${d.ty}px)`;
  }
  function end() {
    const d = drag; if (!d) return; drag = null; cancelAnimationFrame(d.raf);
    const el = d.el; el.style.transition = 'transform .15s'; el.style.transform = '';
    setTimeout(() => { el.style.transition = ''; el.classList.remove('rdrag'); }, 160);
    document.body.classList.remove('rdon'); swallow = Date.now() + 400;
    d.done();
  }

  /* ---------- القوائم اللي تتعمل ليها إعادة ترتيب ---------- */
  // بدّل أماكن العناصر دي جوه S[k] حسب الترتيب الجديد، والباقي مكانه (rev: المعروض الأحدث فوق)
  function permute(k, ids, rev) {
    const a = S[k]; if (!Array.isArray(a)) return; ids = rev ? ids.slice().reverse() : ids;
    const by = new Map(a.map(x => [x.id, x])), at = []; a.forEach((x, i) => { if (ids.includes(x.id)) at.push(i); });
    if (at.length === ids.length) at.forEach((i, n) => { a[i] = by.get(ids[n]); });
  }
  const rowList = (k, act, msg, rev) => ({ sel: '.item', ok: r => r.querySelector(`[data-act="${act}"]`) && r.closest('#app') && r.closest('.card'), done(rows) {
    permute(k, rows.map(r => r.querySelector(`[data-act="${act}"]`).dataset.id), rev); save(); toast('✅ اتحفظ ترتيب ' + msg); render(); } });
  const lists = {
    note: rowList('notes', 'noteEdit', 'الملاحظات', true),
    inc: rowList('income', 'incEdit', 'الدخل', true),
    fixed: rowList('fixed', 'editFixed', 'المصاريف الثابتة'),
    rec: rowList('recInc', 'recEdit', 'الدخل الثابت'),
    acc: { sel: '.item[data-act="accLog"]', done(rows) {
      const names = rows.map(r => r.dataset.id), rest = accNames().filter(n => !names.includes(n));
      S.pays = names.concat(rest); save(); toast('✅ اتحفظ ترتيب الحسابات'); render(); } },
    cat: { sel: '.item', ok: r => r.querySelector('[data-act="editCat"]') && r.closest('.acc-b'), done(rows) {
      const ids = rows.map(r => r.querySelector('[data-id]').dataset.id);
      S.cats = ids.map(id => S.cats.find(k => k.id === id)).filter(Boolean).concat(S.cats.filter(k => !ids.includes(k.id))); save(); toast('✅ اتحفظ ترتيب الأنواع'); render(); } },
    // مصاريف اليوم الواحد (تاب «اليومي»)
    exp: { sel: '.item', ok: r => tab === 'day' && r.querySelector('[data-act="editExpense"]') && r.closest('[data-fold="log"]'), done(rows) {
      permute('expenses', rows.map(r => r.querySelector('[data-act="editExpense"]').dataset.id), true); save(); toast('✅ اتحفظ ترتيب المصاريف'); } },
    quick: { sel: '.item', ok: r => r.querySelector('[data-act="delQuick"]'), done(rows) {
      const idx = rows.map(r => +r.querySelector('[data-id]').dataset.id);
      S.quick = idx.map(i => S.quick[i]).filter(Boolean); save(); toast('✅ اتحفظ ترتيب الأزرار'); A.manageQuick(); if (AD) adQuickPaint(); } }
  };
  function rowOf(t) {
    if (t.closest('input,select,textarea')) return null;
    const row = t.closest('.item'); if (!row) return null;
    for (const [name, L] of Object.entries(lists)) {
      if (name === 'acc' ? row.dataset.act === 'accLog' : (L.ok && L.ok(row))) {
        const par = row.parentNode, sibs = () => [...par.children].filter(c => c.matches(L.sel) && (!L.ok || L.ok(c)));
        if (sibs().length < 2) return null;
        return { el: row, sibs, done: () => L.done(sibs()) };
      }
    }
    return null;
  }
  window.adOrder = () => { // app.js بينادي دي بعد كل رسم لشاشة الإضافة
    const els = adItems(), saved = lay().order.addscr; if (!Array.isArray(saved) || els.length < 2) return;
    const pos = e => { const i = saved.indexOf(e.id); return i < 0 ? 99 : i; }, par = els[0].parentNode;
    els.slice().sort((a, b) => pos(a) - pos(b)).forEach(e => par.appendChild(e));
  };
  const cardOf = t => {
    if (!t.closest || t.closest('input,select,textarea')) return null;
    const ac = t.closest('#addscr .adin > .card[id]');
    if (ac) return adItems().length < 2 || AD.review ? null : { el: ac, sibs: adItems, done() { lay().order.addscr = adItems().map(e => e.id); save(); toast('✅ اتحفظ الترتيب'); } };
    const c = t.closest('#app > *'); if (!c || !c.matches(CARD) || items().length < 2) return null;
    const k = c.dataset.ent;
    if (k) {
      const sibs = () => items().filter(e => e.dataset.ent === k); if (sibs().length < 2) return null;
      return { el: c, sibs, done() { permute(k, sibs().map(e => e.dataset.id)); save(); toast(k === 'debts' ? '✅ اتحفظ ترتيب السداد' : '✅ اتحفظ الترتيب'); render(); } };
    }
    return { el: c, sibs: () => items().filter(e => !e.dataset.ent), done: saveOrder };
  };
  const dialogOpen = () => !!document.querySelector('dialog[open]');

  function down(e) {
    if (drag || (e.touches && e.touches.length > 1) || (e.button != null && e.button !== 0)) return;
    if (typeof LOCKED !== 'undefined' && LOCKED) return;
    const t = e.target, q = pt(e), y = q.clientY, x = q.clientX;
    if (t.closest && t.closest('.rg')) { const c = cardOf(t); if (c) { cancel(); begin(Object.assign(c, { y })); } return; }
    if (EDIT) return;
    const p = rowOf(t) || (dialogOpen() ? null : cardOf(t));
    if (!p) return;
    p.y = y; pend = { p, x, y };
    clearTimeout(timer); timer = setTimeout(() => { if (pend) { const s = pend.p; pend = null; begin(s); } }, HOLD);
  }
  function move(e) {
    if (drag) { e.preventDefault(); drag.last = pt(e).clientY; return; }
    if (pend) { const q = pt(e); if (Math.abs(q.clientY - pend.y) > SLOP || Math.abs(q.clientX - pend.x) > SLOP) cancel(); }
  }
  const up = () => { cancel(); end(); };
  document.addEventListener('touchstart', down, { passive: true });
  document.addEventListener('touchmove', move, { passive: false });
  document.addEventListener('touchend', up); document.addEventListener('touchcancel', up);
  document.addEventListener('mousedown', down); document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  document.addEventListener('contextmenu', e => { if ((pend || drag || Date.now() < swallow || EDIT) && e.target.closest && e.target.closest('#app,dialog,#addscr')) e.preventDefault(); });
  document.addEventListener('click', e => {
    const t = e.target;
    if (Date.now() < swallow || (EDIT && t.closest && t.closest('#app') && !t.closest('.rh,.rbar'))) { e.stopPropagation(); e.preventDefault(); }
  }, true);

  /* ---------- أوامر ---------- */
  Object.assign(A, {
    rEdit() { EDIT = EDIT ? null : tab; document.body.classList.toggle('redit', !!EDIT); const y = scrollY; render(); scrollTo(0, y); },
    rToggle(d) {
      const L = lay(), h = L.hide[tab] = (L.hide[tab] || []).slice();
      const i = h.indexOf(d.id); if (i >= 0) h.splice(i, 1); else h.push(d.id);
      save(); const y = scrollY; render(); scrollTo(0, y);
    },
    rReset() { askC('ترجّع الترتيب الأصلي ويظهر كل الكروت في الشاشة دي؟', () => { const L = lay(); delete L.order[tab]; delete L.hide[tab]; save(); render(); toast('رجع الترتيب الأصلي'); }, 'رجّع'); },
    rCfg() {
      const els = items(), ks = keys(els), f = $('#dform');
      const rows = els.map((el, i) => ({ k: ks[i], t: heading(el).replace(/\s+/g, ' ').trim().slice(0, 40) })).filter(r => r.t);
      f.innerHTML = '<h2 style="margin-top:0">⚙️ تخصيص الشاشة</h2><div class="mut" style="margin-bottom:6px">علّم على الكروت اللي عايز تشوفها. للترتيب استخدم «↕ ترتيب الكروت».</div>' +
        rows.map((r, i) => `<label style="display:flex;align-items:center;gap:10px;font-size:15px;color:var(--tx);padding:7px 0;margin:0"><input type="checkbox" data-k="${i}" style="width:20px;height:20px;flex:none" ${hidden(tab, r.k) ? '' : 'checked'}> ${esc(r.t)}</label>`).join('') +
        '<div class="row" style="margin-top:12px"><button class="btn" style="flex:1">حفظ</button><button type="button" class="btn sec" id="dcancel">إلغاء</button></div>';
      f.onsubmit = e => { e.preventDefault(); const L = lay(), off = new Set((L.hide[tab] || []).filter(k => !rows.some(r => r.k === k)));
        rows.forEach((r, i) => { if (!f.querySelector(`[data-k="${i}"]`).checked) off.add(r.k); });
        L.hide[tab] = [...off]; save(); $('#dlg').close(); render(); };
      $('#dcancel').onclick = () => $('#dlg').close(); $('#dlg').showModal();
    }
  });

  const oldCfg = A.homeCfg;
  if (oldCfg) A.homeCfg = function () {
    oldCfg.apply(this, arguments);
    const row = document.querySelector('#dform .row:last-child'); if (!row) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sec sm'; b.textContent = '↺ الترتيب الأصلي';
    b.onclick = () => { delete lay().order.home; delete lay().hide.home; save(); $('#dlg').close(); render(); toast('رجع الترتيب الأصلي للرئيسية'); };
    row.appendChild(b);
  };

  const st = document.createElement('style');
  st.textContent = '#app>*,.addscr .card{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}#app input,#app textarea,.addscr input,.addscr textarea,.addscr pre{-webkit-user-select:text;user-select:text}.rdrag{position:relative;z-index:30;box-shadow:0 12px 32px rgba(0,0,0,.28);opacity:.97;outline:2px solid var(--pri)}body.rdon{touch-action:none;overscroll-behavior:none}' +
    '.rbar{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:4px 0 16px}.rbar.edit{position:sticky;bottom:calc(72px + env(safe-area-inset-bottom,0px));z-index:25;background:var(--card);border:1px solid var(--bd);border-radius:16px;padding:8px;box-shadow:0 6px 20px rgba(0,0,0,.18)}' +
    '.redit #app>.card,.redit #app>.call,.redit #app>details,.redit #app>section{outline:2px dashed var(--bd)}.rh{display:flex;align-items:center;gap:8px;margin:-4px -4px 10px;padding:4px 6px 4px 10px;background:rgba(15,118,110,.1);border-radius:10px;font-size:14px}.rg{flex:1;touch-action:none;cursor:grab;padding:10px 6px;font-weight:bold;color:var(--pri)}.rhid{opacity:.5}';
  document.head.appendChild(st);
  render();
})();
