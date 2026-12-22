// Service worker de Fútbol Jueves Mundial.
// Objetivo: que la app sea instalable y arranque rápido. Los DATOS siempre vienen
// de Supabase (otro origen), así que NO se cachean aquí: solo el "cascarón" de la app.
// Estrategia: HTML en red primero (así nunca se queda una versión vieja si hay conexión)
// y, si no hay red, la última copia guardada. Iconos y manifest: caché primero.
const CACHE = 'fjm-shell-v6';
const SHELL = [
  './',
  'index.html',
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

  e.respondWith(
    caches.match(req).then((r) => r || fetch(req).then((res) => {
      if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
      return res;
    }))
  );
});
