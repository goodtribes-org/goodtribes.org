import { isStaleVersionError, mayReload, STALE_RELOAD_GUARD_MS } from "@/lib/staleVersion";

describe("isStaleVersionError", () => {
  it("spots a missing chunk", () => {
    const e = new Error("Loading chunk 4512 failed.\n(error: https://goodtribes.org/_next/static/chunks/4512.js)");
    e.name = "ChunkLoadError";
    expect(isStaleVersionError(e)).toBe(true);
    expect(isStaleVersionError(new TypeError("Failed to fetch dynamically imported module: /_next/static/x.js"))).toBe(true);
  });

  it("spots a Server Action from an older deploy", () => {
    expect(isStaleVersionError(new Error('Server Action "7f3a9c" was not found on the server. \nRead more: …'))).toBe(true);
    const e = new Error("x");
    e.name = "UnrecognizedActionError";
    expect(isStaleVersionError(e)).toBe(true);
  });

  it("leaves ordinary errors alone", () => {
    expect(isStaleVersionError(new Error("Du måste vara medlem"))).toBe(false);
    expect(isStaleVersionError(new TypeError("Cannot read properties of undefined"))).toBe(false);
    expect(isStaleVersionError(null)).toBe(false);
    expect(isStaleVersionError(undefined)).toBe(false);
  });
});

describe("mayReload", () => {
  it("reloads the first time and again only after the guard window", () => {
    expect(mayReload(null, 1000)).toBe(true);
    expect(mayReload(1000, 1000 + STALE_RELOAD_GUARD_MS - 1)).toBe(false);
    expect(mayReload(1000, 1000 + STALE_RELOAD_GUARD_MS + 1)).toBe(true);
    expect(mayReload(Number.NaN, 5)).toBe(true);
  });
});
