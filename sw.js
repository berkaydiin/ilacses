// Çevrimdışı çalışma: uygulama dosyaları ilk açılışta önbelleğe alınır.
// CACHE adını elle yazma: tools/sw_surum.py uygulama sürümünü ve dosyaların özetini yazar (testler kontrol eder).
// Yeni sürüm kurulunca bekler; uygulama kullanıcıya "yeni sürüm hazır" der, kullanıcı onaylayınca etkinleşir.
const CACHE = 'ilacses-v1.9.1-09aa4b1e';
const CORE = [
  './', 'index.html', 'demo.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/atc-gruplari.js', 'js/skt.js', 'js/ocr.js', 'js/kasa.js', 'js/yedek.js', 'js/demo.js', 'css/demo.css', 'js/cabinet.js', 'js/db.js', 'js/decoder-worker.js', 'js/gs1.js', 'js/guidance.js',
  'js/scanner.js', 'js/quality.js', 'js/quality-config.js', 'js/sound.js', 'js/speak.js', 'js/tr.js', 'js/reminders.js', 'js/history.js',
  'vendor/zxing-reader.js', 'vendor/zxing_reader.wasm',
  'data/demo.json', 'data/ilaclar.json', 'data/ilaclar-surum.json',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/mark.svg', 'icons/favicon.svg', 'icons/apple-touch-icon.png', 'tanitim.html', 'en.html', 'css/site.css', 'js/site.js', 'js/tanitim-demo.js',
  'fonts/red-hat-text-latin-400-normal.woff2', 'fonts/red-hat-text-latin-500-normal.woff2',
  'fonts/red-hat-text-latin-ext-400-normal.woff2', 'fonts/red-hat-text-latin-ext-500-normal.woff2',
  'fonts/red-hat-display-latin-400-normal.woff2', 'fonts/red-hat-display-latin-ext-400-normal.woff2',
  'fonts/red-hat-display-latin-500-normal.woff2', 'fonts/red-hat-display-latin-ext-500-normal.woff2',
];

self.addEventListener('install', (e) => {
  // İlk kurulumda bekleyecek eski sürüm yok; tarayıcı hemen etkinleştirir. Güncellemede yeni sürüm bekler.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)));
});

self.addEventListener('message', (e) => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
  if (e.data?.type === 'VERSION') e.source?.postMessage({ type: 'VERSION', cache: CACHE });
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Önce ağ: 3 saniye içinde cevap gelirse onu kullan ve önbelleği tazele, gelmezse önbellekten ver.
// Böylece yeni sürümler ve güncellenen ilaç listesi kendiliğinden gelir, internetsiz de çalışır.
const TIMEOUT_MS = 3000;
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const network = fetch(req).then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    });
    const timeout = new Promise((resolve) => setTimeout(resolve, TIMEOUT_MS, null));
    try {
      const res = await Promise.race([network, timeout]);
      if (res) return res;
    } catch { /* ağ yok */ }
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try { return await network; } catch {
      return req.mode === 'navigate' ? (await cache.match('index.html')) : Response.error();
    }
  })());
});
