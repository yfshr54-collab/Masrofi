/* وضع الخصوصية: حالة المبالغ عند فتح التطبيق بتتحدد من إعداد في «المزيد ← 👁️ عرض المبالغ»:
 *  - «إظهار المبالغ تلقائيًا عند فتح التطبيق» مفعّل  ← المبالغ ظاهرة أول ما يفتح.
 *  - مش مفعّل (الافتراضي)                          ← المبالغ مخفية «•••» أول ما يفتح.
 * زرار العين فوق بيظهر/يخفي يدويًا للجلسة دي بس. الإعداد نفسه محفوظ في localStorage.
 */
(() => {
  const SHOWKEY = 'masrofi_show_on_open';
  const showOnOpen = () => { try { return localStorage.getItem(SHOWKEY) === '1'; } catch (e) { return false; } };
  const applyOpen = () => { HIDEAMT = !showOnOpen(); };
  applyOpen();
  try { localStorage.removeItem('masrofi_hide'); } catch (e) {}

  // التطبيق لو غاب في الخلفية أكتر من دقيقة، رجوعه بيتحسب فتح جديد: نرجّع وضع الإعداد
  const AWAY = 60000; let left = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { left = Date.now(); return; }
    if (left && Date.now() - left > AWAY) { const was = HIDEAMT; applyOpen(); if (was !== HIDEAMT) render(); }
    left = 0;
  });
  // العين: يدوي للجلسة بس (ما بيتخزنش)
  const old = A.hideAmt;
  A.hideAmt = function () { const r = old.apply(this, arguments); try { localStorage.removeItem('masrofi_hide'); } catch (e) {} return r; };

  // كارت الإعداد في «المزيد»
  function amountsCard() {
    const on = showOnOpen();
    return `<div class="card"><h3>👁️ عرض المبالغ</h3>
      <label class="row" style="gap:10px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="showOnOpen" ${on ? 'checked' : ''} style="width:auto;margin-top:3px"><span><b>إظهار المبالغ تلقائيًا عند فتح التطبيق</b><br><span class="mut" style="font-size:12.5px">${on
        ? '✅ مفعّل: المبالغ والأرصدة والمعاملات بتظهر عادي أول ما تفتح التطبيق.'
        : '🙈 مش مفعّل: كل المبالغ بتبقى مخفية «•••» أول ما تفتح التطبيق.'}</span></span></label>
      <div class="mut" style="margin-top:8px;font-size:12.5px">في الحالتين تقدر تظهر أو تخفي المبالغ في أي وقت من زرار العين 👁️ اللي جنب الشهر فوق. ده بيغيّر العرض لحد ما تقفل التطبيق (أو يغيب في الخلفية أكتر من دقيقة)، والإعداد هنا هو اللي بيتطبق كل مرة تفتح.<br>دلوقتي: <b>${HIDEAMT ? '🙈 مخفية' : '👁️ ظاهرة'}</b></div></div>`;
  }
  const oldCards = window.viewMoreCards;
  window.viewMoreCards = function () { return oldCards.apply(this, arguments) + amountsCard(); };

  document.addEventListener('change', e => {
    const t = e.target; if (!t || t.id !== 'showOnOpen') return;
    const want = t.checked;
    const apply = () => {
      try { localStorage.setItem(SHOWKEY, want ? '1' : '0'); } catch (x) {}
      HIDEAMT = !want; render();
      toast(want ? '👁️ المبالغ هتظهر تلقائيًا عند فتح التطبيق' : '🙈 المبالغ هتبقى مخفية تلقائيًا عند فتح التطبيق');
    };
    // الإظهار التلقائي بيقلّل الحماية: بيطلب البصمة (أو الـ PIN) لو «بصمة للعمليات الحساسة» مفعّلة
    if (want) { t.checked = false; (window.bioGuard || (f => f()))(apply); }
    else apply();
  });

  render();
})();
