/* وضع الخصوصية: المبالغ مخفية دايماً أول ما التطبيق يفتح. العين بتظهرها للجلسة دي بس. */
(() => {
  HIDEAMT = true;
  try { localStorage.removeItem('masrofi_hide'); } catch (e) {}
  // بنعيد الإخفاء لو التطبيق غاب في الخلفية أكتر من دقيقة (فتحه من قايمة التطبيقات = فتح جديد)
  const AWAY = 60000; let left = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { left = Date.now(); return; }
    if (left && Date.now() - left > AWAY && !HIDEAMT) { HIDEAMT = true; render(); }
    left = 0;
  });
  // الإخفاء مش بيتخزّن: نمسح أي تخزين قديم لو اتعمل من نسخة قبلها
  const old = A.hideAmt;
  A.hideAmt = function () { const r = old.apply(this, arguments); try { localStorage.removeItem('masrofi_hide'); } catch (e) {} return r; };
  render();
})();
