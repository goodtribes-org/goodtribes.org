import { PARKED_ROUTES, parkedRedirects } from "../lib/parkedRoutes";
import { GUIDES } from "../lib/helpContext";
import { SITE_ADMIN_NAV } from "../lib/siteAdminNav";

// Parked pages (målbilden, beslut 2 and 4): sent on, and no menu links to them.
// As Next matches them: exact, or with any subpath for `:path*`, or one segment for `:roomId`.
const parked = (href: string) => {
  const path = href.split("?")[0];
  return PARKED_ROUTES.some(({ source }) => {
    if (source.endsWith("/:path*")) {
      const base = source.slice(0, -"/:path*".length);
      return path === base || path.startsWith(`${base}/`);
    }
    return new RegExp(`^${source.replace(/:[A-Za-z]+/g, "[^/]+")}$`).test(path);
  });
};

describe("parked routes", () => {
  it("sends each one on, bare and under /sv and /en, temporarily", () => {
    const redirects = parkedRedirects();
    expect(redirects).toHaveLength(PARKED_ROUTES.length * 2);
    expect(redirects.every((r) => r.permanent === false)).toBe(true);
    expect(redirects).toContainEqual({ source: "/feed", destination: "/", permanent: false });
    expect(redirects).toContainEqual({ source: "/:locale(sv|en)/feed", destination: "/:locale", permanent: false });
    expect(redirects).toContainEqual({ source: "/:locale(sv|en)/ideaverkstad/:roomId/plan", destination: "/:locale/ideaverkstad/:roomId", permanent: false });
  });

  it("keeps a started Idéverkstad thread readable", () => {
    expect(parked("/ideaverkstad/abc")).toBe(false);
    expect(parked("/ideaverkstad")).toBe(true);
  });

  it("is not linked from the help guides or site admin's menu", () => {
    expect(GUIDES.filter((g) => parked(g.href))).toEqual([]);
    const adminHrefs = SITE_ADMIN_NAV.map((i) => i.href);
    expect(adminHrefs.filter(parked)).toEqual([]);
  });
});
