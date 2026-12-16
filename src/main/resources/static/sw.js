// ============================================================================
// CANJE · MTG — Service Worker (sw.js)
// Caché persistente Cache-First para imágenes de Scryfall (cards.scryfall.io)
// ============================================================================

const CACHE_NAME = 'canje-mtg-scryfall-img-v1';
const MAX_CACHED_IMAGES = 450;

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('canje-mtg-scryfall-img-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

async function trimCacheIfNeeded(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length > MAX_CACHED_IMAGES) {
      const toDelete = keys.length - MAX_CACHED_IMAGES;
      for (let i = 0; i < toDelete; i++) {
        await cache.delete(keys[i]);
      }
    }
  } catch (e) {
    // ignore trim errors
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // Solo interceptar imágenes de Scryfall (Cache-First)
  if (url.hostname !== 'cards.scryfall.io') {
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) {
        return cached;
      }
      try {
        const networkRes = await fetch(req);
        if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
          cache.put(req, networkRes.clone()).then(() => trimCacheIfNeeded(cache));
        }
        return networkRes;
      } catch (err) {
        return cached || Response.error();
      }
    })
  );
});
