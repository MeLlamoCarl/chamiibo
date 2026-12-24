// Offline shell + cached amiibo images. Bump VERSION on every deploy.
const VERSION = "chamiibo-v27";
const SHELL = ["./", "index.html", "styles.css", "core.js", "app.js", "manifest.webmanifest",
  "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-192.png", "icons/maskable-512.png", "icons/glass-256.png", "icons/glass-dark-256.png", "icons/favicon-dark-32.png", "icons/favicon-dark-64.png", "icons/favicon-32.png", "icons/favicon-64.png", "plugin/chamiibo-ultra.plugin.json"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== "chamiibo-img").map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (url.hostname === "raw.githubusercontent.com") { // images: cache first
    e.respondWith(caches.open("chamiibo-img").then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })));
    return;
  }
  if (url.origin === location.origin) { // shell: network first, fall back to cache
    e.respondWith(fetch(e.request, { cache: "no-cache" }).then((r) => { const cp = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  }
});
