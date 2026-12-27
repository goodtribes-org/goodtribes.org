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

// The page's data stopped halfway (the connection broke, or the server was
// replaced mid-answer). Chrome, Firefox, Safari and React each word it their way.
const CUT_OFF_PATTERNS = [
  /^network error$/i,
  /^Connection closed\.?$/i,
  /Error in input stream/i,
  /^Load failed$/i,
  /^Failed to fetch$/i,
  /NetworkError when attempting to fetch/i,
  /network connection was lost/i,
];

/** Only for the error page, where nothing on the page is left to lose by a
 *  reload: elsewhere a failed request is the caller's own to handle. */
export function isCutOffError(error: unknown): boolean {
  const message = (error as { message?: unknown } | null | undefined)?.message;
  return typeof message === "string" && CUT_OFF_PATTERNS.some((p) => p.test(message.trim()));
}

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
  return reloadOnce();
}

// ─── The tab's version (#611) ───────────────────────────────────────────────
// Not every stale error names itself: a Server Action whose bound arguments
// were encrypted by the previous build fails with a plain 500. So the tab
// remembers the version it was rendered with and asks /api/version when an
// action fails or the tab comes back into view.

let loadedVersion: string | null = null;

/** Set once from the layout: the commit the page was rendered by. */
export function setLoadedVersion(version: string | null | undefined) {
  loadedVersion = version && version !== "unknown" ? version : null;
}

/** Both versions known, and different. "unknown" (local dev) never counts. */
export function versionChanged(loaded: string | null | undefined, current: string | null | undefined): boolean {
  return !!loaded && !!current && loaded !== "unknown" && current !== "unknown" && loaded !== current;
}

/** Ask the server which version it runs now; true if it differs from the tab's. */
export async function newVersionDeployed(): Promise<boolean> {
  if (typeof window === "undefined" || loadedVersion === null) return false;
  try {
    const res = await fetch("/api/version", { cache: "no-store" });
    if (!res.ok) return false;
    const { version } = (await res.json()) as { version?: string };
    return versionChanged(loadedVersion, version);
  } catch {
    return false;
  }
}

/** A failed Server Action response: worth checking whether the code is old. */
export function isFailedActionResponse(isAction: boolean, status: number, actionNotFound: boolean): boolean {
  return isAction && (status >= 500 || actionNotFound || status === 404);
}

/** Reload the page, at most once per guard window. Returns true if it reloads. */
export function reloadOnce(): boolean {
  if (typeof window === "undefined") return false;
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
