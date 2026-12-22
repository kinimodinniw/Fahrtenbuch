// Bei jeder Änderung an der App erhöhen, sonst sehen Geräte die alte Version.
const VERSION = '1.4.0';
const CACHE = 'insignia-b-' + VERSION;
// Texterkennung (7 MB): wird erst beim ersten Foto geladen und bleibt über Updates hinweg gespeichert.
const OCR = 'insignia-ocr-1', OCR_DATEIEN = /\/(tesseract[\w.-]*\.js|eng\.traineddata\.gz)$/;
const DATEIEN = ['./', 'index.html', 'manifest.webmanifest', 'style.css', 'app.js', 'calc.js', 'speicher.js', 'changelog.js', 'diagramm3d.js', 'tacho.js',
  'three.min.js', 'titelbild.jpg', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'barlow-latin-400-normal.woff2', 'barlow-latin-600-normal.woff2', 'barlow-semi-condensed-latin-500-normal.woff2', 'barlow-semi-condensed-latin-600-normal.woff2'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(n => n.startsWith('insignia-b-') && n !== CACHE).map(n => caches.delete(n))))
  .then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'jetzt') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (OCR_DATEIEN.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.open(OCR).then(async c => {
      const da = await c.match(e.request.url); if (da) return da;
      const r = await fetch(e.request); if (r.ok) await c.put(e.request.url, r.clone()); return r;
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
