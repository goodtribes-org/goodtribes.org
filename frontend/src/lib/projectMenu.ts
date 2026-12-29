import { FileText, Landmark, ListChecks, Map, MessagesSquare, Users, Wallet, type LucideIcon } from "lucide-react";
import { overviewPathFor, PHASE_OVERVIEW_PATH, type ProjectPhaseValue } from "@/lib/projectPhase";

// Ett projekt, en plats (#1073): the project's one menu. Seven rooms, the same
// for everyone and in the same order; what you may read or do inside them is
// each page's own rule. The project's name on top leads to its first page.
// Every page under /projects/[slug] belongs to a room, and projectMenu.test.ts
// fails for one that doesn't. The older menus are in projectSimpleNav.ts.

export type RoomKey = "home" | "tasks" | "journey" | "talk" | "docs" | "decisions" | "money" | "team" | "waiting" | "settings";

export type MenuPage = {
  /** Under /projects/[slug]; "" is the first page. */
  path: string;
  /** Key in the messages' OnePlace.page. Without one the page is reached from its room, not from the menu. */
  label?: string;
  /** Other pages that light this one up. */
  also?: string[];
  leads?: boolean;
  loggedIn?: boolean;
  commercial?: boolean;
  /** Boards and canvases: they take the whole width until something is opened beside them. */
  wide?: boolean;
};
export type Room = { key: RoomKey; icon?: LucideIcon; pages: MenuPage[] };

const phasePages: MenuPage[] = Object.entries(PHASE_OVERVIEW_PATH).map(([phase, path]) => ({ path: `/${path}`, label: `phase_${phase}`, loggedIn: true }));

export const ROOMS: Room[] = [
  { key: "home", pages: [{ path: "", also: ["/uppdateringar", "/updates", "/stod"] }] },
  {
    key: "tasks",
    icon: ListChecks,
    pages: [
      { path: "/tasks", label: "tasks", also: ["/kanban", "/sprints", "/roadmap"], wide: true },
      { path: "/calendar", label: "calendar", also: ["/moten"], wide: true },
    ],
  },
  {
    key: "journey",
    icon: Map,
    pages: [
      { path: "/arbetsyta", label: "map", also: ["/activity", "/puls", "/guide", "/scale"] },
      ...phasePages,
      { path: "/tidslinje", label: "timeline" },
      { path: "/impact", label: "results", also: ["/impact-followup"] },
    ],
  },
  {
    key: "talk",
    icon: MessagesSquare,
    pages: [
      { path: "/samtal", label: "forum", also: ["/kanaler"] },
      { path: "/faq", label: "faq" },
      { path: "/kommentarer", label: "comments" },
    ],
  },
  {
    key: "docs",
    icon: FileText,
    pages: [
      { path: "/underlag", label: "groundwork", also: ["/value-proposition", "/market-scan", "/interviews", "/idea-sessions", "/project-plan", "/launch-plan", "/pilot-evaluation", "/establishment-plan", "/scaling-plan", "/review-request"] },
      { path: "/lean-canvas", also: ["/customer-model", "/impact-model"], wide: true },
      { path: "/wiki", label: "wiki" },
      { path: "/files", label: "files" },
      { path: "/changes", label: "changes", loggedIn: true },
      { path: "/ai-review", label: "drafts", leads: true },
    ],
  },
  {
    key: "decisions",
    icon: Landmark,
    pages: [
      { path: "/beslut", label: "decisions" },
      { path: "/polls", label: "polls" },
    ],
  },
  {
    key: "money",
    icon: Wallet,
    pages: [
      { path: "/ekonomi", label: "money" },
      { path: "/funding", label: "funding" },
      { path: "/funding-applications", label: "applications" },
      { path: "/profit-distribution", label: "profit", commercial: true },
    ],
  },
  {
    key: "team",
    icon: Users,
    pages: [
      { path: "/teamet", label: "team" },
      { path: "/tokens", label: "tokens" },
      { path: "/alumni", label: "alumni", leads: true },
    ],
  },
  { key: "waiting", pages: [{ path: "/inkorg", leads: true }] },
  {
    key: "settings",
    pages: [
      { path: "/edit", label: "edit", leads: true },
      { path: "/members", label: "members", leads: true },
      { path: "/legal-type", label: "legal", leads: true },
      { path: "/formular", label: "forms", leads: true },
      { path: "/partnerships", label: "partnerships", leads: true },
    ],
  },
];

const under = (path: string, own: string) => (own === "" ? path === "" : path === own || path.startsWith(`${own}/`));
const holds = (page: MenuPage, path: string) => [page.path, ...(page.also ?? [])].some((p) => under(path, p));

/** The part of an address after /projects/[slug], or null outside the project. */
export function pathInProject(pathname: string, slug: string): string | null {
  const base = `/projects/${slug}`;
  return pathname === base || pathname.startsWith(`${base}/`) ? pathname.slice(base.length).replace(/\/$/, "") : null;
}

export function findPage(path: string): { room: Room; page: MenuPage } | null {
  for (const room of ROOMS) {
    const page = room.pages.find((p) => holds(p, path));
    if (page) return { room, page };
  }
  return null;
}

export type Viewer = { lead: boolean; loggedIn: boolean; commercial: boolean };

/** What the menu lists under a room for this person. */
export function pagesFor(room: Room, who: Viewer): MenuPage[] {
  return room.pages.filter((p) => p.label && (!p.leads || who.lead) && (!p.loggedIn || who.loggedIn) && (!p.commercial || who.commercial));
}

/** The phase page the project is on now, for the mark in the menu. */
export const phasePath = (phase: ProjectPhaseValue) => `/${overviewPathFor(phase)}`;
