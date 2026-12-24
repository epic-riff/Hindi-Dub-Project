self.addEventListener("install", (event) =>
  event.waitUntil(
    caches.open(cache).then(async (c) => {
      await c.addAll(paths);
      await self.skipWaiting();
    }),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("immersion-") && name !== cache)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (
    url.origin !== location.origin ||
    request.method !== "GET" ||
    !paths.includes(url.pathname)
  )
    return;
  event.respondWith(
    (async () => {
      const response = await (await caches.open(cache)).match(url.pathname);
      if (!response) return fetch(request);
      const range = request.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
      if (!range) return response;
      const blob = await response.blob(),
        start = Number(range[1]),
        end = Math.min(Number(range[2] || blob.size - 1), blob.size - 1);
      if (start > end) return new Response(null, { status: 416 });
      return new Response(blob.slice(start, end + 1), {
        status: 206,
        headers: {
          "Content-Type": blob.type,
          "Content-Length": String(end - start + 1),
          "Accept-Ranges": "bytes",
          "Content-Range": "bytes " + start + "-" + end + "/" + blob.size,
        },
      });
    })(),
  );
});
