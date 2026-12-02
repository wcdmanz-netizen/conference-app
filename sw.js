// Offline support: app shell cache-first, programme data network-first.
const VERSION = '__BUILD__';
const SHELL = ['./', 'index.html', 'app.js', 'style.css', 'manifest.webmanifest', 'icon.svg', 'vendor/qrcode.js'];
const CACHE = `ascilite26-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([...SHELL, 'data/programme.json'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // only clear this app's old caches (Brisbane Lens keeps its own under /brisbane/)
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('ascilite26-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/brisbane/') || url.pathname.includes('/inspired/')) return; // separate apps with their own service workers
  if (url.pathname.endsWith('/data/programme.json')) {
    e.respondWith(fetch(e.request).then((res) => {
      const copy = res.clone(); caches.open(CACHE).then((c) => c.put('data/programme.json', copy)); return res;
    }).catch(() => caches.match('data/programme.json')));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  })));
});
