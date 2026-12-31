/* جسر تطبيق أندرويد (المجلد android/). في المتصفح الملف ده ما بيعملش حاجة، و MZN بتبقى null.
 * WebView مفيهوش: Service Worker لملفاتنا، إشعارات، مشاركة، طباعة، ولا تنزيل blob. فبنوصّلهم بأندرويد نفسه من هنا،
 * وباقي الكود بيسأل على MZN بس في الحاجات اللي سلوكها مختلف (الإشعارات والبصمة والتحديث).
 * لازم يتحمّل قبل app.js.
 */
window.MZN = null;
(() => {
  const N = window.MasrofiNative; if (!N) return;
  const wait = {}; let n = 0;
  const call = (fn, ...a) => new Promise(res => { const id = 'c' + (++n); wait[id] = res; N[fn](...a, id); });
  const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  const err = (name, msg) => Object.assign(new Error(msg), { name });
  window.MZN = {
    done(id, val) { const f = wait[id]; delete wait[id]; if (f) f(val); },
    queue: q => N.queue(JSON.stringify(q)),
    notifState: () => N.notifState(),
    notifAsk: () => call('notifAsk'),
    notifTest: () => N.notifTest(),
    open: url => N.open(url),
    update: (v, prog) => { window.MZN.prog = prog; return call('update', v); }, // ok | perm | cancel | wait | net | bad
    prog: null,
    bioReady: () => N.bioReady(),
    async bio() { const r = await call('bio'); if (r === 'ok') return true; throw r === 'cancel' ? err('NotAllowedError', 'اتلغت') : err('Error', String(r).replace(/^error:?/, '') || 'البصمة ما اشتغلتش'); }
  };
  try { delete Navigator.prototype.serviceWorker; } catch (e) {}
  const def = (k, v) => Object.defineProperty(navigator, k, { value: v, configurable: true });
  def('canShare', d => !!(d && d.files && d.files.length === 1));
  def('share', async d => { const f = d.files[0], r = await call('share', f.name, await b64(f)); if (r !== 'ok') throw err('Error', 'share'); });
  window.print = () => N.print(document.title);
  // <a download href="blob:…"> → نافذة «احفظ في» بتاعة أندرويد
  async function save(a) {
    try {
      const r = await call('save', a.download, await b64(await (await fetch(a.href)).blob()));
      toast(r === 'ok' ? '✅ اتحفظ الملف' : r === 'cancel' ? 'اتلغى الحفظ' : '⚠️ الملف ما اتحفظش');
    } catch (e) { toast('⚠️ الملف ما اتحفظش'); }
  }
  const isDl = a => a && a.hasAttribute('download') && /^(blob|data):/.test(a.href);
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (isDl(this)) save(this); else click.call(this); };
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[download]'); if (isDl(a)) { e.preventDefault(); save(a); } });
})();
