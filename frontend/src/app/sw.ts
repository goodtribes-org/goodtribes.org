import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// Pages, RSC payloads and API answers are never kept in the runtime cache (#577).
// A cached page or RSC payload from before a deploy points at JS chunks and
// Server Action IDs the new server no longer has, so buttons go dead until the
// cache is cleared. Without these, every page comes from the network and
// offline visitors get /offline from the precache.
const NO_RUNTIME_CACHE = new Set(["pages-rsc-prefetch", "pages-rsc", "pages", "others", "apis"]);

function cacheNameOf(entry: RuntimeCaching): string | undefined {
  const handler = entry.handler as { cacheName?: unknown };
  return typeof handler?.cacheName === "string" ? handler.cacheName : undefined;
}

const runtimeCaching = defaultCache.filter((entry) => {
  const name = cacheNameOf(entry);
  return !name || !NO_RUNTIME_CACHE.has(name);
});

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  precacheOptions: {
    navigateFallback: "/offline",
  },
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching,
});

// Drop what earlier versions of this worker stored under those names.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => NO_RUNTIME_CACHE.has(k)).map((k) => caches.delete(k)))),
  );
});

serwist.addEventListeners();
