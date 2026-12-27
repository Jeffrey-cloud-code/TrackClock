/* TrackClock service worker: caches the app so it opens offline (https hosts only). */
const CACHE = "trackclock-v2.4.0";
const CACHE_NAME = "trackclock-v2.4.0";
const SHELL = ["./index.html", "./styles.css", "./tz.js", "./rules.js", "./engine.js", "./install.js", "./feedback.js", "./over10.js", "./updates.js", "./alerts.js", "./statements.js", "./app.js", "./manifest.webmanifest", "./version.json",
  "./privacy.html", "./icons/icon.svg", "./icons/favicon.svg", "./icons/favicon.ico", "./icons/favicon.png", "./icons/apple-touch-icon.png",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-192-maskable.png", "./icons/icon-512-maskable.png"];

function isNetworkFirst(request) {
  const dest = request.destination;
  if (dest === "document" || dest === "style" || dest === "script" || dest === "manifest") return true;
  try {
    const path = new URL(request.url).pathname;
    if (/\.(html|css|js|webmanifest|json)$/i.test(path)) return true;
    if (path.endsWith("/") || /\/index\.html$/i.test(path)) return true;
  } catch (e) {}
  return false;
}

function putInCache(request, response) {
  if (!response || !response.ok) return;
  try {
    if (new URL(request.url).origin !== location.origin) return;
  } catch (e) { return; }
  const copy = response.clone();
  caches.open(CACHE).then((c) => c.put(request, copy));
}

function fromCache(request) {
  return caches.match(request, { ignoreSearch: true }).then((hit) => hit || caches.match("./index.html"));
}

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("message", (e) => {
  const data = e.data || {};
  if (data === "SKIP_WAITING" || data.type === "SKIP_WAITING") self.skipWaiting();
  if (data === "CLEAR_CACHES" || data.type === "CLEAR_CACHES") {
    e.waitUntil(caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))));
  }
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  let sameOrigin = false;
  try { sameOrigin = new URL(e.request.url).origin === location.origin; } catch (err) { sameOrigin = false; }
  if (!sameOrigin) return;

  if (isNetworkFirst(e.request)) {
    e.respondWith(fetch(e.request, { cache: "no-cache" }).then((res) => {
      putInCache(e.request, res);
      return res;
    }).catch(() => fromCache(e.request)));
    return;
  }

  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
    putInCache(e.request, res);
    return res;
  }).catch(() => caches.match("./index.html"))));
});
