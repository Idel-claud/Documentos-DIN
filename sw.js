/* Service worker: la app funciona sin conexión (en obra no siempre hay cobertura). */
const VERSION = 'din-v3';
const ARCHIVOS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/din-render.js', 'js/pdf.js', 'vendor/jspdf.umd.min.js',
  'assets/cabecera-digi.jpg', 'assets/pie-digi.jpg',
  'fonts/Carlito-Regular.ttf', 'fonts/Carlito-Bold.ttf',
  'icons/icon-192.png', 'icons/icon-512.png',
  'ejemplos/din-cto-222757.json', 'ejemplos/din-cto-274947.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Red primero (para recibir actualizaciones) y caché si no hay conexión.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        const copia = r.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copia));
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
