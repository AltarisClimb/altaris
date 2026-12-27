/* ALTARIS™ service worker — offline support for in-gym use (CDC §7).
   © 2026 ALTARIS™. All rights reserved.

   Strategy:
   - App shell (this origin): stale-while-revalidate, so a dropped
     connection at the wall never blanks the page.
   - Everything else: network, falling back to cache.

   PRECACHE lists every module and font. It is generated from the source
   tree — if you add a file under src/ or a font under fonts/, add it here
   too or it will be missing offline. Bump VERSION on every release so
   clients refresh the cache. */
const VERSION = "altaris-v1.29.0";
const SHELL = VERSION + "-shell";
const PRECACHE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-any-192.png",
  "./icon-any-512.png",
  "./fonts/barlow-v13-latin-400.woff2",
  "./fonts/barlow-v13-latin-500.woff2",
  "./fonts/barlow-v13-latin-600.woff2",
  "./fonts/barlow-v13-latin-700.woff2",
  "./fonts/barlow-v13-latin-ext-400.woff2",
  "./fonts/barlow-v13-latin-ext-500.woff2",
  "./fonts/barlow-v13-latin-ext-600.woff2",
  "./fonts/barlow-v13-latin-ext-700.woff2",
  "./fonts/cormorant-garamond-v21-latin-ext.woff2",
  "./fonts/cormorant-garamond-v21-latin.woff2",
  "./fonts/ibm-plex-mono-v23-latin-400.woff2",
  "./fonts/ibm-plex-mono-v23-latin-500.woff2",
  "./fonts/ibm-plex-mono-v23-latin-600.woff2",
  "./fonts/ibm-plex-mono-v23-latin-ext-400.woff2",
  "./fonts/ibm-plex-mono-v23-latin-ext-500.woff2",
  "./fonts/ibm-plex-mono-v23-latin-ext-600.woff2",
  "./src/actions.js",
  "./src/bus.js",
  "./src/config.js",
  "./src/core.js",
  "./src/data.js",
  "./src/domain/adapt.js",
  "./src/domain/availability.js",
  "./src/domain/benchmarks.js",
  "./src/domain/calendar.js",
  "./src/domain/contract.js",
  "./src/domain/exercises.js",
  "./src/domain/gear.js",
  "./src/domain/grades.js",
  "./src/domain/hang.js",
  "./src/domain/legal.js",
  "./src/domain/loads.js",
  "./src/domain/logbook.js",
  "./src/domain/periodization.js",
  "./src/domain/plans.js",
  "./src/domain/proapp.js",
  "./src/domain/program.js",
  "./src/domain/progress.js",
  "./src/domain/network.js",
  "./src/domain/recap.js",
  "./src/domain/scoring.js",
  "./src/domain/signature.js",
  "./src/domain/warmup.js",
  "./src/domain/workload.js",
  "./src/export.js",
  "./src/i18n/en-US.js",
  "./src/i18n/fr-FR.js",
  "./src/i18n/index.js",
  "./src/i18n/legal-en.js",
  "./src/i18n/legal-fr.js",
  "./src/main.js",
  "./src/media.js",
  "./src/modals.js",
  "./src/prodocs.js",
  "./src/remote.js",
  "./src/seed.js",
  "./src/splash.js",
  "./src/sw-register.js",
  "./src/ui/brand.js",
  "./src/ui/charts.js",
  "./src/ui/components.css",
  "./src/ui/feedback.js",
  "./src/ui/fonts.css",
  "./src/ui/icons.js",
  "./src/ui/poses.js",
  "./src/ui/tokens.css",
  "./src/vendor/pdf.min.js",
  "./src/vendor/pdf.worker.min.js",
  "./src/vendor/supabase.js",
  "./src/views/auth.js",
  "./src/views/availgrid.js",
  "./src/views/calendar.js",
  "./src/views/calls.js",
  "./src/views/climber.js",
  "./src/views/contract.js",
  "./src/views/hang.js",
  "./src/views/legal.js",
  "./src/views/library.js",
  "./src/views/logbook.js",
  "./src/views/onboarding.js",
  "./src/views/player.js",
  "./src/views/pro.js",
  "./src/views/progress.js",
  "./src/views/recap.js",
  "./src/views/review.js",
  "./src/views/shell.js",
  "./src/views/signature.js",
  "./src/views/staff.js",
  "./src/views/testing.js",
  "./src/views/today.js",
  "./src/views/training.js",
  "./src/views/videos.js",
  "./src/views/agenda.js",
  "./src/views/messages.js",
  "./src/views/network.js",
  "./src/ui/glossary.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin !== self.location.origin) return;

  // Navigations always resolve to the app shell (single-page app)
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).catch(() => caches.match("./index.html").then(r => r || caches.match("./")))
    );
    return;
  }

  e.respondWith(
    caches.open(SHELL).then(async cache => {
      const hit = await cache.match(req);
      const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })
  );
});

/* Notifications (Web Push, envoyées par les Edge Functions notify / remind).
   Le message porte { title, body, url, tag } ; un tap ouvre l'appli au bon onglet. */
self.addEventListener("push", (e) => {
  let msg = {};
  try { msg = e.data ? e.data.json() : {}; } catch (err) { msg = { title: "ALTARIS", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(msg.title || "ALTARIS", {
    body: msg.body || "",
    tag: msg.tag,
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    data: { url: msg.url || "./" }
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.location.origin).href;
  e.waitUntil((async () => {
    const wins = await clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = wins.find(w => new URL(w.url).origin === self.location.origin);
    if (open) { await open.focus(); return open.navigate(url); }
    return clients.openWindow(url);
  })());
});
