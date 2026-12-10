/* زرار الرجوع في الموبايل: بيقفل آخر حاجة مفتوحة بدل ما يخرج من التطبيق.
 * كل «طبقة» مفتوحة ليها خطوة في سجل المتصفح، ولما مفيش حاجة مفتوحة الرجوع بيشتغل عادي (خروج). */
(() => {
  const welcome = () => { const w = document.getElementById('welcome'); return w && !w.hidden; };

  // الطبقات المفتوحة من تحت لفوق، وكل واحدة معاها طريقة قفلها
  function layers() {
    const out = [], dlg = document.getElementById('dlg');
    if (!welcome() && !LOCKED && !pinOpen) {
      const goHome = () => { tab = 'home'; editId = null; selCat = null; openItem = null; render(); scrollTo(0, 0); };
      if (tab === 'more') {
        if (back.tab !== 'home' && back.tab !== 'more') out.push(() => { back = { tab: 'home', y: 0 }; goHome(); });
        out.push(() => toggleMore());
        if (calcPage) out.push(() => A.cpBack());
        else if (openDD) out.push(() => { openDD = null; render(); });
      } else {
        if (tab !== 'home') out.push(goHome);
        if (openItem) out.push(() => { openItem = null; render(); });
      }
      if (AD) {
        out.push(() => closeAdd());
        if (AD.review) out.push(() => A.adRvBack());
        else if (REC) out.push(() => { recCancel(); adPaint(); });
      }
      document.querySelectorAll('details.menu[open]').forEach(m => out.push(() => { m.open = false; }));
    }
    if (dlg.open) out.push(() => dlg.close());
    return out;
  }

  const depth = () => (history.state && history.state.mz) || 0;
  let trimming = false, timer = 0;

  // نخلي عدد الخطوات في السجل = عدد الحاجات المفتوحة
  function sync() {
    if (trimming) return;
    const want = layers().length, have = depth();
    if (want > have) for (let i = have + 1; i <= want; i++) history.pushState({ mz: i }, '');
    else if (want < have) { trimming = true; history.go(want - have); } // اتقفلت من زرار جوه التطبيق
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(sync, 30); };

  addEventListener('popstate', () => {
    if (trimming) { trimming = false; later(); return; }
    const target = depth();
    let open = layers();
    if (!open.length && target > 0) { history.back(); return; } // خطوة قديمة (مثلاً بعد تحديث الصفحة)
    while (open.length > target) {
      open[open.length - 1]();
      const next = layers();
      if (next.length >= open.length) break;
      open = next;
    }
    later();
  });

  // لازم الخطوة تتسجل وقت ضغطة المستخدم، وإلا Chrome بيتخطاها
  document.addEventListener('click', () => setTimeout(sync, 0));
  document.getElementById('dlg').addEventListener('close', later);
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden', 'class'] });
})();
