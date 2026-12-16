/* قسم «🆕 التحديثات»: سجل كل الإصدارات + نقط على اللي ما اتقراش + إشعار بعد التحديث */
(() => {
  const KEY = 'masrofi_logseen', RUN = 'masrofi_logrun';
  const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let seen = get(KEY);
  // أول مرة: كل اللي قبل أحدث إصدار يتعتبر مقروء، وأحدث إصدار بس هو الجديد
  if (!Array.isArray(seen)) { seen = CHANGELOG.slice(1).map(e => e.v); put(KEY, seen); }
  const open = new Set();
  const unread = () => CHANGELOG.filter(e => !seen.includes(e.v));
  window.logUnread = () => unread().length;

  // نقطة «المزيد»: تحديث متاح أو سجل لسه ما اتقراش
  const oldBadge = window.updBadge;
  window.updBadge = function () { return !!((oldBadge && oldBadge.apply(this, arguments)) || unread().length); };

  const sec = (t, a) => a.length ? `<div style="margin-top:6px"><b>${t}</b><ul style="margin:4px 0 0;padding-inline-start:18px">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  const dot = '<i class="updot inl" aria-label="لم يُقرأ"></i>';
  function card() {
    const un = unread().length;
    const rows = CHANGELOG.map(e => {
      const op = open.has(e.v), nw = !seen.includes(e.v);
      return `<div style="border-top:1px solid var(--bd);padding:8px 0"><button type="button" class="btn sec sm" style="width:100%;justify-content:space-between;display:flex" data-act="wnTog" data-id="${e.v}" aria-expanded="${op}"><span><b dir="ltr">${e.v}</b> <span class="mut">${e.d}</span>${nw ? ' ' + dot + ' <span class="mut">جديد</span>' : ''}</span><span>${op ? '▴' : '▾'}</span></button>${op ? `<div style="padding:6px 4px">${sec('✨ مميزات جديدة', e.new)}${sec('🔧 تحسينات', e.better)}${sec('🐞 إصلاحات', e.fixed)}${e.new.length + e.better.length + e.fixed.length ? '' : '<div class="mut">—</div>'}</div>` : ''}</div>`;
    }).join('');
    return `<div class="card"><h3>🆕 سجل الإصدارات${un ? ' ' + dot : ''}</h3><div class="mut" style="margin-bottom:6px">سجل كل إصدار واتضاف إيه فيه. اضغط على أي إصدار تشوف تفاصيله.</div>${rows}</div>`;
  }
  const oldCards = window.viewMoreCards;
  window.viewMoreCards = function () { return card() + oldCards.apply(this, arguments); };
  A.wnTog = d => {
    if (open.has(d.id)) open.delete(d.id); else { open.add(d.id); if (!seen.includes(d.id)) { seen = seen.concat(d.id); put(KEY, seen); } }
    const y = scrollY; render(); scrollTo(0, y);
  };

  // إشعار داخل التطبيق بعد التحديث (مرة واحدة لكل إصدار)
  function announce() {
    if (LOCKED || LOADING) { setTimeout(announce, 1500); return; }
    const top = CHANGELOG[0].v, last = get(RUN);
    if (last === top) return;
    put(RUN, top);
    if (seen.includes(top)) return;
    let el = document.getElementById('toastu'); if (!el) { el = document.createElement('div'); el.id = 'toastu'; document.body.appendChild(el); }
    el.innerHTML = '<span></span><button type="button">شوف الجديد</button>';
    el.firstChild.textContent = '🆕 اتحدّث التطبيق لـ ' + top;
    el.classList.add('show');
    el.querySelector('button').onclick = () => { el.classList.remove('show'); tab = 'more'; calcPage = false; openDD = 'm_سجلالإصدارات'; A.wnTog({ id: top }); scrollTo(0, 0); };
    setTimeout(() => el.classList.remove('show'), 9000);
  }
  setTimeout(announce, 1800);
  render();
})();
