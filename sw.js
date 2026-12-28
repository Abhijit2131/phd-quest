// Lets the website open without internet. Always prefers the newest version when online.
const CACHE = 'phdquest-v6';
const FILES = ['./', 'style.css', ...['app', 'screens', 'academy', 'store', 'rules', 'academy-rules', 'ui', 'icons', 'xlsx'].map(f => f + '.js'), 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'learning-studio/'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('phdquest-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  // Only this website's own files are cached, never data from GitHub.
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
