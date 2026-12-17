/* Caches the portal's own files so it opens quickly (and its shell opens offline). Data calls always go to the network. */
const V = 'depot-v1', FILES = ['index.html', 'portal.html', 'depot.css', 'app.js', 'store.js', 'analytics.js', 'ocr.js', 'config.js', '../images/indian-railways-logo.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;       // Supabase, CDN, weather: network only
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
