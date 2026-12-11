/**
 * The service worker of the editor, so that it opens and renders without a network. The build
 * replaces the version and the precache list. The hashed files of /assets never change, so a
 * cached copy is always correct, and a new build gets a new cache.
 */

const VERSION = "__VERSION__";
const PRECACHE = __PRECACHE__;
const CACHE = `tin-${VERSION}`;

// A new version takes control at once. An open page that loads a file of the old version then gets
// it from the network, as without a service worker.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith("tin-") && name !== CACHE)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

// The page sends the files that it loaded before the service worker took control, such as fonts
self.addEventListener("message", (event) => {
  const urls = event.data?.cache;
  if (!Array.isArray(urls)) return;
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(
        urls
          .filter((url) => new URL(url).origin === self.location.origin)
          .map(async (url) => {
            if (!(await cache.match(url, { ignoreVary: true })))
              await cache.add(url).catch(() => {});
          }),
      ),
    ),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // A page comes from the network, and without a network the editor opens from the cache
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE);
        return (
          (await cache.match("/", { ignoreSearch: true, ignoreVary: true })) ?? Response.error()
        );
      }),
    );
    return;
  }

  // A file of a language, a font or the PNG renderer goes into the cache the first time it loads
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        // A module script request has an Origin header, so a Vary header must not hide the cached copy
        const cached = await cache.match(request, { ignoreVary: true });
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      })(),
    );
    return;
  }

  // Other files, such as the logo, can change without a new name, so the cache is only the fallback
  event.respondWith(
    fetch(request).catch(async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(request, { ignoreVary: true })) ?? Response.error();
    }),
  );
});
