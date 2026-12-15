/* Control panel service worker.
   Lives at the GitHub Pages root, so its scope covers the whole
   site — but the fetch handler ONLY touches the panel shell
   (control.html + its manifest/icons). Everything else (the main
   site, API calls, auth) passes straight through untouched and is
   never cached. */
const CACHE = "manny-control-v1";
const SHELL = [
  "./control.html",
  "./control-manifest.json",
  "./control-icon-192.png",
  "./control-icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  const isShell = url.origin === self.location.origin &&
    e.request.method === "GET" &&
    /\/(control\.html|control-manifest\.json|control-icon-(192|512)\.png)$/.test(url.pathname);
  if (!isShell) return; // pass through — main site and APIs untouched
  // Network-first so a fresh panel always wins; cache is the
  // offline fallback only.
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});

/* Web Push: new-visitor and new-message alerts from the backend. */
self.addEventListener("push", (e) => {
  let data = { title: "پنل کنترل", body: "", url: "./control.html" };
  try { data = { ...data, ...e.data.json() }; } catch { /* keep defaults */ }
  e.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "./control-icon-192.png",
      badge: "./control-icon-192.png",
      dir: "rtl",
      lang: "fa",
      data: { url: data.url || "./control.html" },
    })
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || "./control.html", self.location.origin).href;
  e.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.includes("control.html") && "focus" in c) return c.focus();
      }
      return clients.openWindow(target);
    })
  );
});
