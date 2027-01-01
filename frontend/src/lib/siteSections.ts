import { borrowPageOpen } from "@/lib/borrowOpen";

// The two ways in at the top of every page (#1115, Niklas 2027-01-02), and the
// row of pages under each. Upptäck opens on the tasks, so whoever wants to
// help without an idea of their own sees something to do first. The pages keep
// their addresses. `color` is the line under the chosen page.
type SitePageTab = { key: string; href: string; labelKey: string; color: string };

export const DISCOVER_TABS = [
  { key: "tasks", href: "/micro-tasks", labelKey: "tasks", color: "seagrass" },
  { key: "projects", href: "/projects", labelKey: "projects", color: "navy" },
  { key: "dreams", href: "/ideas", labelKey: "dreams", color: "coral" },
  { key: "challenges", href: "/challenges", labelKey: "challenges", color: "watermelon" },
  { key: "orgs", href: "/org", labelKey: "orgs", color: "navy" },
  { key: "finished", href: "/hall-of-impact", labelKey: "finished", color: "watermelon" },
] as const satisfies readonly SitePageTab[];

export const CREATE_TABS = [
  { key: "tell", href: "/projects/new", labelKey: "tell", color: "coral" },
  // Only once someone else can open it (#1028).
  ...(borrowPageOpen() ? [{ key: "borrow", href: "/lana-en-ide", labelKey: "borrow", color: "seagrass" } as const] : []),
  { key: "calls", href: "/utlysningar", labelKey: "calls", color: "seagrass" },
  { key: "how", href: "/how-it-works", labelKey: "how", color: "seagrass" },
  { key: "addOrg", href: "/org/new", labelKey: "addOrg", color: "navy" },
] as const satisfies readonly SitePageTab[];

export const SITE_SECTIONS = [
  { key: "discover", tabs: DISCOVER_TABS },
  { key: "create", tabs: CREATE_TABS },
] as const;

export type SiteSectionKey = (typeof SITE_SECTIONS)[number]["key"];

/** The page itself, when it is one of the row's. */
export function activeTab(pathname: string) {
  return SITE_SECTIONS.flatMap((s) => [...s.tabs]).find((tab) => pathname === tab.href) ?? null;
}

// Which of the two a page belongs to: its own, or that of the list it was
// opened from (/ideas/given/x is in Upptäck). Inside a project neither is
// marked: the project has its own menu.
export function sectionFor(pathname: string): SiteSectionKey | null {
  const own = SITE_SECTIONS.find((s) => s.tabs.some((tab) => pathname === tab.href));
  if (own) return own.key;
  if (/^\/projects\/new(\/|$)/.test(pathname)) return "create";
  if (/^\/projects\//.test(pathname)) return null;
  if (pathname === "/search") return "discover";
  return SITE_SECTIONS.find((s) => s.tabs.some((tab) => pathname.startsWith(`${tab.href}/`)))?.key ?? null;
}
