// Retired: the app now lives at https://raxy-gaming.praveenricky10121995.workers.dev/
// This replaces the old offline worker, clears its cache and steps aside so the page can forward.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))).then(() => self.registration.unregister()).then(() => self.clients.matchAll()).then((cs) => cs.forEach((c) => c.navigate(c.url)))); });
