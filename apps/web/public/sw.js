/* Cache only the generic offline document. Account pages, API responses,
   messages, money data and authenticated assets always remain network-only. */
const OFFLINE_CACHE = "gigwura-offline-v1";
const OFFLINE_URL = "/offline-fallback";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const response = await fetch(OFFLINE_URL, { cache: "reload" });
      if (!response.ok || response.headers.get("x-gigwura-offline") !== "1") {
        throw new Error("Offline document unavailable");
      }
      const cache = await caches.open(OFFLINE_CACHE);
      await cache.put(OFFLINE_URL, response);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("gigwura-offline-") && name !== OFFLINE_CACHE) {
          await caches.delete(name);
        }
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate" || event.request.method !== "GET")
    return;
  event.respondWith(
    fetch(event.request).catch(async () => {
      const cache = await caches.open(OFFLINE_CACHE);
      return (await cache.match(OFFLINE_URL)) || Response.error();
    }),
  );
});
