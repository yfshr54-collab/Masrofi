/* سحب صف المصروف: يمين = تعديل، شمال = مسح (مع «تراجع») */
(() => {
  const TH = 85, EDGE = 28;
  let s = null, swallow = 0;
  const rowOf = t => { const r = t.closest && t.closest('#app .item'); return r && r.querySelector('[data-act="editExpense"]') ? r : null; };
  const lockedUI = () => document.querySelector('dialog[open]') || document.getElementById('addscr') || document.body.classList.contains('redit') || document.body.classList.contains('rdon');
  const pt = e => (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);

  function undo(msg, fn) {
    let el = document.getElementById('toastu'); if (!el) { el = document.createElement('div'); el.id = 'toastu'; document.body.appendChild(el); }
    el.innerHTML = '<span></span><button type="button">تراجع</button>'; el.firstChild.textContent = msg; el.classList.add('show');
    el.querySelector('button').onclick = () => { fn(); el.classList.remove('show'); toast('اتلغى ✅'); };
    clearTimeout(undo.t); undo.t = setTimeout(() => el.classList.remove('show'), 7000);
  }
  function remove(id) {
    const i = S.expenses.findIndex(x => x.id === id); if (i < 0) return;
    const x = S.expenses[i]; S.expenses.splice(i, 1); save(); render();
    undo('اتمسح ' + fmt2(x.amount), () => { S.expenses.splice(Math.min(i, S.expenses.length), 0, x); save(); render(); });
  }
  document.addEventListener('touchstart', e => {
    s = null; if (e.touches.length > 1 || lockedUI()) return;
    const r = rowOf(e.target), q = pt(e); if (!r || e.target.closest('input,select,textarea')) return;
    if (q.clientX < EDGE || q.clientX > innerWidth - EDGE) return;
    s = { r, x: q.clientX, y: q.clientY, dx: 0, mode: null };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!s) return; const q = pt(e), dx = q.clientX - s.x, dy = q.clientY - s.y;
    if (!s.mode) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      s.mode = Math.abs(dx) > Math.abs(dy) * 1.5 ? 'h' : 'v';
      if (s.mode === 'h') { s.r.style.touchAction = 'pan-y'; s.r.style.transition = 'none'; s.r.style.position = 'relative'; }
    }
    if (s.mode !== 'h') return;
    e.preventDefault(); s.dx = dx;
    s.r.style.transform = `translateX(${dx}px)`;
    s.r.style.background = dx > 0 ? 'rgba(15,118,110,.16)' : 'rgba(220,38,38,.16)';
    s.r.dataset.sw = Math.abs(dx) >= TH ? (dx > 0 ? '✎ تعديل' : '🗑 مسح') : '';
  }, { passive: false });
  const fin = () => {
    if (!s) return; const { r, dx, mode } = s; s = null; if (mode !== 'h') return;
    swallow = Date.now() + 350;
    r.style.transition = 'transform .18s,background .18s'; r.style.transform = ''; r.style.background = ''; delete r.dataset.sw;
    const id = r.querySelector('[data-act="editExpense"]').dataset.id;
    if (Math.abs(dx) < TH) return;
    try { navigator.vibrate && navigator.vibrate(12); } catch (e) {}
    if (dx > 0) A.editExpense({ id }); else remove(id);
  };
  document.addEventListener('touchend', fin); document.addEventListener('touchcancel', () => { if (s && s.mode === 'h') { s.r.style.transform = ''; s.r.style.background = ''; } s = null; });
  document.addEventListener('click', e => { if (Date.now() < swallow) { e.stopPropagation(); e.preventDefault(); } }, true);
  const st = document.createElement('style');
  st.textContent = '#app .item:has([data-act="editExpense"]){touch-action:pan-y}#app .item[data-sw]::after{content:attr(data-sw);position:absolute;inset-block:0;inset-inline-end:12px;display:flex;align-items:center;font-weight:bold;font-size:14px;pointer-events:none}';
  document.head.appendChild(st);
})();
