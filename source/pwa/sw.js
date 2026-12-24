// Raxy-Gaming.PK app: keeps the app's own files on the phone so it opens instantly and survives a weak connection.
// Always asks the network first, so every update reaches app players at the same time as browser players.
// Never touches the game server: /api/ answers (logins, the organiser's question bank) and /ws/ sockets pass
// straight through and are never stored.
const CACHE = 'raxy-__VERSION__';
const SHELL = __SHELL__;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws/')) return;   // private or live: never cached
  e.respondWith(fetch(req).then((res) => {
    if (res.ok && res.type === 'basic' && !res.headers.get('cache-control')?.includes('no-store')) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req.mode === 'navigate' ? 'index.html' : req, copy)); }
    return res;
  }).catch(() => caches.match(req.mode === 'navigate' ? 'index.html' : req, { ignoreSearch: req.mode === 'navigate' }).then((r) => r || caches.match('index.html'))));
});
