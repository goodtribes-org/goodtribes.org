// The two ways in at the top of every page (Niklas 2027-01-02, #1117).
// Upptäck: see what there is, with a row of pages on top. Förverkliga: one
// page where everyone starts, with or without a dream of their own: take a
// task, join a project or tell a dream. `color` is the line under the chosen page.
type SitePageTab = { key: string; href: string; labelKey: string; color: string };

export const DISCOVER_TABS = [
  { key: "dreams", href: "/projects", labelKey: "dreams", color: "seagrass" },
  { key: "challenges", href: "/challenges", labelKey: "challenges", color: "watermelon" },
  { key: "orgs", href: "/org", labelKey: "orgs", color: "navy" },
  { key: "finished", href: "/hall-of-impact", labelKey: "finished", color: "watermelon" },
] as const satisfies readonly SitePageTab[];

export const REALIZE = "/forverkliga";
export const REALIZE_PROJECTS = "/forverkliga?val=projekt";
export const REALIZE_DREAM = "/forverkliga?val=drom";

export const SITE_SECTIONS = [
  { key: "discover", href: DISCOVER_TABS[0].href },
  { key: "realize", href: REALIZE },
] as const;

export type SiteSectionKey = (typeof SITE_SECTIONS)[number]["key"];

/** The page itself, when it is one of the row's. */
export const activeTab = (pathname: string) => DISCOVER_TABS.find((tab) => pathname === tab.href) ?? null;

const under = (pathname: string, page: string) => pathname === page || pathname.startsWith(`${page}/`);

// Which of the two a page belongs to: its own, or that of the list it was
// opened from (/ideas/given/x is in Upptäck). Inside a project neither is
// marked: the project has its own menu.
export function sectionFor(pathname: string): SiteSectionKey | null {
  if ([REALIZE, "/projects/new", "/lana-en-ide"].some((p) => under(pathname, p))) return "realize";
  if (pathname.startsWith("/projects/")) return null;
  return ["/search", "/ideas", ...DISCOVER_TABS.map((tab) => tab.href)].some((p) => under(pathname, p)) ? "discover" : null;
}
