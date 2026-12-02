// Service worker : fonctionnement hors ligne après la première visite.
const CACHE = "qcmqr-v12";
const FILES = ["./", "index.html", "poc.html", "poc.js", "style.css", "manifest.webmanifest",
  "js/app.js", "js/logic.js", "js/store.js", "js/scan.js", "js/pancarte.js", "js/pdf.js", "js/version.js", "js/remote.js", "js/phone.js", "vendor/peerjs.min.js", "vendor/jspdf.umd.min.js",
  "vendor/qrcode-generator.js", "vendor/zxing-reader.iife.js", "vendor/zxing_reader.wasm",
  "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Réseau d'abord (toujours la dernière version si connecté), cache en secours.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then((r) => {
    if (r.ok && new URL(e.request.url).origin === location.origin) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((m) => m || caches.match("index.html"))));
});
