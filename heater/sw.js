// Keeps Ember working offline (vans and cabins often have no signal).
const CACHE = "ember-v1.90";
const FILES = ["./", "index.html", "style.css", "app.js", "protocol.js", "govee.js", "icon.svg", "icon-512.png", "manifest.webmanifest", "art/heater-off.webp", "art/heater-on.webp"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin || new URL(e.request.url).pathname.includes("/govee/") || new URL(e.request.url).pathname.includes("/remote/")) return; // never cache Govee data
  // Network first so updates arrive; cache when offline.
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
