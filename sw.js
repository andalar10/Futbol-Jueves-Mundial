// Service worker de Fútbol Jueves Mundial.
// Objetivo: que la app sea instalable y arranque rápido. Los DATOS siempre vienen
// de Supabase (otro origen), así que NO se cachean aquí: solo el "cascarón" de la app.
// Estrategia: HTML, js/ y css/ en red primero (así nunca se queda una versión vieja si hay conexión)
// y, si no hay red, la última copia guardada. Iconos y manifest: caché primero.
const CACHE = 'fjm-shell-v7';
const SHELL = [
  './',
  'index.html',
  'css/app.css',
  'js/arranque.js',
  'js/conexion.js',
  'js/datos.js',
  'js/jugadores.js',
  'js/comun.js',
  'js/nuevo.js',
  'js/historial.js',
  'js/estadisticas.js',
  'js/libro.js',
  'js/app.js',
  'vendor/supabase-2.121.0.js',
  'vendor/jspdf-4.2.1.umd.min.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, CDNs, fuentes: directo a red

  const esHtml = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (esHtml) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put('index.html', copia)); }
          return res;
        })
        .catch(() => caches.match('index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // Código y estilos: también red primero, para que nunca se mezclen con un HTML de otra versión
  if (/\/(js|css)\//.test(url.pathname)) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || Response.error()))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((r) => r || fetch(req).then((res) => {
      if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
      return res;
    }))
  );
});
