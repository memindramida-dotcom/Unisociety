// ============================================================================
// UNISOCIETY - OFFLINE-FIRST STANDALONE PWA SERVICE WORKER (ZERO-PII)
// Copyright © 2026 Ms. Ramida Moonchai. All Rights Reserved.
// ============================================================================

const SHELL_CACHE = 'unisociety-shell-v2';
const RUNTIME_CACHE = 'unisociety-runtime-v2';
const ZERO_PII_SHARD_CACHE = 'unisociety-zero-pii-shards-v1';

const APP_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          APP_SHELL_ASSETS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const allowedCaches = new Set([SHELL_CACHE, RUNTIME_CACHE, ZERO_PII_SHARD_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => (allowedCaches.has(key) ? Promise.resolve(false) : caches.delete(key)))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isCacheableStaticAsset(url) {
  if (url.origin === self.location.origin) {
    // Skip Vite dev internal endpoints and backend API routes
    if (
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/@') ||
      url.pathname.startsWith('/__vite') ||
      url.pathname.includes('node_modules/.vite')
    ) {
      return false;
    }
    return /\.(?:js|mjs|css|png|jpg|jpeg|webp|svg|ico|woff|woff2|ttf|json)$/i.test(url.pathname);
  }
  // Cache Google Fonts stylesheets and font files for clean offline typography
  return (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never intercept API calls with stale cache; return clean offline JSON fallback when offline
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(
            JSON.stringify({
              offline: true,
              error: 'กำลังทำงานในโหมดออฟไลน์ ข้อมูลถูกจัดเก็บในเครื่องชั่วคราว',
            }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            }
          )
      )
    );
    return;
  }

  // Navigation requests (SPA App Shell): Network-First with fast Offline Shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put('/', copy)).catch(() => {});
          }
          return networkResponse;
        })
        .catch(async () => {
          const shellCache = await caches.open(SHELL_CACHE);
          const cachedRoot =
            (await shellCache.match('/')) || (await shellCache.match('/index.html'));
          if (cachedRoot) return cachedRoot;
          return new Response(
            '<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>UniSociety — Offline</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b211a;color:#f6de92;font-family:sans-serif;text-align:center;padding:24px}</style></head><body><div><h1>UniSociety</h1><p>โหมดออฟไลน์พร้อมทำงาน กรุณารีเฟรชเมื่อสัญญาณกลับมา</p></div></body></html>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        })
    );
    return;
  }

  // Static assets & fonts:
  // - /assets/* (Vite content-hashed immutable bundles): Cache-First to match Cloudflare immutable headers
  // - Other JS/CSS/JSON (e.g. sw.js, manifest.json): Network-First so app updates always appear immediately
  // - Images/Fonts: Stale-While-Revalidate for fast loading
  if (isCacheableStaticAsset(url)) {
    const isImmutableHashedAsset =
      url.origin === self.location.origin && url.pathname.startsWith('/assets/');
    if (isImmutableHashedAsset) {
      event.respondWith(
        caches.open(RUNTIME_CACHE).then(async (cache) => {
          const cached = await cache.match(request);
          if (cached) {
            return cached;
          }
          try {
            const networkResp = await fetch(request);
            if (networkResp && networkResp.ok) {
              cache.put(request, networkResp.clone()).catch(() => {});
            }
            return networkResp;
          } catch {
            return new Response('', { status: 504, statusText: 'Offline Asset Unavailable' });
          }
        })
      );
      return;
    }

    const isCodeAsset =
      url.pathname === '/sw.js' || /\.(?:js|mjs|css|json)$/i.test(url.pathname);
    if (isCodeAsset) {
      event.respondWith(
        caches.open(RUNTIME_CACHE).then(async (cache) => {
          try {
            const networkResp = await fetch(request);
            if (networkResp && networkResp.ok) {
              cache.put(request, networkResp.clone()).catch(() => {});
            }
            return networkResp;
          } catch {
            const cached = await cache.match(request);
            if (cached) return cached;
            return new Response('', { status: 504, statusText: 'Offline Asset Unavailable' });
          }
        })
      );
      return;
    }

    event.respondWith(
      caches.open(RUNTIME_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && (response.ok || response.type === 'opaque')) {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          return cached;
        }
        const networkResp = await networkPromise;
        if (networkResp) return networkResp;
        return new Response('', { status: 504, statusText: 'Offline Asset Unavailable' });
      })
    );
  }
});

// Zero-PII Supply-Chain Shard Coordination via postMessage from UniSocietyMeshHub
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'CACHE_ZERO_PII_SHARD' && typeof data.shardKey === 'string') {
    const safeKey = data.shardKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!safeKey) return;
    const shardUrl = `/__unisociety_zero_pii_shard__/${safeKey}.json`;
    const payload = JSON.stringify({
      shardKey: safeKey,
      updatedAt: Date.now(),
      zeroPii: true,
      data: data.payload ?? null,
    });
    event.waitUntil(
      caches
        .open(ZERO_PII_SHARD_CACHE)
        .then((cache) =>
          cache.put(
            shardUrl,
            new Response(payload, {
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            })
          )
        )
        .catch(() => {})
    );
    return;
  }

  if (data.type === 'PURGE_ZERO_PII_SHARDS') {
    event.waitUntil(caches.delete(ZERO_PII_SHARD_CACHE).catch(() => {}));
  }
});
