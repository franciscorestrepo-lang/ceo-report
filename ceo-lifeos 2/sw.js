// Service worker de CEO LifeOS.
// Shell cache-first, datos network-first con respaldo al último estado guardado.

const VERSION = 'lifeos-v1';
const SHELL = [
  '/', '/index.html', '/styles.css', '/app.js', '/manifest.webmanifest',
  '/src/js/config.js', '/src/js/auth.js', '/src/js/graph.js', '/src/js/normalize.js',
  '/src/js/dedupe.js', '/src/js/schema.js', '/src/js/capacity.js', '/src/js/evolution.js',
  '/src/js/store.js', '/src/js/sync.js',
  '/src/js/ui/components.js', '/src/js/ui/render.js', '/src/js/ui/approvals.js',
  '/icons/icon-192.png', '/icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;         // Graph, Entra y fuentes siempre en red
  if (url.pathname.startsWith('/api/')) return;            // las funciones nunca se cachean

  // Datos: red primero, caché como respaldo offline.
  if (url.pathname.startsWith('/data/')) {
    event.respondWith(
      fetch(request)
        .then(res => {
          const copy = res.clone();
          caches.open(VERSION).then(c => c.put(request, copy));
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Navegación: shell offline.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/index.html')));
    return;
  }

  event.respondWith(
    caches.match(request).then(hit => hit || fetch(request).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(request, copy));
      return res;
    }))
  );
});
