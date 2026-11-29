// Çevrimdışı çalışma: uygulama dosyaları ilk açılışta önbelleğe alınır.
// Dosyalar değişince CACHE adındaki sürümü artır.
const CACHE = 'ilacses-v1.2.0';
const CORE = [
  './', 'index.html', 'demo.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/cabinet.js', 'js/db.js', 'js/decoder-worker.js', 'js/gs1.js', 'js/guidance.js',
  'js/scanner.js', 'js/sound.js', 'js/speak.js', 'js/tr.js', 'js/reminders.js',
  'vendor/zxing-reader.js', 'vendor/zxing_reader.wasm',
  'data/demo.json', 'data/ilaclar.json',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/mark.svg',
  'fonts/red-hat-text-latin-400-normal.woff2', 'fonts/red-hat-text-latin-500-normal.woff2',
  'fonts/red-hat-text-latin-ext-400-normal.woff2', 'fonts/red-hat-text-latin-ext-500-normal.woff2',
  'fonts/red-hat-display-latin-500-normal.woff2', 'fonts/red-hat-display-latin-ext-500-normal.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Önce önbellek; yoksa ağdan al ve önbelleğe ekle (Excel okuyucu, demo kod üretici gibi büyük dosyalar ilk kullanımda iner)
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
