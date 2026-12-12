// Parked pages (målbilden, beslut 2 and 4, Niklas 2026-12-11): hidden from
// the menus and sent on to where the same thing lives now. The pages and
// their data stay, so taking one back is removing its line here and putting
// its link back. Temporary redirects (307), since they're parked, not gone.
//
// Used by next.config.ts's redirects(), for both the unprefixed path and
// /sv, /en. Order matters: the first match wins.

export type ParkedRoute = { source: string; destination: string; why: string };

export const PARKED_ROUTES: ParkedRoute[] = [
  // Idéverkstaden: Drömguiden replaced the way in. Threads already started
  // stay readable at /ideaverkstad/<room>; only the list and the plan go.
  { source: "/ideaverkstad", destination: "/projects/new", why: "Drömguiden ersätter Idéverkstaden" },
  { source: "/ideaverkstad/new", destination: "/projects/new", why: "Drömguiden ersätter Idéverkstaden" },
  { source: "/ideaverkstad/:roomId/plan", destination: "/ideaverkstad/:roomId", why: "Tråden går att läsa, planen är parkerad" },
  // Short dreams are written in the dream box on the start page.
  { source: "/dream-wall", destination: "/", why: "Drömrutan på startsidan" },
  // The start page's community and each project's Hem show the same events.
  { source: "/feed", destination: "/", why: "Startsidans gemenskap visar händelserna" },
  // Tools outside a project: they're used inside a project now.
  { source: "/lean-canvas/:path*", destination: "/projects/new", why: "Verktygen finns i projekten" },
  { source: "/value-proposition/:path*", destination: "/projects/new", why: "Verktygen finns i projekten" },
  { source: "/whiteboard/:path*", destination: "/projects/new", why: "Verktygen finns i projekten" },
  // Academy: help lives in the coach's "Hjälp och guider".
  { source: "/academy/:path*", destination: "/how-it-works", why: "Hjälpen finns hos coachen" },
  // Old plan pages whose phase page now holds every field, the proposals
  // and the comments (#675). The rest wait for a field-by-field match.
  { source: "/projects/:slug/scaling-plan", destination: "/projects/:slug/skala", why: "Skalningsplanen finns i Skala" },
  { source: "/projects/:slug/impact-followup", destination: "/projects/:slug/impactfasen", why: "Impactuppföljningen finns i Impact" },
  // The GT economy, until it's decided how GT is earned (beslut 4).
  { source: "/shop", destination: "/", why: "GT-ekonomin är gömd" },
  { source: "/impact-fond/:path*", destination: "/", why: "GT-ekonomin är gömd" },
  { source: "/site-admin/shop", destination: "/site-admin", why: "GT-ekonomin är gömd" },
  { source: "/site-admin/impact-fund", destination: "/site-admin", why: "GT-ekonomin är gömd" },
];

/** The redirects for next.config.ts: each route bare and under /sv, /en. */
export function parkedRedirects() {
  return PARKED_ROUTES.flatMap(({ source, destination }) => [
    { source, destination, permanent: false },
    {
      source: `/:locale(sv|en)${source}`,
      destination: destination === "/" ? "/:locale" : `/:locale${destination}`,
      permanent: false,
    },
  ]);
}
