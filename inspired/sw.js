// inspirED app: offline shell (cache-first). Map tiles are cached as you view them.
const VERSION = '__BUILD__';
const CACHE = `inspired26-${VERSION}`;
const SHELL = ['./', 'index.html', 'app.js', 'data.js', 'style.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'apple-touch-icon.png', 'vendor/qrcode.js', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('inspired26-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname === 'tile.openstreetmap.org') {
    e.respondWith(caches.open('inspired26-tiles').then((c) => c.match(e.request).then((hit) => hit || fetch(e.request).then((res) => { if (res.ok) c.put(e.request, res.clone()); return res; }))));
    return;
  }
  if (url.origin !== location.origin || !url.pathname.includes('/inspired/')) return;
  // network-first for app files so fixes land quickly; cache as fallback
  e.respondWith(fetch(e.request).then((res) => { if (res.ok) { const c2 = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, c2)); } return res; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
