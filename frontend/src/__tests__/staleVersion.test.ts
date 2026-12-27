import { isCutOffError, isStaleVersionError, mayReload, STALE_RELOAD_GUARD_MS } from "@/lib/staleVersion";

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

describe("isCutOffError", () => {
  it("spots a page whose data was cut off, in every browser's words", () => {
    for (const m of ["network error", "Connection closed.", "Error in input stream", "Load failed", "Failed to fetch", "NetworkError when attempting to fetch resource."]) {
      expect(isCutOffError(new TypeError(m))).toBe(true);
    }
  });

  it("leaves real bugs alone, and never counts as an old version", () => {
    expect(isCutOffError(new TypeError("Cannot read properties of undefined"))).toBe(false);
    expect(isCutOffError(null)).toBe(false);
    expect(isStaleVersionError(new TypeError("network error"))).toBe(false);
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

// #611: errors that don't name themselves (a Server Action whose bound
// arguments the new build can't decrypt answers a plain 500).
import { isFailedActionResponse, newVersionDeployed, setLoadedVersion, versionChanged } from "@/lib/staleVersion";

describe("the tab's version (#611)", () => {
  it("only counts two known, different versions", () => {
    expect(versionChanged("aaa", "bbb")).toBe(true);
    expect(versionChanged("aaa", "aaa")).toBe(false);
    expect(versionChanged("unknown", "bbb")).toBe(false);
    expect(versionChanged("aaa", "unknown")).toBe(false);
    expect(versionChanged(null, "bbb")).toBe(false);
    expect(versionChanged("aaa", undefined)).toBe(false);
  });

  it("checks after a failed Server Action, never after an ordinary request", () => {
    expect(isFailedActionResponse(true, 500, false)).toBe(true);
    expect(isFailedActionResponse(true, 404, false)).toBe(true);
    expect(isFailedActionResponse(true, 200, true)).toBe(true);
    expect(isFailedActionResponse(true, 200, false)).toBe(false);
    expect(isFailedActionResponse(false, 500, false)).toBe(false);
  });

  describe("asking the server", () => {
    const g = globalThis as unknown as { window?: unknown; fetch: typeof fetch };
    const realFetch = g.fetch;
    afterEach(() => {
      g.fetch = realFetch;
      delete g.window;
      setLoadedVersion(null);
    });
    const answer = (body: unknown, ok = true) => { g.fetch = jest.fn(async () => ({ ok, json: async () => body })) as unknown as typeof fetch; };

    it("sees a newer deploy", async () => {
      g.window = {};
      setLoadedVersion("aaa");
      answer({ version: "bbb" });
      await expect(newVersionDeployed()).resolves.toBe(true);
      expect(g.fetch).toHaveBeenCalledWith("/api/version", { cache: "no-store" });
    });

    it("stays quiet on the same version, an error, or without a known version", async () => {
      g.window = {};
      setLoadedVersion("aaa");
      answer({ version: "aaa" });
      await expect(newVersionDeployed()).resolves.toBe(false);
      answer({}, false);
      await expect(newVersionDeployed()).resolves.toBe(false);
      g.fetch = jest.fn(async () => { throw new Error("offline"); }) as unknown as typeof fetch;
      await expect(newVersionDeployed()).resolves.toBe(false);
      setLoadedVersion("unknown");
      answer({ version: "bbb" });
      await expect(newVersionDeployed()).resolves.toBe(false);
      expect(g.fetch).not.toHaveBeenCalled();
    });
  });
});
