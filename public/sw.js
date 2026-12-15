const CACHE = 'rumore-v9';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  // `reload` skips the HTTP cache, which may still hold the previous page.
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) =>
        c.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))),
      ),
  );
});

self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('rumore-') && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      ),
  ),
);

async function respond(request) {
  const cache = await caches.open(CACHE);
  // The page comes from the network so updates arrive; the cache is for
  // offline use. Everything else has a hashed or stable name: cache first.
  const page = request.mode === 'navigate';
  if (!page) {
    const hit = await cache.match(request);
    if (hit) return hit;
  }
  try {
    const response = await fetch(
      request,
      page ? { cache: 'no-cache' } : undefined,
    );
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const saved =
      page &&
      ((await cache.match(request, { ignoreSearch: true })) ||
        (await cache.match('./')));
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener('fetch', (e) => {
  if (e.request.method === 'GET') e.respondWith(respond(e.request));
});
