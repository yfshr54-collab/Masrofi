/* مدير ميزانيتي — Service Worker
 * - يخزّن كل ملفات التطبيق الأساسية عند التثبيت عشان التطبيق يفتح ويشتغل من غير نت.
 * - مكتبة التعرف على الكلام (vendor/) بتتخزن في كاش منفصل لما المستخدم ينزّل المحرك الصوتي.
 * - نماذج Whisper نفسها بتتخزن في كاش "transformers-cache" (مكتبة transformers.js بتديره).
 * - بيانات المستخدم في localStorage ومفيش أي تحديث هنا بيلمسها.
 * كل المسارات نسبية عشان تشتغل على GitHub Pages تحت /Masrofi/.
 */
const VERSION = 'v2.0.2';
const CORE_CACHE = 'masrofi-core-' + VERSION;
const VOICE_LIB_CACHE = 'masrofi-voice-lib-v1'; // ثابت بين التحديثات: مش هنمسحه
const KEEP = [CORE_CACHE, VOICE_LIB_CACHE, 'transformers-cache'];

const CORE_FILES = [
  './',
  './index.html',
  './manifest.json',
  './voice-offline.js',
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

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CORE_CACHE);
    // cache:'reload' عشان ناخد النسخة الجديدة من السيرفر مش من كاش المتصفح
    await cache.addAll(CORE_FILES.map(u => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith('masrofi-') && !KEEP.includes(n)).map(n => caches.delete(n)));
    if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.enable(); } catch (e) {} }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'version' && event.source) event.source.postMessage({ type: 'sw-version', version: VERSION });
});

// الصفحة: من الشبكة لو متاحة (عشان التحديثات توصل)، ومن الكاش لو مفيش نت أو النت بطيء
async function handleNavigate(event) {
  const cache = await caches.open(CORE_CACHE);
  const fromNet = (async () => {
    const pre = await event.preloadResponse;
    const res = pre || await fetch(event.request);
    if (res && res.ok) cache.put('./index.html', res.clone());
    return res;
  })();
  const timeout = new Promise(r => setTimeout(r, 3500, null));
  try {
    const res = await Promise.race([fromNet, timeout]);
    if (res && res.ok) return res;
  } catch (e) { /* أوفلاين */ }
  const cached = await cache.match('./index.html') || await caches.match('./');
  if (cached) return cached;
  return fromNet; // أول زيارة خالص ومفيش كاش
}

// باقي ملفات التطبيق: من الكاش الأول، ولو مش موجودة نجيبها ونخزنها
async function handleAsset(request) {
  const url = new URL(request.url);
  const hit = await caches.match(request, { ignoreSearch: url.pathname.endsWith('.html') });
  if (hit) return hit;
  const res = await fetch(request);
  if (res && res.ok && res.type === 'basic') {
    const name = url.pathname.includes('/vendor/') ? VOICE_LIB_CACHE : CORE_CACHE;
    const cache = await caches.open(name);
    cache.put(request, res.clone());
  }
  return res;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // نماذج Hugging Face بتديرها المكتبة في كاشها
  if (req.mode === 'navigate') { event.respondWith(handleNavigate(event)); return; }
  event.respondWith(handleAsset(req));
});
