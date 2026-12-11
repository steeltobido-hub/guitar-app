/* Offline-Cache für den Musik-Trainer. Version hochzählen, wenn sich App-Dateien ändern. */
const V = 'gt-2026-12-11d';
const CORE = ['./', 'index.html', 'gitarren-trainer.html', 'drum-trainer.html', 'manifest.webmanifest',
  'abenteuer.html', 'js/gt-data.js', 'js/gt-ki.js', 'js/gt-coach.js', 'js/gt-tool.js', 'js/gt-hoeren.js', 'js/abenteuer.js', 'js/capture-worklet.js',
  'icons/icon-192.png', 'icons/icon-512.png'];
const BIG = ['vendor/tfjs/tf.min.js', 'model/basic-pitch/model.json', 'model/basic-pitch/group1-shard1of1.bin'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(CORE).then(() => c.addAll(BIG).catch(() => {}))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;     // API, Fonts: normal übers Netz
  // Netz zuerst (immer aktuell), bei Funkloch aus dem Cache
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(V).then((ca) => ca.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
