/* Odak English — çevrimdışı çalışma için basit servis çalışanı.
   İçerik değişince CACHE sürümünü artır. */
const CACHE = 'odak-english-v2';
const ASSETS = [
  './', 'index.html', 'manifest.json', 'css/app.css',
  'js/core.js', 'js/engine.js', 'js/views.js',
  'js/data/a1.js', 'js/data/a2.js', 'js/data/b1.js', 'js/data/b2.js', 'js/data/c1.js', 'js/data/c2.js', 'js/data/readings.js',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

/* Önce ağ, olmazsa önbellek: güncellemeler hemen gelir, internet yoksa yine çalışır. */
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});
