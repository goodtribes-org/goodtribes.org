// After a deploy, a tab opened before it still runs the old JavaScript. Its
// lazy chunks and Server Action IDs no longer exist on the server, so clicks
// fail silently (#577). These helpers spot that and reload the page once.

const STALE_PATTERNS = [
  /ChunkLoadError/i,
  /Loading (?:CSS )?chunk [\w-]+ failed/i,
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /Server Action "?[\w-]*"? was not found on the server/i,
  /Failed to find Server Action/i,
];

const GUARD_KEY = "gt:stale-reload-at";
/** Don't reload again within this window, so a real bug can't loop. */
export const STALE_RELOAD_GUARD_MS = 30_000;

/** True when an error looks like old client code meeting a newer server. */
export function isStaleVersionError(error: unknown): boolean {
  if (!error) return false;
  const e = error as { name?: unknown; message?: unknown };
  const text = [typeof e.name === "string" ? e.name : "", typeof e.message === "string" ? e.message : "", typeof error === "string" ? error : ""].join(" ");
  if (e.name === "ChunkLoadError" || e.name === "UnrecognizedActionError") return true;
  return STALE_PATTERNS.some((p) => p.test(text));
}

/** Whether a reload is allowed now, given when the last one happened. */
export function mayReload(lastAt: number | null, now: number): boolean {
  return lastAt === null || !Number.isFinite(lastAt) || now - lastAt > STALE_RELOAD_GUARD_MS;
}

/** Reload once if the error is a stale-version error. Returns true if it reloads. */
export function reloadIfStale(error: unknown): boolean {
  if (typeof window === "undefined" || !isStaleVersionError(error)) return false;
  let last: number | null = null;
  try {
    const raw = window.sessionStorage.getItem(GUARD_KEY);
    last = raw ? Number(raw) : null;
  } catch {
    // sessionStorage can be blocked; fall back to reloading at most once per page.
  }
  const now = Date.now();
  if (!mayReload(last, now)) return false;
  try {
    window.sessionStorage.setItem(GUARD_KEY, String(now));
  } catch {
    // ignore
  }
  window.location.reload();
  return true;
}
