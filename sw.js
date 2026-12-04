// Offline cache: network first (fresh timetable when online), cache as fallback in the hall.
const CACHE = "contact26-v15";
const FILES = ["./", "index.html", "styles.css", "app.js", "data.js", "manifest.webmanifest", "favicon.png", "icon-180.png", "logo.png", "bg.jpg"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
