const CACHE_NAME = 'thermapace-v3-cache-v2';
const STATIC_ASSETS = [
  '/thermapace/',
  '/thermapace/index.html',
  '/thermapace/offline.html',
  '/thermapace/icon-192.png',
  '/thermapace/icon-512.png'
];

const CDN_ASSETS = [
  'https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;0,800;1,700;1,800&family=Barlow:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap'
];

const WEATHER_CACHE = 'thermapace-weather-v1';
const WEATHER_CACHE_DURATION = 30 * 60 * 1000; // 30 minutes
const GEOCODING_CACHE = 'thermapace-geocoding-v1';
const GEOCODING_CACHE_DURATION = 60 * 60 * 1000; // 1 hour

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME && name !== WEATHER_CACHE && name !== GEOCODING_CACHE)
          .map((name) => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Weather & Air Quality APIs: network-first with short TTL cache
  if (url.hostname === 'api.open-meteo.com' || url.hostname === 'air-quality-api.open-meteo.com') {
    event.respondWith(networkFirstWithTimestamp(request, WEATHER_CACHE, WEATHER_CACHE_DURATION));
    return;
  }

  // Geocoding API: network-first with TTL cache
  if (url.hostname === 'geocoding-api.open-meteo.com') {
    event.respondWith(networkFirstWithTimestamp(request, GEOCODING_CACHE, GEOCODING_CACHE_DURATION));
    return;
  }

  // Google Fonts CDN assets: cache-first
  if (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com' ||
    CDN_ASSETS.some(asset => request.url.startsWith(asset.split('?')[0]))
  ) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // Only handle same-origin requests beyond this point
  if (url.origin !== self.location.origin) return;

  // App shell (navigations and HTML): network-first, so a new deploy reaches
  // returning users on the next load instead of being pinned to a stale index.html.
  if (request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname === '/thermapace/') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  // Same-origin static assets: cache-first
  event.respondWith(cacheFirst(request));
});

async function networkFirstNavigation(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch (e) {
    const cached = (await caches.match(request)) || (await caches.match('/thermapace/index.html'));
    if (cached) return cached;
    const offline = await caches.match('/thermapace/offline.html');
    return offline || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch (e) {
    // For navigation requests, serve offline page
    if (request.mode === 'navigate') {
      const offlineCached = await caches.match('/thermapace/offline.html');
      if (offlineCached) return offlineCached;
    }
    return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  }
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch (e) {
    const cached = await caches.match(request);
    return cached || new Response('Offline', { status: 503 });
  }
}

async function networkFirstWithTimestamp(request, cacheName, maxAge) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  try {
    const response = await fetch(request);
    if (response.ok) {
      const responseToCache = response.clone();
      const headers = new Headers(responseToCache.headers);
      headers.set('x-cached-at', Date.now().toString());
      const timedResponse = new Response(await responseToCache.blob(), {
        status: responseToCache.status,
        statusText: responseToCache.statusText,
        headers: headers
      });
      cache.put(request, timedResponse);
    }
    return response;
  } catch (e) {
    if (cached) {
      const cachedAt = parseInt(cached.headers.get('x-cached-at') || '0');
      if (Date.now() - cachedAt < maxAge) {
        return cached;
      }
    }
    return new Response('Offline', { status: 503 });
  }
}
