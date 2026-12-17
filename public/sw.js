/* Contas em Dia — service worker mínimo (cache do shell da PWA). */
const CACHE = 'contas-em-dia-shell-v2';
const PRECACHE = ['/', '/manifest.webmanifest', '/favicon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Não cachear APIs / auth
  if (url.pathname.startsWith('/auth')) return;

  const cacheable = url.pathname === '/' || /\.(js|css|png|svg|webmanifest|ico|ttf|woff2?)$/.test(url.pathname);

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && cacheable) {
          const clone = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      })
  );
});
