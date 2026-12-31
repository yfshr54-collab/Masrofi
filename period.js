/* v2.13: «الشهر» في التطبيق = فترة بتبدأ من يوم انت تختاره (S.mStart من 1 لـ 28، والعادي 1).
 * الملف ده بيتحمّل قبل app.js، وكل الدوال هنا بتشتغل وقت النداء بس (بتستخدم pad / addM / addD / S من app.js).
 *
 * التسمية: لو البداية بعد يوم 15 (مرتب يوم 25 ديسمبر) الفترة اسمها الشهر اللي بعده (يناير)، لأن أغلب أيامها فيه.
 *          لو البداية يوم 15 أو قبله، الفترة اسمها الشهر اللي بدأت فيه.
 * القاعدة لأي كود جديد: ممنوع date.slice(0,7) لحساب شهر المصاريف. استخدم mOf(date).
 * الاستثناء: ميعاد دفع الجمعيات والكروت وتقويم الفلوس بتمشي بالشهر العادي، فبتستخدم calMonth().
 */
'use strict';
const msDay = s => { const d = Math.round(+(s || S).mStart || 1); return d >= 2 && d <= 28 ? d : 1; };
/* ---------- الشهر بيبدأ من يوم القبض الفعلي ----------
 * دخل عليه sm:1 = «القبض ده بداية شهر جديد»، والشهر بيبدأ من تاريخه هو بدل يوم S.mStart الثابت.
 * البدايات محسوبة من الدخل نفسه (مش متخزنة)، فتعديل تاريخ القبض أو حذفه أو دمج نسخة بيظبطها لوحدها.
 * لو ميعاد القبض جه ولسه ما اتسجلش، الشهر الحالي بيفضل مفتوح لحد 10 أيام.
 * النداء بـ D صريح = الحساب الثابت من غير القبض. */
let MSC = null;
const msReset = () => { MSC = null; };
// الفترة اللي بدايتها الثابتة أقرب لليوم ده
const msNear = date => { const c = date.slice(0, 7), D = msDay(), gap = m => Math.abs(daysBetween(mFirst(m, D), date)); return [addM(c, -1), c, addM(c, 1), addM(c, 2)].sort((a, b) => gap(a) - gap(b))[0]; };
function msStarts(skip) { // {شهر: تاريخ القبض}
  const o = {}; let last = '';
  (S.income || []).filter(x => x.sm && x.date && x !== skip).map(x => x.date).sort().forEach(d => { const m = msNear(d); if (o[m] || (last && daysBetween(last, d) < 10)) return; o[m] = d; last = d; });
  return o;
}
function msMap() {
  const a = S.income;
  if (MSC && MSC.a === a && MSC.n === (a || []).length && MSC.d === S.mStart && Date.now() < MSC.z) return MSC;
  const t = todayStr(), o = msStarts(), ks = Object.keys(o).sort(), any = ks.length > 0;
  if (any) { const nx = addM(ks[ks.length - 1], 1), nom = mFirst(nx, msDay()); if (t >= nom && daysBetween(nom, t) <= 10) o[nx] = addD(t, 1); }
  return MSC = { a, n: (a || []).length, d: S.mStart, z: new Date().setHours(24, 0, 0, 0), o, any };
}
const isSal = l => /مرتب|راتب|قبض|معاش|ماهيه|salary/i.test(normAr(String(l || '')));
const msMode = () => msDay() > 1 || msMap().any;
const msPlain = () => !msMode(); // الشهر العادي من يوم 1
// ينفع اليوم ده يبدأ شهر جديد؟ (مفيش قبض تاني بدأ نفس الشهر أو قريب منه)
const msCan = (date, skip) => { const o = msStarts(skip); return !o[msNear(date)] && Object.values(o).every(d => Math.abs(daysBetween(d, date)) >= 20); };
const msSuggest = (label, date, skip) => msMode() && isSal(label) && msCan(date, skip);
// علّم الدخل ده بداية شهر. أول مرة بيظبط يوم البداية المتوقع للشهور الجاية كمان
function msMark(x) {
  if (msPlain() && +x.date.slice(8) > 1) setMonthStart(Math.min(28, +x.date.slice(8)));
  const ok = msCan(x.date, x); if (ok) x.sm = 1; else delete x.sm;
  msReset(); x.month = mOf(x.date); return ok;
}
// للدخل اللي بيتسجل من غير فورم (صوت، رسالة بنك، نسخ)
const msAuto = x => { if (x.date && msSuggest(x.label, x.date, x)) msMark(x); return x; };

// أول يوم وآخر يوم وعدد أيام الفترة m (YYYY-MM)
const mFirst = (m, D) => { if (!D) { const s = msMap().o[m]; if (s) return s; } D = D || msDay(); return D === 1 ? m + '-01' : (D > 15 ? addM(m, -1) : m) + '-' + pad(D); };
const mLast = (m, D) => addD(mFirst(addM(m, 1), D), -1);
const mLen = m => daysBetween(mFirst(m), mLast(m)) + 1;
const mDates = m => { const out = [], z = mLast(m); for (let d = mFirst(m); d <= z; d = addD(d, 1)) out.push(d); return out; };
// الفترة اللي اليوم ده فيها
const mOf = (date, D) => {
  if (!D && msMap().any && String(date || '').length >= 10) { const n = mOf(date, msDay()); for (const i of [1, 0, -1]) if (date >= mFirst(addM(n, i))) return addM(n, i); return addM(n, -2); }
  D = D || msDay(); const c = String(date || '').slice(0, 7); if (D === 1 || c.length < 7) return c;
  const late = +date.slice(8, 10) >= D; return D > 15 ? (late ? addM(c, 1) : c) : (late ? c : addM(c, -1));
};
// تاريخ «يوم d» جوه الفترة m (يوم 31 في شهر قصير = آخر يوم فيه)
const mDay = (m, d, D) => {
  if (!D && msMap().any) { const x = mDay(m, d, msDay()), a = mFirst(m), z = mLast(m); return x < a ? a : x > z ? z : x; }
  D = D || msDay(); d = Math.max(1, +d || 1); let c = mFirst(m, D).slice(0, 7); if (d < D) c = addM(c, 1);
  return c + '-' + pad(Math.min(d, new Date(+c.slice(0, 4), +c.slice(5), 0).getDate()));
};
// كام يوم عدّى من الفترة لحد النهاردة (0 لو لسه ما بدأتش، وعددها كله لو خلصت)
const mPassed = m => { const t = todayStr(); return mLast(m) < t ? mLen(m) : mFirst(m) > t ? 0 : daysBetween(mFirst(m), t) + 1; };
const mRange = m => msPlain() ? '' : shortD(mFirst(m)) + ' – ' + shortD(mLast(m));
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
  S.mStart = D; msReset();
  S.cats.forEach((k, i) => { if (k.roll) k.roll = { from: CURM, base: base[i] }; });
  S.income.forEach(x => { x.month = incM(x); });
  if (cur) M = CURM;
}
