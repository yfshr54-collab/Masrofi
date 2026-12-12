/* إعادة ترتيب الكروت بالضغطة المطولة والسحب (كل الشاشات). الترتيب بيتحفظ لكل شاشة في UI.order */
(() => {
  const SEL = ':scope > .card, :scope > .call, :scope > details, :scope > section';
  const HOLD = 450, SLOP = 9;
  const items = () => [...document.querySelectorAll('#app')].flatMap(a => [...a.querySelectorAll(SEL)]);
  const keys = els => { const seen = {}; return els.map((el, i) => {
    const t = ((el.id || (el.querySelector('h3,summary,b') || {}).textContent || '') + '').replace(/[\d\s,.:%−+]+/g, '').slice(0, 24) || ('#' + i);
    const k = (el.id ? 'id:' : el.tagName[0] + ':') + t; seen[k] = (seen[k] || 0) + 1; return seen[k] > 1 ? k + '~' + seen[k] : k; }); };
  const order = () => (UI.order && typeof UI.order === 'object') ? UI.order : (UI.order = {});

  // تطبيق الترتيب المحفوظ: الكروت المعروفة بتتوزع على أماكنها بالترتيب المحفوظ، والجديدة بتفضل مكانها
  function apply() {
    const els = items(), saved = order()[tab]; if (!saved || !saved.length || els.length < 2) return;
    const ks = keys(els), known = els.map((e, i) => i).filter(i => saved.includes(ks[i]));
    const sorted = known.slice().sort((a, b) => saved.indexOf(ks[a]) - saved.indexOf(ks[b]));
    const slots = known.map(i => els[i]), parent = els[0].parentNode;
    const before = els.map(e => e.nextSibling);
    const out = els.slice(); known.forEach((pos, n) => { out[pos] = els[sorted[n]]; });
    if (out.every((e, i) => e === els[i])) return;
    const anchor = els[els.length - 1].nextSibling;
    out.forEach(e => parent.insertBefore(e, anchor));
  }
  const save = () => { const els = items(); order()[tab] = keys(els); saveUI(); };

  const oldRender = window.render;
  window.render = function () { const r = oldRender.apply(this, arguments); try { apply(); } catch (e) {} return r; };

  /* ---------- السحب ---------- */
  let timer = 0, drag = null, pend = null, swallow = 0;
  const fy = e => (e.touches && e.touches[0] ? e.touches[0] : e.changedTouches && e.changedTouches[0] ? e.changedTouches[0] : e).clientY;
  const cancel = () => { clearTimeout(timer); timer = 0; pend = null; };

  function begin(el, y) {
    const r = el.getBoundingClientRect();
    drag = { el, y, last: y, ty: 0, top0: r.top, raf: 0 };
    el.classList.add('rdrag'); document.body.classList.add('rdon');
    try { getSelection().removeAllRanges(); } catch (e) {}
    try { navigator.vibrate && navigator.vibrate(18); } catch (e) {}
    drag.raf = requestAnimationFrame(tick);
  }
  function tick() {
    const d = drag; if (!d) return;
    const H = innerHeight;
    if (d.last < 90) scrollBy(0, -12); else if (d.last > H - 110) scrollBy(0, 12);
    place(d); d.raf = requestAnimationFrame(tick);
  }
  function place(d) {
    const el = d.el, sibs = items().filter(s => s !== el);
    let r = el.getBoundingClientRect(), nat = r.top - d.ty;
    const want = d.top0 + (d.last - d.y) + 0;           // الأعلى المطلوب (بإحداثيات الشاشة)
    const mid = want + r.height / 2;
    const before = new Map(sibs.map(s => [s, s.getBoundingClientRect().top]));
    let moved = false;
    for (const s of sibs) {
      const b = s.getBoundingClientRect(), c = b.top + b.height / 2;
      const after = s.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING; // el بعد s
      if (after && mid < c) { s.parentNode.insertBefore(el, s); moved = true; break; }
      if (!after && mid > c) { s.parentNode.insertBefore(el, s.nextSibling); moved = true; break; }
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
    const el = d.el; el.style.transition = 'transform .15s'; 
    el.style.transform = '';
    setTimeout(() => { el.style.transition = ''; el.classList.remove('rdrag'); }, 160);
    document.body.classList.remove('rdon');
    swallow = Date.now() + 400;
    save(); toast('✅ اتحفظ الترتيب');
  }

  const cardOf = t => { const a = document.getElementById('app'); if (!a || !t.closest) return null; if (t.closest('input,select,textarea,button,a,[data-act],dialog,.addscr')) { const c = t.closest('#app > *'); if (!c || t.closest('input,select,textarea')) return null; } const c = t.closest('#app > *'); return c && c.matches('.card,.call,details,section') ? c : null; };
  const ready = () => !(typeof LOCKED !== 'undefined' && LOCKED) && !document.querySelector('dialog[open]') && !document.getElementById('addscr') && document.getElementById('app').children.length > 1;

  function down(e) {
    if (drag || (e.touches && e.touches.length > 1) || (e.button != null && e.button !== 0)) return;
    const el = cardOf(e.target); if (!el || !ready() || items().length < 2) return;
    const y = fy(e), x = (e.touches ? e.touches[0] : e).clientX; pend = { el, y, x };
    clearTimeout(timer); timer = setTimeout(() => { if (pend) { const p = pend; pend = null; begin(p.el, p.y); } }, HOLD);
  }
  function move(e) {
    if (drag) { e.preventDefault(); drag.last = fy(e); return; }
    if (pend) { const x = (e.touches ? e.touches[0] : e).clientX; if (Math.abs(fy(e) - pend.y) > SLOP || Math.abs(x - pend.x) > SLOP) cancel(); }
  }
  const up = () => { cancel(); end(); };
  document.addEventListener('touchstart', down, { passive: true });
  document.addEventListener('touchmove', move, { passive: false });
  document.addEventListener('touchend', up); document.addEventListener('touchcancel', up);
  document.addEventListener('mousedown', down); document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  document.addEventListener('contextmenu', e => { if ((pend || drag || Date.now() < swallow) && cardOf(e.target)) e.preventDefault(); });
  // بعد السحب: الضغطة اللي بتيجي مع رفع الإصبع ما تفتحش حاجة
  document.addEventListener('click', e => { if (Date.now() < swallow) { e.stopPropagation(); e.preventDefault(); } }, true);

  const st = document.createElement('style');
  st.textContent = '#app>*{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}#app input,#app textarea{-webkit-user-select:text;user-select:text}.rdrag{position:relative;z-index:30;box-shadow:0 12px 32px rgba(0,0,0,.28);transform-origin:center;opacity:.97;outline:2px solid var(--pri)}body.rdon{touch-action:none;overscroll-behavior:none}';
  document.head.appendChild(st);

  // إعادة الترتيب الأصلي من «تخصيص الرئيسية»
  const oldCfg = A.homeCfg;
  if (oldCfg) A.homeCfg = function () {
    oldCfg.apply(this, arguments);
    const row = document.querySelector('#dform .row:last-child'); if (!row) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sec sm'; b.textContent = '↺ الترتيب الأصلي';
    b.onclick = () => { UI.order = {}; saveUI(); document.getElementById('dlg').close(); render(); toast('رجع الترتيب الأصلي لكل الشاشات'); };
    row.appendChild(b);
  };
  render();
})();
