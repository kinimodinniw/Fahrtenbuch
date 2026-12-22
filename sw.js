// Bei jeder Änderung an der App erhöhen, sonst sehen Geräte die alte Version.
const VERSION = '1.0.1';
const CACHE = 'insignia-b-' + VERSION;
const DATEIEN = ['./', 'index.html', 'manifest.webmanifest', 'style.css', 'app.js', 'calc.js', 'speicher.js', 'changelog.js', 'diagramm3d.js',
  'three.min.js', 'titelbild.jpg', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'barlow-latin-400-normal.woff2', 'barlow-latin-600-normal.woff2', 'barlow-semi-condensed-latin-500-normal.woff2', 'barlow-semi-condensed-latin-600-normal.woff2'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(n => n.startsWith('insignia-b-') && n !== CACHE).map(n => caches.delete(n))))
  .then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'jetzt') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
