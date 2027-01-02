import { prisma } from "@/lib/prisma";
import { agentUserIds } from "@/lib/aiAgents";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { VISIT_EVENTS, stockholmDay } from "@/lib/pageVisitRules";
import { parseCriteria, resultsFor } from "@/lib/pilot";

// The metrics for site admins (#292, #659). Headline: beslut 6's two
// measures of going from a dream to something real, alone, with others or
// with AI — days from a new project to the Dröm gate's "continue", and days
// to its first verified report of delivered impact. Below them the funnel,
// following the 3 December evening's three steps: an account → a dream → a
// first task opened in it → helped someone else → still active after 30
// days, and how many published projects had at least two people active in a
// week (the Etablera/Skala measure; it stopped being the North Star in
// #659). Everything is counted from tables that already exist; nothing about
// visitors without an account (that would need a cookie/analytics decision).
// The AI participant user is left out everywhere — it is in every project.

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
export const METRIC_WEEKS = 8;
export const ACTIVE_FROM_DAY = 30;
export const ACTIVE_TO_DAY = 60;

// Weeks start on Monday 00:00 UTC.
export function weekStart(d: Date): Date {
  const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const offset = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - offset * DAY_MS);
}

export function recentWeeks(now: Date, count = METRIC_WEEKS): Date[] {
  const current = weekStart(now).getTime();
  return Array.from({ length: count }, (_, i) => new Date(current - (count - 1 - i) * WEEK_MS));
}

export type Activity = { userId: string; projectId: string | null; at: Date };

export type FunnelRow = {
  week: Date;
  accounts: number;
  dreamed: number;
  openedTask: number;
  helped: number;
  // null while the cohort is younger than ACTIVE_TO_DAY days: not knowable yet.
  active30: number | null;
};

export function cohortFunnel(
  users: { id: string; createdAt: Date }[],
  steps: { dreamed: Set<string>; openedTask: Set<string>; helped: Set<string> },
  activity: Activity[],
  weeks: Date[],
  now: Date,
): FunnelRow[] {
  const activeLater = new Set<string>();
  const created = new Map(users.map((u) => [u.id, u.createdAt.getTime()]));
  for (const a of activity) {
    const c = created.get(a.userId);
    if (c === undefined) continue;
    const day = (a.at.getTime() - c) / DAY_MS;
    if (day >= ACTIVE_FROM_DAY && day < ACTIVE_TO_DAY) activeLater.add(a.userId);
  }
  return weeks.map((week) => {
    const end = week.getTime() + WEEK_MS;
    const cohort = users.filter((u) => u.createdAt >= week && u.createdAt.getTime() < end);
    const knowable = end + ACTIVE_TO_DAY * DAY_MS <= now.getTime();
    const count = (s: Set<string>) => cohort.filter((u) => s.has(u.id)).length;
    return {
      week,
      accounts: cohort.length,
      dreamed: count(steps.dreamed),
      openedTask: count(steps.openedTask),
      helped: count(steps.helped),
      active30: knowable ? count(activeLater) : null,
    };
  });
}

// From a dream to something real (beslut 6, #659). Per project, the days
// from creation to its first "continue" out of the Dröm phase, and to its
// first verified report of delivered impact. The share within
// DREAM_GATE_DAYS only counts projects old enough for it to be known.
export const DREAM_GATE_DAYS = 60;

export type DreamToReality = {
  projects: number;
  gate: { reached: number; medianDays: number | null; knowable: number; withinDays: number };
  impact: { reached: number; medianDays: number | null };
};

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function daysToFirst(projects: { id: string; createdAt: Date }[], events: { projectId: string; at: Date }[]): Map<string, number> {
  const created = new Map(projects.map((p) => [p.id, p.createdAt.getTime()]));
  const first = new Map<string, number>();
  for (const e of events) {
    const c = created.get(e.projectId);
    if (c === undefined) continue;
    const days = Math.max(0, (e.at.getTime() - c) / DAY_MS);
    const prev = first.get(e.projectId);
    if (prev === undefined || days < prev) first.set(e.projectId, days);
  }
  return first;
}

export function dreamToReality(
  projects: { id: string; createdAt: Date }[],
  gateContinues: { projectId: string; at: Date }[],
  verifiedDelivered: { projectId: string; at: Date }[],
  now: Date,
): DreamToReality {
  const gate = daysToFirst(projects, gateContinues);
  const impact = daysToFirst(projects, verifiedDelivered);
  const knowable = projects.filter((p) => p.createdAt.getTime() + DREAM_GATE_DAYS * DAY_MS <= now.getTime());
  const round = (n: number | null) => (n === null ? null : Math.round(n));
  return {
    projects: projects.length,
    gate: {
      reached: gate.size,
      medianDays: round(median([...gate.values()])),
      knowable: knowable.length,
      withinDays: knowable.filter((p) => (gate.get(p.id) ?? Infinity) <= DREAM_GATE_DAYS).length,
    },
    impact: { reached: impact.size, medianDays: round(median([...impact.values()])) },
  };
}

// Published projects with at least `minPeople` different people active in
// them, per week.
export function activeProjectsByWeek(activity: Activity[], publishedIds: Set<string>, weeks: Date[], minPeople = 2): number[] {
  return weeks.map((week) => {
    const end = week.getTime() + WEEK_MS;
    const people = new Map<string, Set<string>>();
    for (const a of activity) {
      if (!a.projectId || !publishedIds.has(a.projectId) || a.at < week || a.at.getTime() >= end) continue;
      if (!people.has(a.projectId)) people.set(a.projectId, new Set());
      people.get(a.projectId)!.add(a.userId);
    }
    return [...people.values()].filter((s) => s.size >= minPeople).length;
  });
}

// What anyone did in a project, from `since`: the activity log, project chat
// and offers to help with a first task.
async function loadActivity(since: Date, agentIds: string[], userIds?: string[]): Promise<Activity[]> {
  const byUser = userIds ? { in: userIds } : { notIn: agentIds };
  const [events, messages, offers] = await Promise.all([
    prisma.activityEvent.findMany({ where: { createdAt: { gte: since }, userId: byUser }, select: { userId: true, projectId: true, createdAt: true } }),
    prisma.message.findMany({
      where: { createdAt: { gte: since }, isAi: false, authorId: byUser, room: { projectId: { not: null } } },
      select: { authorId: true, createdAt: true, room: { select: { projectId: true } } },
    }),
    prisma.taskOffer.findMany({
      where: { createdAt: { gte: since }, userId: byUser },
      select: { userId: true, createdAt: true, card: { select: { project: { select: { id: true } } } } },
    }),
  ]);
  return [
    ...events.map((e) => ({ userId: e.userId, projectId: e.projectId, at: e.createdAt })),
    ...messages.map((m) => ({ userId: m.authorId, projectId: m.room.projectId, at: m.createdAt })),
    ...offers.map((o) => ({ userId: o.userId, projectId: o.card.project?.id ?? null, at: o.createdAt })),
  ].filter((a) => !agentIds.includes(a.userId));
}

// The doors (#707): per week, how often the start page was shown, how often
// someone started on a dream in its dream box, opened Drömguiden, or looked
// at the open tasks. Page views, not people: nothing tells two visits by
// the same person apart, by design (beslut 5).
export const DOOR_PAGES = {
  start: "/",
  dreamBox: VISIT_EVENTS["dream-box-started"],
  guide: "/projects/new",
  // Förverkliga opens on the tasks; they had a page of their own until #1117.
  tasks: "/forverkliga",
} as const;

export type DoorRow = { week: Date } & Record<keyof typeof DOOR_PAGES, number>;

export function doorsByWeek(visits: { day: Date; page: string; count: number }[], weeks: Date[]): DoorRow[] {
  const keys = Object.keys(DOOR_PAGES) as (keyof typeof DOOR_PAGES)[];
  const rows = weeks.map((week) => ({ week, ...Object.fromEntries(keys.map((k) => [k, 0])) }) as DoorRow);
  const byWeek = new Map(rows.map((r) => [r.week.getTime(), r]));
  for (const v of visits) {
    const row = byWeek.get(weekStart(v.day).getTime());
    if (!row) continue;
    for (const k of keys) if (DOOR_PAGES[k] === (v.page === "/micro-tasks" ? DOOR_PAGES.tasks : v.page)) row[k] += v.count;
  }
  return rows;
}

// Pilot data at the Lansering gate (#707): of the projects that have taken
// the gate (any outcome), how many have at least one success criterion with
// an outcome. Read from the evaluation as it is now; nothing stores what it
// looked like on the day of the decision.
export function pilotDataAtGate(
  decidedSlugs: Iterable<string>,
  evaluations: { projectSlug: string; successCriteria: string | null; criteriaResults: unknown }[],
): { decided: number; withData: number } {
  const decided = new Set(decidedSlugs);
  const withData = evaluations.filter(
    (e) => decided.has(e.projectSlug) && resultsFor(parseCriteria(e.successCriteria), e.criteriaResults).some((r) => r.outcome !== null),
  ).length;
  return { decided: decided.size, withData };
}

export type EventSummary = { code: string; title: string; startsAt: Date | null; people: number; dreams: number; firstTasks: number; helped: number };

export type Metrics = {
  weeks: Date[];
  funnel: FunnelRow[];
  dreamToReality: DreamToReality;
  // Published projects with at least two people active, per week.
  twoActive: number[];
  doors: DoorRow[];
  pilotGate: { decided: number; withData: number };
  events: EventSummary[];
};

export async function getMetrics(now = new Date()): Promise<Metrics> {
  const weeks = recentWeeks(now);
  const start = weeks[0];
  const agents = [...(await agentUserIds())];

  const users = await prisma.user.findMany({ where: { createdAt: { gte: start }, id: { notIn: agents } }, select: { id: true, createdAt: true } });
  const ids = users.map((u) => u.id);

  const [ownedProjects, offers, claimed, cohortActivity, recentActivity, published, events, allProjects, gateContinues, verifiedDelivered] = await Promise.all([
    prisma.project.findMany({
      where: { ownerId: { in: ids } },
      select: { ownerId: true, kanbanCards: { where: { openToPublic: true }, select: { id: true }, take: 1 } },
    }),
    prisma.taskOffer.findMany({ where: { userId: { in: ids } }, select: { userId: true, card: { select: { project: { select: { ownerId: true } } } } } }),
    prisma.kanbanCard.findMany({
      where: { openToPublic: true, claimedAt: { not: null }, assigneeId: { in: ids } },
      select: { assigneeId: true, project: { select: { ownerId: true } } },
    }),
    loadActivity(new Date(start.getTime() + ACTIVE_FROM_DAY * DAY_MS), agents, ids),
    loadActivity(start, agents),
    prisma.project.findMany({ where: PUBLIC_PROJECT_WHERE, select: { id: true } }),
    prisma.event.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { code: true, title: true, startsAt: true, actions: { select: { userId: true, type: true } } },
    }),
    // Every project that isn't removed or GoodTribes' own (agents).
    prisma.project.findMany({ where: { removedAt: null, ownerId: { notIn: agents } }, select: { id: true, createdAt: true } }),
    prisma.phaseGateDecision.findMany({ where: { fromPhase: { in: ["IDEA", "SPRINT"] }, outcome: "CONTINUE" }, select: { projectId: true, createdAt: true } }),
    prisma.impactReport.findMany({ where: { kind: "DELIVERED", verifiedAt: { not: null }, rejectedAt: null }, select: { projectId: true, verifiedAt: true } }),
  ]);
  const [doorVisits, launchGates] = await Promise.all([
    prisma.pageVisit.findMany({
      where: { day: { gte: stockholmDay(start) }, page: { in: Object.values(DOOR_PAGES) } },
      select: { day: true, page: true, count: true },
    }),
    prisma.phaseGateDecision.findMany({
      where: { fromPhase: "PRODUCTION", project: { removedAt: null, ownerId: { notIn: agents } } },
      select: { project: { select: { slug: true } } },
    }),
  ]);
  const launchSlugs = [...new Set(launchGates.map((g) => g.project.slug))];
  const evaluations = launchSlugs.length
    ? await prisma.pilotEvaluation.findMany({ where: { projectSlug: { in: launchSlugs } }, select: { projectSlug: true, successCriteria: true, criteriaResults: true } })
    : [];

  const dreamed = new Set(ownedProjects.map((p) => p.ownerId));
  const openedTask = new Set(ownedProjects.filter((p) => p.kanbanCards.length > 0).map((p) => p.ownerId));
  // Helping someone else: an offer or a taken first task in a project that isn't your own.
  const helped = new Set([
    ...offers.filter((o) => o.card.project && o.card.project.ownerId !== o.userId).map((o) => o.userId),
    ...claimed.filter((c) => c.assigneeId && c.project && c.project.ownerId !== c.assigneeId).map((c) => c.assigneeId!),
  ]);

  return {
    weeks,
    funnel: cohortFunnel(users, { dreamed, openedTask, helped }, cohortActivity, weeks, now),
    dreamToReality: dreamToReality(
      allProjects,
      gateContinues.map((g) => ({ projectId: g.projectId, at: g.createdAt })),
      verifiedDelivered.map((r) => ({ projectId: r.projectId, at: r.verifiedAt! })),
      now,
    ),
    twoActive: activeProjectsByWeek(recentActivity, new Set(published.map((p) => p.id)), weeks),
    doors: doorsByWeek(doorVisits, weeks),
    pilotGate: pilotDataAtGate(launchSlugs, evaluations),
    events: events.map((e) => {
      const distinct = (types: string[]) => new Set(e.actions.filter((a) => types.includes(a.type)).map((a) => a.userId)).size;
      return {
        code: e.code,
        title: e.title,
        startsAt: e.startsAt,
        people: new Set(e.actions.map((a) => a.userId)).size,
        dreams: distinct(["DREAM"]),
        firstTasks: distinct(["FIRST_TASK"]),
        helped: distinct(["OFFER", "TAKE"]),
      };
    }),
  };
}
