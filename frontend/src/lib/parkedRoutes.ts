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
  // Old plan pages: their phase pages hold the fields, the proposals and the
  // comments (#675). The older fields that only the old pages edited were
  // empty in the projects worth keeping (Niklas, 2026-12-12), so nothing moves.
  { source: "/projects/:slug/project-plan", destination: "/projects/:slug/uppstart", why: "Projektplanen finns i Uppstart" },
  { source: "/projects/:slug/launch-plan", destination: "/projects/:slug/lansering", why: "Lanseringsplanen finns i Lansering" },
  { source: "/projects/:slug/pilot-evaluation", destination: "/projects/:slug/lansering", why: "Pilotutvärderingen finns i Lansering" },
  // Instances live in Skala (#691); the maturity score that gated /scale is gone.
  { source: "/projects/:slug/scale", destination: "/projects/:slug/skala", why: "Instanserna finns i Skala" },
  // The Granskningsråd request is a step at Etablera's gate (#691).
  { source: "/projects/:slug/review-request", destination: "/projects/:slug/etablera?step=gate", why: "Granskningsbegäran finns vid Etableras grind" },
  { source: "/projects/:slug/establishment-plan", destination: "/projects/:slug/etablera", why: "Etableringsplanen finns i Etablera" },
  { source: "/projects/:slug/scaling-plan", destination: "/projects/:slug/skala", why: "Skalningsplanen finns i Skala" },
  { source: "/projects/:slug/impact-followup", destination: "/projects/:slug/impactfasen", why: "Impactuppföljningen finns i Impact" },
  // Färdplanen went into the timeline (#697): phase dates and milestones.
  // Designsprintarna parkeras (Niklas, 2026-12-12): tidslinjen täcker planeringen.
  { source: "/projects/:slug/sprints/:path*", destination: "/projects/:slug/tidslinje", why: "Designsprintarna är parkerade, planeringen finns i tidslinjen" },
  { source: "/projects/:slug/roadmap", destination: "/projects/:slug/tidslinje", why: "Fasernas datum och milstolparna finns i tidslinjen" },
  // /work went into /org (målbilden steg B, beslut 2026-12-12: organisations
  // take part through projects, challenges and partnerships; their own task
  // list is parked, its data kept). The chat lives on in /messages?org=.
  { source: "/work", destination: "/org", why: "Organisationens sida är dess enda sida" },
  { source: "/work/:slug/:path*", destination: "/org/:slug", why: "Organisationens sida är dess enda sida" },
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
