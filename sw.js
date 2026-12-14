/* Offline support: always prefer the network, fall back to the last copy. */
const CACHE = 'stitkovacka-1';
const FILES = ['./', 'index.html', 'icon.svg', 'manifest.webmanifest', 'css/style.css',
  ...['i18n', 'icons', 'codes', 'printer', 'sheet', 'label', 'templates', 'app'].map(f => `js/${f}.js`)];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('stitkovacka-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => await caches.match(e.request, {ignoreSearch: true}) || Response.error()));
});
