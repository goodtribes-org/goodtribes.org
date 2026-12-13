import { isBot, routePattern, stockholmDay, UNKNOWN_PAGE, VISIT_EVENTS, visitEventPage } from "../lib/pageVisitRules";
import { ROUTE_PATTERNS } from "../lib/routePatterns.generated";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const gen = require("../../scripts/gen-route-patterns.mjs");

// Besök per sida och dag (#683): a visit counts under its route pattern, never its address.
describe("page visits", () => {
  it("counts a page under its pattern, with or without the locale", () => {
    expect(routePattern("/sv/projects/infos-datordonation/tasks", ROUTE_PATTERNS)).toBe("/projects/[slug]/tasks");
    expect(routePattern("/projects/infos-datordonation", ROUTE_PATTERNS)).toBe("/projects/[slug]");
    expect(routePattern("/en/members/cmabc123", ROUTE_PATTERNS)).toBe("/members/[id]");
    expect(routePattern("/sv", ROUTE_PATTERNS)).toBe("/");
    expect(routePattern("/sv/projects/new?x=1", ROUTE_PATTERNS)).toBe("/projects/new");
  });

  it("puts a static page before a parameter, and an unknown page in one bucket", () => {
    expect(routePattern("/sv/projects/new", ROUTE_PATTERNS)).toBe("/projects/new");
    expect(routePattern("/sv/finns-inte/alls/har", ROUTE_PATTERNS)).toBe(UNKNOWN_PAGE);
  });

  it("never keeps a slug, an id or a query in the pattern", () => {
    for (const path of ["/sv/projects/hemligt-projekt/wiki/sida", "/sv/members/user-42", "/sv/ideas/x?token=abc"]) {
      const p = routePattern(path, ROUTE_PATTERNS);
      expect(p).not.toMatch(/hemligt|user-42|token|abc/);
    }
  });

  it("leaves bots and requests without a browser out", () => {
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBot("curl/8.0")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15")).toBe(false);
  });

  it("dates a visit by the Swedish day", () => {
    expect(stockholmDay(new Date("2026-12-12T23:30:00Z")).toISOString()).toBe("2026-12-13T00:00:00.000Z");
    expect(stockholmDay(new Date("2026-12-12T10:00:00Z")).toISOString()).toBe("2026-12-12T00:00:00.000Z");
  });

  it("has every page of the app in the generated list (run scripts/gen-route-patterns.mjs)", () => {
    expect([...ROUTE_PATTERNS]).toEqual(gen.routePatternsFromFiles(gen.trackedPageFiles()));
  });
});

describe("visit events (#707)", () => {
  it("accepts only the listed keys, and never a name that looks like a page", () => {
    expect(visitEventPage("dream-box-started")).toBe(VISIT_EVENTS["dream-box-started"]);
    expect(visitEventPage("toString")).toBeNull();
    expect(visitEventPage("/projects")).toBeNull();
    expect(visitEventPage(42)).toBeNull();
    for (const page of Object.values(VISIT_EVENTS)) expect(page.startsWith("/")).toBe(false);
  });
});
