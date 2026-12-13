// Besök per sida och dag (målbilden, beslut 5, #683), the pure part. A visit
// is counted under the page's route pattern (/projects/[slug]/tasks), never
// its address: no project, person or id ever reaches the table.

export const UNKNOWN_PAGE = "(okänd)";

// What happens without a page change but is a door into the site (#707):
// counted in the same table under a name that can't be a route pattern
// (it doesn't start with "/"). Only these keys are accepted.
export const VISIT_EVENTS = { "dream-box-started": "(händelse) drömrutan påbörjad" } as const;
export type VisitEvent = keyof typeof VISIT_EVENTS;

/** The table name for an event key from the browser, or null if it isn't one. Pure. */
export function visitEventPage(key: unknown): string | null {
  return typeof key === "string" && Object.prototype.hasOwnProperty.call(VISIT_EVENTS, key) ? VISIT_EVENTS[key as VisitEvent] : null;
}
const LOCALES = new Set(["sv", "en"]);

type Seg = { kind: "static"; value: string } | { kind: "param" } | { kind: "catchAll"; optional: boolean };

function parse(pattern: string): Seg[] {
  return pattern.split("/").filter(Boolean).map((s): Seg => {
    if (s.startsWith("[[...") && s.endsWith("]]")) return { kind: "catchAll", optional: true };
    if (s.startsWith("[...") && s.endsWith("]")) return { kind: "catchAll", optional: false };
    if (s.startsWith("[") && s.endsWith("]")) return { kind: "param" };
    return { kind: "static", value: s };
  });
}

// How specific a pattern is, segment by segment: static beats a parameter,
// which beats a catch-all. Compared left to right, like Next's own routing.
function score(segs: Seg[]): number[] {
  return segs.map((s) => (s.kind === "static" ? 3 : s.kind === "param" ? 2 : 1));
}

function matches(segs: Seg[], parts: string[]): boolean {
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (s.kind === "catchAll") return s.optional ? true : parts.length > i;
    if (i >= parts.length) return false;
    if (s.kind === "static" && s.value !== parts[i]) return false;
  }
  return parts.length === segs.length;
}

function compare(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** The route pattern a page address belongs to, or UNKNOWN_PAGE. Pure. */
export function routePattern(pathname: string, patterns: readonly string[]): string {
  const clean = pathname.split(/[?#]/)[0];
  if (clean.length > 500) return UNKNOWN_PAGE;
  const parts = clean.split("/").filter(Boolean);
  if (parts.length && LOCALES.has(parts[0])) parts.shift();
  let best: { pattern: string; score: number[] } | null = null;
  for (const pattern of patterns) {
    const segs = parse(pattern);
    if (!matches(segs, parts)) continue;
    const sc = score(segs);
    if (!best || compare(sc, best.score) > 0) best = { pattern, score: sc };
  }
  // The catch-all at the root is the not-found page.
  if (!best || best.pattern === "/[...rest]") return UNKNOWN_PAGE;
  return best.pattern;
}

/** Crawlers and link previews aren't visits. */
export function isBot(userAgent: string | null | undefined): boolean {
  if (!userAgent) return true;
  return /bot|crawl|spider|slurp|preview|fetch|monitor|headless|lighthouse|curl|wget|python|axios|node-fetch/i.test(userAgent);
}

/** The visit's day in Swedish time, as a UTC midnight Date (for a DATE column). */
export function stockholmDay(now: Date = new Date()): Date {
  const ymd = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return new Date(`${ymd}T00:00:00Z`);
}
