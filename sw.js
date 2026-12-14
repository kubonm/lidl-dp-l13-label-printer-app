/* Offline support: prefer the network, fall back to the last copy when it is missing or slow. */
const CACHE = 'stitkovacka-2', INBOX = 'inbox-stitkovacka';
const FILES = ['./', 'icon.svg', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'css/style.css',
  ...['en', 'sk', 'de', 'cs', 'pl', 'hu'].map(l => `js/lang/${l}.js`),
  ...['i18n', 'icons', 'codes', 'codes2', 'scan', 'printer', 'sheet', 'label', 'templates', 'app'].map(f => `js/${f}.js`)];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'no-cache'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('stitkovacka-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

/** Something shared from a phone's share menu waits in the inbox until the app has opened. */
async function inbox(request) {
  try {
    const form = await request.formData(), file = form.get('file'), box = await caches.open(INBOX);
    const text = [form.get('url'), form.get('text'), form.get('title')].find(x => typeof x === 'string' && x.trim());
    if (file instanceof File && file.size) await box.put('file', new Response(file, {headers: {'content-type': file.type || 'application/octet-stream', 'x-name': encodeURIComponent(file.name)}}));
    else if (text) await box.put('text', new Response(text));
  } catch (e) { console.error(e); }
  return Response.redirect('./?do=shared', 303);
}

async function load(event) {
  const {request} = event, page = request.mode === 'navigate', url = new URL(request.url), home = url.pathname === new URL(self.registration.scope).pathname || url.pathname.endsWith('/index.html');
  const key = page && home ? './' : request, stored = () => caches.match(key, {cacheName: CACHE, ignoreSearch: true});
  const fresh = fetch(page ? url.href : request, {cache: 'no-cache', ...(page && {redirect: 'manual'})}).then(async r => {
    if (r.ok && (await stored())) { const c = await caches.open(CACHE); await c.put(key, r.clone()); } // only the app's own files
    return r;
  });
  event.waitUntil(fresh.catch(() => {}));
  const slow = new Promise(resolve => setTimeout(resolve, 3000)).then(stored);
  try { return await Promise.race([fresh, slow.then(r => r || fresh)]); } catch { return await stored() || Response.error(); }
}

self.addEventListener('fetch', e => {
  if (!e.request.url.startsWith(self.registration.scope)) return;
  if (e.request.method === 'POST' && new URL(e.request.url).searchParams.has('share')) e.respondWith(inbox(e.request));
  else if (e.request.method === 'GET') e.respondWith(load(e));
});
