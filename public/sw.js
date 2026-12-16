// Offline support.
// Pages (HTML) are network-first so updates show up right away when online; everything else is cache-first.
// Each build gets a new cache name, so a new version replaces the old one automatically.
const CACHE = 'tornado-__VERSION__';
const SHELL = __FILES__;
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE)
    // cache: 'reload' skips the browser's HTTP cache so we never store a stale copy under the new version
    .then(c => Promise.all(SHELL.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => { if (r.ok) return c.put(u, r); }))))
    .then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then(res => { if (res.ok) caches.open(CACHE).then(c => c.put('./', res.clone())); return res; })
        .catch(() => caches.match('./', { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
    );
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req)));
});
