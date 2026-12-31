/* core.js — نقاط التوسيع المشتركة لكل ملفات مصروفي (بيتحمّل بعد app.js وقبل أي ملف تاني).
 *
 * بدل ما كل ملف يلف render و save و viewHome بنفسه (وترتيب التحميل يتحكم في النتيجة)،
 * الملفات بتسجّل خطافات هنا بترتيب صريح:
 *
 *   onHook('beforeRender', fn, order)  قبل رسم الشاشة (ترقية البيانات، التسجيل التلقائي...). ما بيشتغلش والتطبيق مقفول أو بيحمّل.
 *   onHook('afterRender',  fn, order)  بعد رسم الشاشة.
 *   onHook('afterSave',    fn, order)  بعد كل حفظ (تنبيه الميزانية، تحديث الإشعارات...).
 *   homeSlot(id, fn, order)            كارت في الرئيسية تحت «إجمالي فلوسي» مباشرة. fn(c) بترجع HTML أو ''.
 *
 * الترتيب: الرقم الأصغر الأول. ولو خطاف وقع، الباقي بيكمّل.
 * أثناء الرسم، حركات الحسابات بتتحسب مرة واحدة بس (accMemo في accounts.js).
 */
(() => {
  const H = window.hooks = { beforeRender: [], afterRender: [], afterSave: [] };
  window.onHook = (name, fn, order) => { H[name].push({ fn, order: order == null ? 50 : order }); H[name].sort((a, b) => a.order - b.order); };
  const run = (name, arg) => H[name].forEach(h => { try { h.fn(arg); } catch (e) { console.warn(name, e); } });

  const SLOTS = [];
  window.homeSlot = (id, fn, order) => { SLOTS.push({ id, fn, order: order == null ? 50 : order }); SLOTS.sort((a, b) => a.order - b.order); };
  window.homeSlots = c => SLOTS.map(s => { try { return s.fn(c) || ''; } catch (e) { console.warn('slot ' + s.id, e); return ''; } }).join('');

  // «محتاج انتباهك»: كل وحدة بتسجل تنبيهاتها هنا، والرئيسية بتعرضهم في كارت واحد مترتبين بالأهمية
  // fn(c) بترجع null أو { lvl: 2 عاجل | 1 قرب | 0 للعلم, html }
  const ATTN = [];
  window.attnAdd = (id, fn, order) => { ATTN.push({ id, fn, order: order == null ? 50 : order }); ATTN.sort((a, b) => a.order - b.order); };
  window.attnItems = c => ATTN.map(a => { try { const r = a.fn(c); return r && r.html ? Object.assign({ id: a.id, lvl: 1 }, r) : null; } catch (e) { console.warn('attn ' + a.id, e); return null; } })
    .filter(Boolean).sort((a, b) => b.lvl - a.lvl);
  let busy = false;
  const R = window.render;
  window.render = function () {
    msReset();
    if (!busy && !LOCKED && !LOADING) { busy = true; run('beforeRender'); busy = false; }
    if (window.accMemo) accMemo(true);
    try { return R.apply(this, arguments); }
    finally { if (window.accMemo) accMemo(false); if (!busy) { busy = true; run('afterRender'); busy = false; } }
  };
  const SV = window.save;
  window.save = function () { msReset(); if (window.accMemo) accMemo('reset'); const r = SV.apply(this, arguments); if (!LOCKED) run('afterSave'); return r; };
})();
