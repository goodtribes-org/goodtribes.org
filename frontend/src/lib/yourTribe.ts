import { prisma } from "@/lib/prisma";
import { PROJECT_LEAD_ROLES } from "@/lib/authz";
import { getProjectJourney } from "@/lib/projectJourney";
import { toDisplayPhase, type ProjectPhaseValue } from "@/lib/projectPhase";
import { PULSE_PHASES, pulseDue, pulseLookback } from "@/lib/impactPulse";
import { daysSince, updateDue } from "@/lib/projectUpdates";
import { todoKey } from "@/lib/remindLaterRules";
import { parseReviewTarget, reviewDue } from "@/lib/pageReviewRules";
import { countInboxBeyondTodos } from "@/lib/projectInbox";

// A logged-in member's own view, answering two questions — what should I do
// ("Att göra"), and are my projects moving or standing still (the pulse). Used
// by the personal bar along the bottom of every page (via /api/me/panel) and
// by Mitt GoodTribes' overview.

export const PULSE_WEEKS = 4;
// Last activity within MOVING_DAYS → "I rörelse"; within SLOWING_DAYS →
// "Saktar in"; older or none → "Står still".
export const MOVING_DAYS = 7;
export const SLOWING_DAYS = 14;
const MAX_TODOS = 7;
const MAX_NEXT_STEPS = 4;
const DAY = 24 * 60 * 60 * 1000;

export type PulseStatus = "moving" | "slowing" | "still";

export type TodoItem =
  | { kind: "task"; id: string; title: string; project: string; href: string; due: Date | null; overdue: boolean }
  | { kind: "joinRequest"; id: string; name: string | null; project: string; href: string }
  // step is a ProjectPhaseChecklist key (translated in the UI)
  | { kind: "nextStep"; id: string; project: string; step: string; href: string; projectStill: boolean }
  // A draft you lead that has waited a while (#226): a nudge to publish it.
  | { kind: "draft"; id: string; project: string; href: string; days: number }
  // Impactpuls (#335): once a month from Lansering on, "Hur gick det?".
  | { kind: "impactPulse"; id: string; project: string; href: string }
  // Projektuppdatering (#469): leads, when nobody has written for 14 days.
  | { kind: "projectUpdate"; id: string; project: string; href: string; days: number | null }
  // Sidor som hålls aktuella (#487): a document you answer for, six months on.
  // doc: "wiki" (title = the page's title), "leanCanvas" or "impactModel".
  | { kind: "pageReview"; id: string; project: string; href: string; doc: "wiki" | "leanCanvas" | "impactModel"; title: string | null }
  // Förslag som väntar (#597): leads, how many proposed changes wait in a project.
  | { kind: "proposals"; id: string; project: string; href: string; count: number }
  // En Att göra (steg B, #687): the rest of a lead's project inbox, one row per project.
  | { kind: "inbox"; id: string; project: string; href: string; count: number };

// How long a draft waits before "Att göra" nudges its leads to publish it.
export const DRAFT_NUDGE_DAYS = 7;

export type LastEvent =
  | { type: "activity"; who: string | null; activityType: string; title?: string; tool?: string; at: Date }
  | { type: "message"; who: string | null; at: Date }
  | { type: "blogPost"; who: string | null; title: string; at: Date };

export function pulseStatus(lastAt: Date | null, now: number): PulseStatus {
  if (!lastAt) return "still";
  const days = (now - lastAt.getTime()) / DAY;
  return days <= MOVING_DAYS ? "moving" : days <= SLOWING_DAYS ? "slowing" : "still";
}

// Counts per week, oldest first, the last bucket ending now.
export function weeklyCounts(dates: Date[], now: number, weeks = PULSE_WEEKS): number[] {
  return Array.from({ length: weeks }, (_, i) => {
    const end = now - (weeks - 1 - i) * 7 * DAY;
    const start = end - 7 * DAY;
    return dates.filter((d) => d.getTime() > start && d.getTime() <= end).length;
  });
}

// Overdue tasks, then tasks due within 3 days, join requests waiting for an
// answer, next steps in projects you lead (standing-still ones first — a
// nudge helps most there), then other tasks.
function todoRank(t: TodoItem, now: number): number {
  if (t.kind === "task") {
    if (t.overdue) return 0;
    if (t.due && t.due.getTime() - now <= 3 * DAY) return 1;
    return 5;
  }
  if (t.kind === "joinRequest" || t.kind === "draft" || t.kind === "impactPulse" || t.kind === "projectUpdate" || t.kind === "proposals" || t.kind === "inbox") return 2;
  if (t.kind === "pageReview") return 4;
  return t.projectStill ? 3 : 4;
}

// `lastEvents: false` skips the per-project "latest thing that happened"
// lookups (one query trio per project) — for callers that only need counts
// and statuses, like the bar's badges refreshed on every navigation. Status
// doesn't need them: it only looks back SLOWING_DAYS, well inside the
// PULSE_WEEKS window the weekly counts already cover.
export async function getYourTribe(userId: string, now = Date.now(), { lastEvents: withLastEvents = true } = {}) {
  const since = new Date(now - PULSE_WEEKS * 7 * DAY);
  const liveProject = { hiddenAt: null, archivedAt: null, removedAt: null };

  const memberships = await prisma.projectMember.findMany({
    where: { userId, role: { not: "FOLLOWER" }, project: liveProject },
    select: { role: true, project: { select: { id: true, slug: true, title: true, phase: true, imageUrl: true, publishedAt: true, createdAt: true, updateSnoozedUntil: true } } },
  });
  const projects = memberships.map((m) => ({ ...m.project, isLead: (PROJECT_LEAD_ROLES as string[]).includes(m.role) }));
  const ids = projects.map((p) => p.id);
  const slugs = projects.map((p) => p.slug);
  const leadIds = projects.filter((p) => p.isLead).map((p) => p.id);
  const pulseIds = projects.filter((p) => PULSE_PHASES.includes(p.phase)).map((p) => p.id);

  const leadSlugs = projects.filter((p) => p.isLead && p.publishedAt).map((p) => p.slug);

  const [tasks, joinRequests, unreadNotifications, newKudos, events, messages, posts, impactPulses, lastPosts, lastEvents] = await Promise.all([
    prisma.kanbanCard.findMany({
      where: { assigneeId: userId, column: { not: "DONE" }, project: liveProject },
      select: { id: true, title: true, dueDate: true, project: { select: { slug: true, title: true } } },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }],
      take: 20,
    }),
    leadIds.length
      ? prisma.projectJoinRequest.findMany({
          where: { projectId: { in: leadIds }, status: "pending" },
          select: { id: true, user: { select: { name: true } }, project: { select: { slug: true, title: true } } },
          orderBy: { createdAt: "asc" },
        })
      : Promise.resolve([]),
    prisma.notification.count({ where: { userId, read: false, shownAt: { lte: new Date(now) } } }),
    prisma.kudos.count({ where: { toUserId: userId, createdAt: { gte: new Date(now - 7 * DAY) } } }),
    // Pulse sources over the last PULSE_WEEKS: project events, project chat, blog posts.
    ids.length
      ? prisma.activityEvent.findMany({ where: { projectId: { in: ids }, createdAt: { gte: since } }, select: { projectId: true, createdAt: true } })
      : Promise.resolve([]),
    ids.length
      ? prisma.message.findMany({ where: { room: { projectId: { in: ids } }, createdAt: { gte: since } }, select: { createdAt: true, room: { select: { projectId: true } } } })
      : Promise.resolve([]),
    slugs.length
      ? prisma.blogPost.findMany({ where: { projectSlug: { in: slugs }, createdAt: { gte: since } }, select: { projectSlug: true, createdAt: true } })
      : Promise.resolve([]),
    pulseIds.length
      ? prisma.impactPulse.findMany({
          where: { projectId: { in: pulseIds }, createdAt: { gte: pulseLookback(now) } },
          select: { projectId: true, note: true, imageUrl: true, impactUpdateId: true, snoozedUntil: true, createdAt: true },
        })
      : Promise.resolve([]),
    // The latest post of each published project you lead, of any age (#469).
    leadSlugs.length
      ? prisma.blogPost.groupBy({ by: ["projectSlug"], where: { projectSlug: { in: leadSlugs } }, _max: { createdAt: true } })
      : Promise.resolve([]),
    // The latest thing that happened in each project, of any age.
    Promise.all(
      (withLastEvents ? projects : []).map(async (p) => {
        const [a, m, b] = await Promise.all([
          prisma.activityEvent.findFirst({ where: { projectId: p.id }, orderBy: { createdAt: "desc" }, select: { type: true, payload: true, createdAt: true, user: { select: { name: true } } } }),
          prisma.message.findFirst({ where: { room: { projectId: p.id } }, orderBy: { createdAt: "desc" }, select: { createdAt: true, author: { select: { name: true } } } }),
          prisma.blogPost.findFirst({ where: { projectSlug: p.slug }, orderBy: { createdAt: "desc" }, select: { title: true, body: true, createdAt: true, author: { select: { name: true } } } }),
        ]);
        const candidates: LastEvent[] = [];
        if (a) {
          const payload = a.payload as { title?: string; tool?: string } | null;
          candidates.push({ type: "activity", who: a.user.name, activityType: a.type, title: payload?.title, tool: payload?.tool, at: a.createdAt });
        }
        if (m) candidates.push({ type: "message", who: m.author.name, at: m.createdAt });
        if (b) candidates.push({ type: "blogPost", who: b.author.name, title: b.title || (b.body.length > 60 ? `${b.body.slice(0, 59)}…` : b.body), at: b.createdAt });
        candidates.sort((x, y) => y.at.getTime() - x.at.getTime());
        return [p.id, candidates[0] ?? null] as const;
      }),
    ),
  ]);

  const datesByProject = new Map<string, Date[]>(ids.map((id) => [id, []]));
  const idBySlug = new Map(projects.map((p) => [p.slug, p.id]));
  for (const e of events) datesByProject.get(e.projectId!)?.push(e.createdAt);
  for (const m of messages) datesByProject.get(m.room.projectId!)?.push(m.createdAt);
  for (const b of posts) datesByProject.get(idBySlug.get(b.projectSlug)!)?.push(b.createdAt);
  const lastByProject = new Map(lastEvents);

  const pulse = projects
    .map((p) => {
      const last = lastByProject.get(p.id) ?? null;
      const dates = datesByProject.get(p.id) ?? [];
      const weeks = weeklyCounts(dates, now);
      const recentAt = dates.length ? Math.max(...dates.map((d) => d.getTime())) : 0;
      return {
        id: p.id, slug: p.slug, title: p.title, imageUrl: p.imageUrl, isLead: p.isLead,
        phase: toDisplayPhase(p.phase as ProjectPhaseValue),
        weeks, total: weeks.reduce((s, n) => s + n, 0), last, recentAt,
        // A project nothing has happened in yet counts from its start, so a
        // project created today isn't "Står still".
        status: pulseStatus(last?.at ?? (recentAt ? new Date(recentAt) : p.createdAt), now),
      };
    })
    // Most active first — seeing the projects that move is encouraging. Only
    // window data decides the order, so it's the same with or without
    // lastEvents (and the bar's count matches its list).
    .sort((a, b) => b.total - a.total || b.recentAt - a.recentAt || a.title.localeCompare(b.title));

  // Next step in projects you lead (the most active ones, up to MAX_NEXT_STEPS).
  const steps = await Promise.all(
    pulse.filter((p) => p.isLead).slice(0, MAX_NEXT_STEPS).map(async (p): Promise<TodoItem | null> => {
      const journey = await getProjectJourney({ id: p.id, slug: p.slug, phase: p.phase });
      if (!journey.nextStepKey || !journey.nextStepHref) return null;
      return { kind: "nextStep", id: `step-${p.id}`, project: p.title, step: journey.nextStepKey, href: journey.nextStepHref, projectStill: p.status === "still" };
    }),
  );

  // Sidor som hålls aktuella (#487): documents you answer for that are due a look.
  const reviews = ids.length
    ? (await prisma.pageReview.findMany({ where: { ownerId: userId, projectId: { in: ids } }, select: { id: true, projectId: true, target: true, ownerId: true, ownerSince: true, reviewedAt: true } }))
        .filter((r) => reviewDue(r, new Date(now)))
    : [];
  const wikiIds = reviews.map((r) => parseReviewTarget(r.target)).flatMap((t) => (t?.kind === "wiki" ? [t.pageId] : []));
  const wikiPages = wikiIds.length
    ? await prisma.wikiPage.findMany({ where: { id: { in: wikiIds }, hiddenAt: null }, select: { id: true, slug: true, title: true } })
    : [];
  const reviewTodos = reviews.flatMap((r): TodoItem[] => {
    const p = projects.find((x) => x.id === r.projectId);
    const t = parseReviewTarget(r.target);
    if (!p || !t) return [];
    if (t.kind === "wiki") {
      const page = wikiPages.find((w) => w.id === t.pageId);
      return page ? [{ kind: "pageReview", id: r.id, project: p.title, href: `/projects/${p.slug}/wiki/${page.slug}`, doc: "wiki", title: page.title }] : [];
    }
    return [{ kind: "pageReview", id: r.id, project: p.title, href: `/projects/${p.slug}/${t.kind === "leanCanvas" ? "lean-canvas" : "impact-model"}`, doc: t.kind, title: null }];
  });

  // Förslag som väntar (#597): one row per project you lead, with the count.
  const waitingProposals = leadIds.length
    ? await prisma.projectRevision.groupBy({ by: ["projectId"], where: { projectId: { in: leadIds }, status: "PENDING" }, _count: { _all: true } })
    : [];
  const proposalTodos = waitingProposals.flatMap((r): TodoItem[] => {
    const p = projects.find((x) => x.id === r.projectId);
    return p ? [{ kind: "proposals", id: `proposals-${p.id}`, project: p.title, href: `/projects/${p.slug}/changes`, count: r._count._all }] : [];
  });

  // En Att göra (steg B, #687): what else waits in each led project's inbox
  // (sign-ups on first tasks, questions and objections, form answers).
  const inboxTodos = (
    await Promise.all(
      projects
        .filter((p) => p.isLead)
        .map(async (p): Promise<TodoItem | null> => {
          const count = await countInboxBeyondTodos({ id: p.id, slug: p.slug }, userId);
          return count > 0 ? { kind: "inbox", id: `inbox-${p.id}`, project: p.title, href: `/projects/${p.slug}/inkorg`, count } : null;
        }),
    )
  ).filter((t): t is TodoItem => !!t);

  // Påminn senare (#485): rows this person pushed are hidden until then.
  const snoozed = new Set(
    (await prisma.todoSnooze.findMany({ where: { userId, until: { gt: new Date(now) } }, select: { key: true } })).map((r) => r.key),
  );

  const todos: TodoItem[] = [
    ...tasks.map((t): TodoItem => ({
      kind: "task", id: t.id, title: t.title, project: t.project.title, href: `/projects/${t.project.slug}/tasks?card=${t.id}`,
      due: t.dueDate, overdue: !!t.dueDate && t.dueDate.getTime() < now,
    })),
    ...joinRequests.map((r): TodoItem => ({ kind: "joinRequest", id: r.id, name: r.user.name, project: r.project.title, href: `/projects/${r.project.slug}/members` })),
    // Like join requests, they wait for a lead's answer (#597).
    ...proposalTodos,
    ...inboxTodos,
    ...steps.filter((s): s is TodoItem => !!s),
    ...projects
      .filter((p) => p.isLead && !p.publishedAt && now - p.createdAt.getTime() >= DRAFT_NUDGE_DAYS * DAY)
      .map((p): TodoItem => ({ kind: "draft", id: `draft-${p.id}`, project: p.title, href: `/projects/${p.slug}`, days: Math.floor((now - p.createdAt.getTime()) / DAY) })),
    // The whole team sees it; one answer (or snooze) clears it for everyone.
    ...projects
      .filter((p) => pulseDue(p.phase, impactPulses.filter((r) => r.projectId === p.id), now))
      .map((p): TodoItem => ({ kind: "impactPulse", id: `pulse-${p.id}`, project: p.title, href: `/projects/${p.slug}/puls` })),
    // Every lead sees it; one update (or snooze) clears it for all of them.
    ...projects
      .filter((p) => p.isLead)
      .map((p) => ({ p, lastPostAt: lastPosts.find((r) => r.projectSlug === p.slug)?._max.createdAt ?? null }))
      .filter(({ p, lastPostAt }) => updateDue({ publishedAt: p.publishedAt, updateSnoozedUntil: p.updateSnoozedUntil, lastPostAt }, now))
      .map(({ p, lastPostAt }): TodoItem => ({
        kind: "projectUpdate", id: `update-${p.id}`, project: p.title, href: `/projects/${p.slug}/updates/new`,
        // null = never written an update (days since publishing would read as "the last one").
        days: lastPostAt ? daysSince(lastPostAt, now) : null,
      })),
    ...reviewTodos,
  ]
    .filter((t) => !snoozed.has(todoKey(t)))
    .sort((a, b) => todoRank(a, now) - todoRank(b, now));

  return {
    unreadNotifications,
    newKudos,
    todos: todos.slice(0, MAX_TODOS),
    todoTotal: todos.length,
    pulse,
  };
}

export type YourTribeData = Awaited<ReturnType<typeof getYourTribe>>;
