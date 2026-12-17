/*
 * FPV HUB — service worker (pisany ręcznie, bez bibliotek).
 *
 * Zasady:
 *  - Cache-first tylko dla niezmiennych zasobów statycznych: /_next/static/* (pliki z hashem w nazwie)
 *    i /icons/*. Te pliki nigdy nie zawierają danych użytkownika.
 *  - Nawigacje (HTML) zawsze z sieci. HTML NIE jest zapisywany w cache, bo może zawierać treści
 *    zalogowanego użytkownika. Gdy sieci brak — statyczna strona /offline.html.
 *  - Żądania do Supabase (API, Auth, Storage) i każde inne cross-origin: SW ich nie dotyka.
 *  - Metody inne niż GET: SW ich nie dotyka.
 * Zmiana VERSION usuwa stare cache przy aktywacji.
 */
const VERSION = "v2";
const STATIC_CACHE = `fpv-static-${VERSION}`;
const OFFLINE_CACHE = `fpv-offline-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/icons/favicon.svg"];
const MAX_STATIC_ENTRIES = 300;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, OFFLINE_CACHE]);
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith("fpv-") && !keep.has(n)).map((n) => caches.delete(n)));
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

function isStaticAsset(url) {
  return url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");
}

async function trimCache(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_STATIC_ENTRIES; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request) {
  // Szukamy we wszystkich naszych cache (ikony strony offline są w OFFLINE_CACHE).
  const cached = await caches.match(request);
  if (cached) return cached;
  const cache = await caches.open(STATIC_CACHE);
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    await cache.put(request, response.clone());
    trimCache(cache);
  }
  return response;
}

async function networkFirstNavigation(event) {
  try {
    const preload = await event.preloadResponse;
    if (preload) return preload;
    return await fetch(event.request);
  } catch {
    const offline = await caches.match(OFFLINE_URL, { cacheName: OFFLINE_CACHE });
    return offline || new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase i inne domeny — bez SW

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(event));
    return;
  }
  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
  }
  // Pozostałe (RSC, /api, manifest, sw.js): zwykła sieć.
});
