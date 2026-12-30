import { HandCoins, Home, ListChecks, Route, Users, type LucideIcon } from "lucide-react";
import { overviewPathFor, type ProjectPhaseValue } from "@/lib/projectPhase";

// Fem rum i varje projekt (målbilden, beslut 1, Niklas 2026-12-11): Hem,
// Resan, Arbetet, Teamet samt Pengar och beslut. Nothing is removed: the
// pages that belong to a room are tabs on it (HubTabs, at the top of each of
// those pages), and the phase tools live on each phase's own page, which
// Resan and the phase bars in the header lead to. Used by the header's tabs
// (ProjectTopNav), the pinned rail (ProjectSideNav) and the ☰ drawer.

type Tt = (key: string, values?: Record<string, string>) => string;

// href relative to /projects/[slug], or `external` for a page outside it
// (the project's chat lives under /messages). Labels are ProjectSideNav keys.
export type HubTab = {
  key: string;
  href: string;
  labelKey: string;
  external?: (slug: string) => string;
  commercialOnly?: boolean;
  // Belongs to the room (its pages light it up) but has no tab of its own.
  hidden?: boolean;
  // Other pages that light up this tab (Planering for the meetings, #840).
  alsoActive?: string[];
  leadsOnly?: boolean;
};
export type Hub = { key: string; labelKey: string; icon: LucideIcon; tabs: HubTab[] };

export const PROJECT_HUBS: Hub[] = [
  {
    key: "home",
    labelKey: "roomHome",
    icon: Home,
    tabs: [
      { key: "overview", href: "/arbetsyta", labelKey: "navOverview" },
      // Inkorgen (#475): leads only, what waits for their answer.
      { key: "inbox", href: "/inkorg", labelKey: "navInbox", leadsOnly: true },
      { key: "changes", href: "/changes", labelKey: "navChanges" },
      { key: "activity", href: "/activity", labelKey: "navActivity" },
      // Impactpulsen: a sentence a month from Lansering on.
      { key: "pulse", href: "/puls", labelKey: "navPulse" },
    ],
  },
  {
    key: "work",
    labelKey: "roomWork",
    icon: ListChecks,
    tabs: [
      { key: "tasks", href: "/tasks", labelKey: "navTasks" },
      { key: "timeline", href: "/tidslinje", labelKey: "navTimeline" },
      // Möten (#483): notes that become decisions and cards.
      { key: "meetings", href: "/moten", labelKey: "navMeetings" },
      { key: "calendar", href: "/calendar", labelKey: "navCalendar" },
    ],
  },
  {
    key: "team",
    labelKey: "roomTeam",
    icon: Users,
    tabs: [
      { key: "chat", href: "/kanaler", labelKey: "navChat", external: (slug) => `/messages?project=${slug}` },
      { key: "wiki", href: "/wiki", labelKey: "navWiki" },
      { key: "files", href: "/files", labelKey: "navFiles" },
      { key: "updates", href: "/updates", labelKey: "navBlog" },
      // Formulär (#477): leads make them, anyone answers at /f/<slug>.
      { key: "forms", href: "/formular", labelKey: "navForms", leadsOnly: true },
      { key: "members", href: "/members", labelKey: "navMembers", leadsOnly: true },
      { key: "edit", href: "/edit", labelKey: "navEdit", leadsOnly: true },
      { key: "alumni", href: "/alumni", labelKey: "navAlumni", leadsOnly: true },
      { key: "partnerships", href: "/partnerships", labelKey: "navPartnerships", leadsOnly: true },
    ],
  },
  {
    key: "money",
    labelKey: "roomMoney",
    icon: HandCoins,
    tabs: [
      { key: "polls", href: "/polls", labelKey: "navPolls" },
      { key: "funding", href: "/funding", labelKey: "navFunding" },
      { key: "applications", href: "/funding-applications", labelKey: "navFundingApplications" },
      { key: "tokens", href: "/tokens", labelKey: "navTokens" },
      { key: "profit", href: "/profit-distribution", labelKey: "navProfitDistribution", commercialOnly: true },
      { key: "legal", href: "/legal-type", labelKey: "navLegalType", leadsOnly: true },
      { key: "ai", href: "/ai-review", labelKey: "navAiReview", leadsOnly: true },
    ],
  },
];

// Resan: the phase pages and the tools that live in a phase. No tabs of its
// own — the phase bars in the header are its tabs.
export const JOURNEY_PATHS = [
  "/ide", "/guide", "/uppstart", "/lansering", "/etablera", "/skala", "/impactfasen",
  "/lean-canvas", "/customer-model", "/interviews", "/market-scan", "/idea-sessions",
  "/value-proposition", "/impact-model", "/project-plan",
  "/launch-plan", "/pilot-evaluation",
  "/establishment-plan", "/review-request",
  "/scaling-plan", "/scale",
  "/impact", "/impact-followup",
  "/tankt-om",
];

// Arbetet in the three-column workspace (#840; Codex and Claude's
// recommendation, Niklas "Ja, bygg den", 2026-12-20): Uppgifter (Lista and
// Tavla), Planering (the calendar with the one Gantt) and Möten. Tidslinjen
// moves to Resan as its Översikt, and Pengar och beslut gets Beslut, a
// register of every decision. The pages themselves keep their addresses.
// Möten went into Planering (Niklas, 2026-12-20): the meetings show in the
// calendar on their day, Planering has "Nytt möte" and the latest meetings,
// and /moten stays as the page with all of them, under Planering's tab.
const THREE_COLUMN_WORK: HubTab[] = [
  { key: "tasks", href: "/tasks", labelKey: "navTasksThree" },
  { key: "planning", href: "/calendar", labelKey: "navPlanning", alsoActive: ["/moten"] },
  { key: "meetings", href: "/moten", labelKey: "navMeetings", hidden: true },
];

export function hubsFor(threeColumns?: boolean): Hub[] {
  if (!threeColumns) return PROJECT_HUBS;
  return PROJECT_HUBS.map((h) => {
    if (h.key === "work") return { ...h, tabs: THREE_COLUMN_WORK };
    if (h.key === "money") {
      const [polls, ...rest] = h.tabs;
      return { ...h, tabs: [polls, { key: "decisions", href: "/beslut", labelKey: "navDecisions" }, ...rest] };
    }
    return h;
  });
}

// badge: a count shown next to the label (the inbox's unanswered rows).
export type SimpleNavEntry = { key: string; label: string; href: string; icon: LucideIcon; matches: (path: string) => boolean; badge?: number };

export function visibleTabs(hub: Hub, isCommercial?: boolean, isLead?: boolean): HubTab[] {
  return hub.tabs.filter((tab) => !tab.hidden && (!tab.commercialOnly || isCommercial) && (!tab.leadsOnly || isLead));
}

export function tabHref(tab: HubTab, slug: string): string {
  return tab.external ? tab.external(slug) : `/projects/${slug}${tab.href}`;
}

const under = (path: string, full: string) => path === full || path.startsWith(`${full}/`);

// The room (if any) the current path belongs to — drives both the menu's
// active row and HubTabs. The project chat (/messages?project=…) is Teamet.
export function hubForPath(path: string, base: string, threeColumns?: boolean): Hub | null {
  const hubs = hubsFor(threeColumns);
  if (path.startsWith("/messages")) return hubs.find((h) => h.key === "team")!;
  return hubs.find((h) => h.tabs.some((tab) => under(path, `${base}${tab.href}`))) ?? null;
}

export function isJourneyPath(path: string, base: string, threeColumns?: boolean): boolean {
  // In the three-column workspace the phase overview (/tidslinje) is Resan's.
  return JOURNEY_PATHS.some((p) => under(path, `${base}${p}`)) || (!!threeColumns && under(path, `${base}/tidslinje`));
}

export function buildSimpleProjectNav(
  t: Tt,
  ctx: { slug: string; phase?: ProjectPhaseValue; isOwner?: boolean; inboxCount?: number; threeColumns?: boolean },
): SimpleNavEntry[] {
  const base = `/projects/${ctx.slug}`;
  const room = (key: string, badge?: number): SimpleNavEntry => {
    const h = hubsFor(ctx.threeColumns).find((x) => x.key === key)!;
    const first = visibleTabs(h, true, ctx.isOwner)[0];
    return { key: h.key, label: t(h.labelKey), href: tabHref(first, ctx.slug), icon: h.icon, matches: (p) => hubForPath(p, base, ctx.threeColumns)?.key === h.key, badge };
  };
  return [
    room("home", ctx.isOwner ? ctx.inboxCount : undefined),
    // Resan opens the phase the project is in now.
    {
      key: "journey",
      label: t("roomJourney"),
      href: `${base}/${overviewPathFor(ctx.phase ?? "IDEA")}`,
      icon: Route,
      matches: (p) => isJourneyPath(p, base, ctx.threeColumns),
    },
    room("work"),
    room("team"),
    room("money"),
  ];
}
