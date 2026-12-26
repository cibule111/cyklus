// Aplikace běží offline z paměti telefonu. Při každé změně souborů zvyš číslo v CACHE,
// jinak se nová verze do telefonu nedostane.
const CACHE = 'cyklus-2'
const FILES = ['./', 'style.css', 'app.js', 'engine.js', 'flo.js', 'vendor/zip.min.js', 'manifest.webmanifest', 'icons/180.png', 'icons/192.png', 'icons/512.png']
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cyklus-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).catch(() => caches.match('./'))))
})
