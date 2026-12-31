/* مدير ميزانيتي — Service Worker
 * - يخزّن كل ملفات التطبيق الأساسية عند التثبيت عشان التطبيق يفتح ويشتغل من غير نت.
 * - التحديث يدوي: التطبيق بيفضل يشتغل من نسخة "معتمدة" (approved) لحد ما المستخدم يدوس
 *   «تحديث» من «المزيد ← التحديث». أي نسخة جديدة بتتنزل في الخلفية بس ما بتتطبقش لوحدها،
 *   حتى لو التطبيق اتقفل واتفتح تاني.
 * - مكتبة التعرف على الكلام (vendor/) في كاش منفصل، ونماذج Whisper في "transformers-cache".
 * - بيانات المستخدم في localStorage ومفيش أي تحديث هنا بيلمسها.
 * كل المسارات نسبية عشان تشتغل على GitHub Pages تحت /Masrofi/.
 *
 * عند نشر أي تعديل: غيّر VERSION، واكتب وصف التحديث في NOTES (بيظهر للمستخدم قبل ما يوافق).
 */
const VERSION = 'v2.14.0';
const NOTES = 'الشهر بيبدأ من يوم القبض الفعلي، والجمعية بتتحسب على شهرها حتى لو دفعتها مقدم، وترتيب كل القوايم بالسحب، وصور الفواتير أسهل، والتحديث من جوه التطبيق، والمبالغ من غير قروش.';
const CORE_PREFIX = 'masrofi-core-';
const CORE_CACHE = CORE_PREFIX + VERSION;
const VOICE_LIB_CACHE = 'masrofi-voice-lib-v1'; // ثابت بين التحديثات: مش هنمسحه
const META_CACHE = 'masrofi-meta';             // فيه رقم النسخة المعتمدة
const APPROVED_KEY = './__approved_version';

const CORE_FILES = [
  './',
  './index.html',
  './app.css',
  './native.js',
  './period.js',
  './app.js',
  './core.js',
  './manifest.json',
  './voice-offline.js',
  './extras.js',
  './features.js',
  './back.js',
  './accounts.js',
  './home.js',
  './reorder.js',
  './swipe.js',
  './privacy.js',
  './changelog.js',
  './updates.js',
  './sms.js',
  './budget.js',
  './notify.js',
  './accmeta.js',
  './income.js',
  './gameya.js',
  './calendar.js',
  './xlsx.js',
  './movements.js',
  './notes.js',
  './asr-worker.js',
  './fonts/amiri.css',
  './fonts/amiri-400-arabic.woff2',
  './fonts/amiri-400-latin.woff2',
  './fonts/amiri-400-latin-ext.woff2',
  './fonts/amiri-700-arabic.woff2',
  './fonts/amiri-700-latin.woff2',
  './fonts/amiri-700-latin-ext.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

let approvedMem = null;
async function readApproved() {
  const m = await caches.open(META_CACHE);
  const r = await m.match(APPROVED_KEY);
  return r ? (await r.text()).trim() : null;
}
async function writeApproved(v) {
  const m = await caches.open(META_CACHE);
  await m.put(APPROVED_KEY, new Response(v, { headers: { 'Content-Type': 'text/plain' } }));
  approvedMem = v;
}
// الكاش اللي بنخدم منه: كاش النسخة المعتمدة لو موجود وكامل، وإلا كاش النسخة دي
async function servingCache() {
  if (!approvedMem) approvedMem = (await readApproved()) || VERSION;
  const name = CORE_PREFIX + approvedMem;
  if (name !== CORE_CACHE && await caches.has(name)) {
    const c = await caches.open(name);
    if (await c.match('./index.html')) return c;
  }
  return caches.open(CORE_CACHE);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CORE_CACHE);
    // cache:'reload' عشان ناخد النسخة الجديدة من السيرفر مش من كاش المتصفح
    await cache.addAll(CORE_FILES.map(u => new Request(u, { cache: 'reload' })));
    // أول تثبيت خالص (أو جاي من نسخة قديمة قبل التحديث اليدوي): النسخة دي هي المعتمدة
    if (!(await readApproved())) await writeApproved(VERSION);
    // آمن إننا نشتغل فوراً: بنفضل نخدم ملفات النسخة المعتمدة لحد ما المستخدم يوافق
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    approvedMem = await readApproved();
    const keep = [CORE_CACHE, CORE_PREFIX + approvedMem, VOICE_LIB_CACHE, META_CACHE, 'transformers-cache'];
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith('masrofi-') && !keep.includes(n)).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const d = event.data, reply = m => { if (event.source) event.source.postMessage(m); };
  if (d === 'version' || (d && d.type === 'version')) {
    event.waitUntil((async () => {
      const ready = !!(await (await caches.open(CORE_CACHE)).match('./index.html'));
      reply({ type: 'sw-version', version: VERSION, notes: NOTES, approved: approvedMem || await readApproved(), ready });
    })());
  } else if (d && d.type === 'notif-check') {
    event.waitUntil(notifCheck(!!d.quiet).then(due => reply({ type: 'notif-due', due, quiet: !!d.quiet })));
  } else if (d && d.type === 'approve' && d.version === VERSION) {
    // المستخدم وافق على التحديث
    event.waitUntil((async () => {
      await writeApproved(VERSION);
      const names = await caches.keys();
      await Promise.all(names.filter(n => n.startsWith(CORE_PREFIX) && n !== CORE_CACHE).map(n => caches.delete(n)));
      reply({ type: 'approved', version: VERSION });
    })());
  }
});

/* الإشعارات: التطبيق بيكتب التذكيرات الجاية (من غير مبالغ) في META_CACHE، وهنا بنعرض اللي جه ميعاده.
 * quiet = التطبيق مفتوح قدام المستخدم: بنعلّم عليها بس والصفحة بتعرضها جواها. */
const NOTIF_Q = './__notif_queue', NOTIF_SHOWN = './__notif_shown';
async function notifCheck(quiet) {
  const m = await caches.open(META_CACHE);
  const r = await m.match(NOTIF_Q); if (!r) return [];
  let q = []; try { q = (await r.json()).q || []; } catch (e) {}
  const sr = await m.match(NOTIF_SHOWN); let shown = [];
  if (sr) { try { shown = await sr.json(); } catch (e) {} }
  const now = Date.now(), due = q.filter(x => x.at <= now && now < x.until && !shown.includes(x.id));
  if (!due.length) return [];
  const can = self.Notification && Notification.permission === 'granted';
  if (!quiet && can) for (const x of due) {
    try { await self.registration.showNotification(x.title, { body: x.body, tag: x.id, lang: 'ar', dir: 'rtl', icon: './icons/icon-192.png', badge: './icons/icon-192.png', data: { url: './' } }); } catch (e) {}
  }
  shown = shown.concat(due.map(x => x.id)).slice(-300);
  await m.put(NOTIF_SHOWN, new Response(JSON.stringify(shown), { headers: { 'Content-Type': 'application/json' } }));
  return due;
}
self.addEventListener('periodicsync', event => {
  if (event.tag === 'masrofi-reminders') event.waitUntil(notifCheck(false));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (all.length) return all[0].focus();
    return self.clients.openWindow('./');
  })());
});

// الصفحة: من كاش النسخة المعتمدة دايماً (التطبيق ما يتغيرش لوحده)، ولو مش موجودة من الشبكة
async function handleNavigate(request) {
  const cache = await servingCache();
  const cached = await cache.match('./index.html');
  if (cached) return cached;
  return fetch(request);
}

// باقي الملفات: من كاش النسخة المعتمدة، وبعدين أي كاش تاني (المحرك الصوتي)، وبعدين الشبكة
async function handleAsset(request) {
  const url = new URL(request.url);
  const cache = await servingCache();
  const opts = { ignoreSearch: url.pathname.endsWith('.html') };
  const own = await cache.match(request, opts);
  if (own) return own;
  if (!url.pathname.includes('/vendor/') && CORE_FILES.some(f => url.pathname.endsWith(f.slice(1)) && f !== './')) {
    // ملف أساسي مش موجود في كاش النسخة المعتمدة: نجيبه من الشبكة من غير ما نخزنه في كاش غلط
    try { return await fetch(request); } catch (e) {}
  }
  const hit = await caches.match(request, opts);
  if (hit) return hit;
  const res = await fetch(request);
  if (res && res.ok && res.type === 'basic' && url.pathname.includes('/vendor/')) {
    (await caches.open(VOICE_LIB_CACHE)).put(request, res.clone());
  }
  return res;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  // رسالة البنك من «مشاركة»: بتتقري على الموبايل ومش بتتبعت لأي سيرفر
  if (req.method === 'POST' && new URL(req.url).pathname.endsWith('/share-target')) {
    event.respondWith(req.formData().then(f => {
      const text = ['title', 'text', 'url'].map(k => f.get(k)).filter(Boolean).join('\n').slice(0, 2000);
      return Response.redirect('./#share=' + encodeURIComponent(text), 303);
    }));
    return;
  }
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // نماذج Hugging Face بتديرها المكتبة في كاشها
  if (url.pathname.endsWith('/service-worker.js')) return; // فحص التحديث لازم يوصل للسيرفر
  if (req.mode === 'navigate') { event.respondWith(handleNavigate(req)); return; }
  event.respondWith(handleAsset(req));
});
