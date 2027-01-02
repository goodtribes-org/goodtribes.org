// The two ways in at the top of every page (Niklas 2027-01-02, #1117).
// Upptäck: see what there is, four pages, as boxes under the top (#1119). Förverkliga: one
// page where everyone starts, with or without a dream of their own: take a
// task, join a project or tell a dream.
type SitePageTab = { key: string; href: string; labelKey: string };

export const DISCOVER_TABS = [
  { key: "dreams", href: "/projects", labelKey: "dreams" },
  { key: "challenges", href: "/challenges", labelKey: "challenges" },
  { key: "orgs", href: "/org", labelKey: "orgs" },
  { key: "finished", href: "/hall-of-impact", labelKey: "finished" },
] as const satisfies readonly SitePageTab[];

export type DiscoverKey = (typeof DISCOVER_TABS)[number]["key"];

export const REALIZE = "/forverkliga";
export const REALIZE_PROJECTS = "/forverkliga?val=projekt";
export const REALIZE_DREAM = "/forverkliga?val=drom";

export const SITE_SECTIONS = [
  { key: "discover", href: DISCOVER_TABS[0].href },
  { key: "realize", href: REALIZE },
] as const;

export type SiteSectionKey = (typeof SITE_SECTIONS)[number]["key"];

const under = (pathname: string, page: string) => pathname === page || pathname.startsWith(`${page}/`);

// Which of the two a page belongs to: its own, or that of the list it was
// opened from (/ideas/given/x is in Upptäck). Inside a project neither is
// marked: the project has its own menu.
export function sectionFor(pathname: string): SiteSectionKey | null {
  if ([REALIZE, "/projects/new", "/lana-en-ide"].some((p) => under(pathname, p))) return "realize";
  if (pathname.startsWith("/projects/")) return null;
  return ["/search", "/ideas", ...DISCOVER_TABS.map((tab) => tab.href)].some((p) => under(pathname, p)) ? "discover" : null;
}
