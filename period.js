/* v2.13: «الشهر» في التطبيق = فترة بتبدأ من يوم انت تختاره (S.mStart من 1 لـ 28، والعادي 1).
 * الملف ده بيتحمّل قبل app.js، وكل الدوال هنا بتشتغل وقت النداء بس (بتستخدم pad / addM / addD / S من app.js).
 *
 * التسمية: لو البداية بعد يوم 15 (مرتب يوم 25 ديسمبر) الفترة اسمها الشهر اللي بعده (يناير)، لأن أغلب أيامها فيه.
 *          لو البداية يوم 15 أو قبله، الفترة اسمها الشهر اللي بدأت فيه.
 * القاعدة لأي كود جديد: ممنوع date.slice(0,7) لحساب شهر المصاريف. استخدم mOf(date).
 * الاستثناء: الجمعيات والكروت وتقويم الفلوس بتمشي بالشهر العادي، فبتستخدم calMonth().
 */
'use strict';
const msDay = s => { const d = Math.round(+(s || S).mStart || 1); return d >= 2 && d <= 28 ? d : 1; };
// أول يوم وآخر يوم وعدد أيام الفترة m (YYYY-MM)
const mFirst = (m, D) => { D = D || msDay(); return D === 1 ? m + '-01' : (D > 15 ? addM(m, -1) : m) + '-' + pad(D); };
const mLast = (m, D) => addD(mFirst(addM(m, 1), D), -1);
const mLen = m => daysBetween(mFirst(m), mLast(m)) + 1;
const mDates = m => { const out = [], z = mLast(m); for (let d = mFirst(m); d <= z; d = addD(d, 1)) out.push(d); return out; };
// الفترة اللي اليوم ده فيها
const mOf = (date, D) => {
  D = D || msDay(); const c = String(date || '').slice(0, 7); if (D === 1 || c.length < 7) return c;
  const late = +date.slice(8, 10) >= D; return D > 15 ? (late ? addM(c, 1) : c) : (late ? c : addM(c, -1));
};
// تاريخ «يوم d» جوه الفترة m (يوم 31 في شهر قصير = آخر يوم فيه)
const mDay = (m, d, D) => {
  D = D || msDay(); d = Math.max(1, +d || 1); let c = mFirst(m, D).slice(0, 7); if (d < D) c = addM(c, 1);
  return c + '-' + pad(Math.min(d, new Date(+c.slice(0, 4), +c.slice(5), 0).getDate()));
};
// كام يوم عدّى من الفترة لحد النهاردة (0 لو لسه ما بدأتش، وعددها كله لو خلصت)
const mPassed = m => { const t = todayStr(); return mLast(m) < t ? mLen(m) : mFirst(m) > t ? 0 : daysBetween(mFirst(m), t) + 1; };
const mRange = m => msDay() === 1 ? '' : shortD(mFirst(m)) + ' – ' + shortD(mLast(m));
const calMonth = () => todayStr().slice(0, 7);
const incM = x => x.date ? mOf(x.date) : x.month;
// الفترة الحالية: محسوبة كل مرة، فبتتغير لوحدها لو الشهر قلب والتطبيق مفتوح
Object.defineProperty(window, 'CURM', { get: () => mOf(todayStr()) });

/* ---------- ميزانية النوع مع الترحيل ----------
 * k.limit = الميزانية الشهرية. k.roll = {from, base}: الفاضل بيترحّل من شهر from، و base = المترحّل ليه من قبله.
 * اللي بيترحّل هو الفاضل بس؛ لو عدّيت الميزانية الشهر الجاي بيبدأ من غير خصم. */
let ROLLMEMO = null;
function catSpent() { // {شهر: {نوع: مجموع}} — مرة واحدة لكل رسم
  if (ROLLMEMO) return ROLLMEMO;
  const o = {}; S.expenses.forEach(e => { const m = mOf(e.date), x = o[m] || (o[m] = {}); x[e.cat] = (x[e.cat] || 0) + e.amount; });
  return o;
}
function carryOf(k, m) {
  const r = k.roll; if (!r || !r.from || !(k.limit > 0) || m < r.from) return 0;
  let c = +r.base || 0, sp = m > r.from ? catSpent() : null;
  for (let x = r.from; x < m; x = addM(x, 1)) c = Math.max(0, k.limit + c - ((sp[x] || {})[k.id] || 0));
  return Math.round(c * 100) / 100;
}
const limOf = (k, m) => k.limit > 0 ? k.limit + carryOf(k, m || M) : 0;
// تغيير الميزانية: اللي اترحّل لحد دلوقتي بيثبت الأول، عشان الرقم الجديد ما يغيّرش الشهور اللي فاتت
function setCatLimit(k, v, roll) {
  const on = roll === undefined ? !!k.roll : !!roll; v = Math.max(0, +v || 0);
  if (v !== (+k.limit || 0) || on !== !!k.roll) {
    const base = carryOf(k, CURM);
    if (on) k.roll = { from: CURM, base: k.roll ? base : 0 }; else delete k.roll;
  }
  k.limit = v;
}
// تغيير يوم بداية الشهر: مواعيد الثابت بتتنقل بتواريخها الفعلية، فمفيش حاجة تتسجل مرتين أو تضيع
function setMonthStart(D) {
  const old = msDay(); D = Math.round(+D || 1); D = D >= 2 && D <= 28 ? D : 1; if (D === old) return;
  const mv = (m, day) => m ? mOf(mDay(m, day, old), D) : m;
  S.fixed.concat(S.recInc || []).forEach(f => {
    ['start', 'end', 'autoFrom'].forEach(k => { if (f[k]) f[k] = mv(f[k], f.day); });
    if (Array.isArray(f.autoDone)) f.autoDone = f.autoDone.map(m => mv(m, f.day));
  });
  const base = S.cats.map(k => k.roll ? carryOf(k, CURM) : 0), cur = M === CURM;
  S.mStart = D;
  S.cats.forEach((k, i) => { if (k.roll) k.roll = { from: CURM, base: base[i] }; });
  S.income.forEach(x => { x.month = incM(x); });
  if (cur) M = CURM;
}
