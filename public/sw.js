// Service worker minimal : réseau d'abord, cache en secours (l'app reste ouvrable hors ligne)
const CACHE = "lpp-v1";
self.addEventListener("install", (e) => { self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.pathname.startsWith("/api/")) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then((ca) => ca.put(e.request, c)); } return res; })
      .catch(() => caches.match(e.request))
  );
});
