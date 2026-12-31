/* v2.13: تاب «ملاحظات» — اكتب أي حاجة، وكل ملاحظة محفوظة بتاريخها.
 * S.notes=[{id,date,text,ts}]. جوه البيانات نفسها، فبتدخل في التشفير والنسخة الاحتياطية والدمج.
 */
(() => {
  const list = () => (Array.isArray(S.notes) ? S.notes : (S.notes = []));
  // اللي بيتكتب ولسه ما اتحفظش بيفضل موجود لو الشاشة اترسمت تاني
  let draft = { text: '', date: '' }, edit = null, q = '';
  // «إخفاء المبالغ» بيخفي الأرقام اللي جوه الملاحظات كمان
  const show = t => esc(HIDEAMT ? t.replace(/[\d٠-٩][\d٠-٩.,٫،]*/g, '•••') : t).replace(/\n/g, '<br>');
  const row = n => `<div class="item nrow"><span class="ntx" dir="auto">${show(n.text)}</span><span class="row"><button class="btn sec sm" data-act="noteEdit" data-id="${esc(n.id)}" aria-label="تعديل الملاحظة">✎</button><button class="btn bad sm" data-act="noteDel" data-id="${esc(n.id)}" aria-label="حذف الملاحظة">✕</button></span></div>`;
  const head = d => (d === todayStr() ? 'النهاردة — ' : d === addD(todayStr(), -1) ? 'امبارح — ' : '') + dayName(d) + ' ' + shortD(d) + ' ' + d.slice(0, 4);
  function results() {
    // جوه اليوم الواحد: آخر القايمة فوق، والسحب بيبدّل الأماكن (reorder.js)
    const w = normAr(q).trim(), l = list().slice().reverse().filter(n => !w || normAr(n.text).includes(w)).sort((a, b) => b.date.localeCompare(a.date));
    if (!l.length) return empty(w ? 'مفيش ملاحظة فيها الكلام ده.' : 'لسه مفيش ملاحظات. اكتب مثلاً: «في البيت 2000 وأنا معايا 500».');
    const by = new Map(); l.forEach(n => { if (!by.has(n.date)) by.set(n.date, []); by.get(n.date).push(n); });
    return [...by].map(([d, ns]) => `<div class="card"><h3>📅 ${head(d)}</h3>${ns.map(row).join('')}</div>`).join('');
  }
  window.viewNotes = () => `<div class="card" id="ncomp"><h3>${edit ? '✎ تعديل الملاحظة' : '🗒️ ملاحظة جديدة'}</h3>
    <textarea id="nText" rows="4" dir="auto" placeholder="اكتب اللي انت عايزه…" aria-label="نص الملاحظة">${esc(draft.text)}</textarea>
    <label for="nDate">التاريخ</label><input id="nDate" type="date" value="${esc(draft.date || todayStr())}">
    <div class="row" style="margin-top:12px"><button class="btn" style="flex:1" data-act="noteSave">${edit ? 'حفظ التعديل' : 'حفظ'}</button>${edit ? '<button class="btn sec" data-act="noteCancel">إلغاء</button>' : ''}</div></div>
    ${list().length > 3 || q ? `<input id="nSearch" type="search" class="msearch" placeholder="🔎 دوّر في الملاحظات" aria-label="بحث في الملاحظات" value="${esc(q)}">` : ''}
    <div id="nlist">${results()}</div>`;
  const reset = () => { draft = { text: '', date: '' }; edit = null; };
  Object.assign(A, {
    noteSave() {
      const text = draft.text.trim(), date = draft.date || todayStr(); if (!text) { toast('اكتب الملاحظة الأول'); const t = $('#nText'); if (t) t.focus(); return; }
      const n = edit && list().find(x => x.id === edit);
      if (n) Object.assign(n, { text, date }); else list().push({ id: uid(), date, text, ts: Date.now() });
      const was = !!n; reset(); save(); render(); toast(was ? '✅ اتعدّلت' : '🗒️ اتحفظت بتاريخ ' + shortD(date));
    },
    noteEdit(d) { const n = list().find(x => x.id === d.id); if (!n) return; edit = n.id; draft = { text: n.text, date: n.date }; tab = 'notes'; render(); scrollTo(0, 0); const t = $('#nText'); if (t) t.focus(); },
    noteCancel() { reset(); render(); },
    noteDel(d) {
      const i = list().findIndex(x => x.id === d.id); if (i < 0) return; const n = S.notes[i];
      S.notes.splice(i, 1); if (edit === n.id) reset(); save(); render();
      undoLater('اتمسحت الملاحظة', () => { list().splice(Math.min(i, S.notes.length), 0, n); });
    }
  });
  document.addEventListener('input', e => {
    const t = e.target; if (t.id === 'nText') draft.text = t.value; else if (t.id === 'nDate') draft.date = t.value;
    else if (t.id === 'nSearch') { q = t.value; $('#nlist').innerHTML = results(); }
  });
  // ملاحظات اليوم بتظهر في تاب «اليومي» كمان
  const oldDay = window.viewDay;
  window.viewDay = function () {
    const h = oldDay.apply(this, arguments), d = D || todayStr(), l = list().filter(n => n.date === d).reverse();
    return l.length ? h.replace('<button type="button" class="fab', x => `<div class="card" id="dnotes"><h3>🗒️ ملاحظات اليوم</h3>${l.map(row).join('')}</div>` + x) : h;
  };
  const st = document.createElement('style');
  st.textContent = '#nText{width:100%;font:inherit;padding:10px;border:1px solid var(--bd);border-radius:12px;background:var(--bg);color:var(--tx);resize:vertical}.nrow{align-items:flex-start}.ntx{white-space:normal;overflow-wrap:anywhere;line-height:1.8;flex:1;min-width:0}.mrng{display:block;font-size:10px;font-weight:normal;opacity:.85}.split .rv{border:1px solid var(--bd);border-radius:12px;padding:8px;margin-bottom:8px}.split .rvl{display:flex;gap:6px;margin-bottom:6px;align-items:center}.split .rvl>*{min-width:0}.split .rvl input,.split .rvl select{flex:1}.split .rvA{max-width:110px;flex:none!important}';
  document.head.appendChild(st);
  render();
})();
