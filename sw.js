/* Offline app + saved amiibo pictures. The version lives in js/version.js.
   The app is always served from its own complete copy, so files of two versions never mix. */
importScripts("js/version.js");
const VERSION = self.CHAMIIBO_VERSION, IMAGES = "chamiibo-img";
const PICTURE = /^https:\/\/(?:cdn\.jsdelivr\.net\/gh\/8bitDream\/AmiiboAPI@master|raw\.githubusercontent\.com\/8bitDream\/AmiiboAPI\/master)\/(.+)$/;
const SHELL = [
  "./",
  "manifest.webmanifest",
  "plugin/chamiibo-ultra.plugin.json",
  "css/base.css",
  "css/components.css",
  "css/library.css",
  "css/dialogs.css",
  "js/version.js",
  "js/config.js",
  "js/main.js",
  "js/core/bytes.js",
  "js/core/codes.js",
  "js/core/crypto.js",
  "js/core/dump.js",
  "js/core/zip.js",
  "js/data/catalog.js",
  "js/data/db.js",
  "js/data/importer.js",
  "js/data/retail.js",
  "js/data/library.js",
  "js/ui/art.js",
  "js/ui/dom.js",
  "js/ui/facets.js",
  "js/ui/grid.js",
  "js/services/plugin.js",
  "js/app/bus.js",
  "js/app/shell.js",
  "js/app/updates.js",
  "js/features/index.js",
  "js/features/library.js",
  "js/features/select.js",
  "js/features/identify.js",
  "js/features/import.js",
  "js/features/detail.js",
  "js/features/setup.js",
  "js/features/retail.js",
  "js/features/backup.js",
  "js/features/settings.js",
  "icons/favicon-32.png",
  "icons/favicon-64.png",
  "icons/favicon-dark-32.png",
  "icons/favicon-dark-64.png",
  "icons/glass-256.png",
  "icons/glass-dark-256.png",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-192.png",
  "icons/maskable-512.png",
];

self.addEventListener("install", (e) => {
  // "reload" skips the browser's HTTP cache: GitHub Pages lets it keep files for 10 minutes.
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== IMAGES).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => {
  if (e.data === "version") e.ports[0].postMessage(VERSION);
  if (e.data === "activate") self.skipWaiting();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const file = PICTURE.exec(url.href)?.[1];
  if (file) e.respondWith(picture(e, url.href, file));
  else if (url.origin === location.origin) e.respondWith(shell(e.request));
});

/* Safari keeps scripts and styles in memory across location.reload(), so an update ran new HTML with
   old modules. Each version gets its own addresses: chamiibo-vN/js/..., made up here, not on the server. */
const VERSIONED = /\/chamiibo-v\d+\/(js|css)\//;
async function shell(request) {
  const cache = await caches.open(VERSION);
  if (request.mode === "navigate") {
    const page = await cache.match("./");
    if (!page) return fetch(request);
    const html = (await page.text()).replace(/(src|href)="(js|css)\//g, `$1="${VERSION}/$2/`);
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
  }
  if (!VERSIONED.test(request.url)) return (await cache.match(request, { ignoreSearch: true })) || fetch(request);
  const url = request.url.replace(VERSIONED, "/$1/");
  const saved = (await cache.match(url, { ignoreSearch: true })) || (await fetch(url));
  // A new Response takes the requested address. The saved one would send its imports back to js/.
  return new Response(saved.body, { status: saved.status, headers: saved.headers });
}

/* Asked with CORS on purpose: without it the answer is opaque and cannot be checked or saved. */
// Saved under one name whatever the source, so a change of source keeps what you already have.
async function picture(e, href, file) {
  const key = `https://raw.githubusercontent.com/8bitDream/AmiiboAPI/master/${file}`;
  const cache = await caches.open(IMAGES), saved = await cache.match(key, { ignoreVary: true });
  if (saved) return saved;
  const r = await fetch(href, { mode: "cors", credentials: "omit" });
  if (r.ok) e.waitUntil(cache.put(key, r.clone()).catch(() => {})); // storage full: still shown
  return r;
}
