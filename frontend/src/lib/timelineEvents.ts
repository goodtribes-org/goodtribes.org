import type { ProjectPhase } from "@prisma/client";
import { getFormatter, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { agentUserIds } from "@/lib/aiAgents";
import { cardPhaseFor } from "@/lib/phaseWork";
import { DISPLAY_PHASES, phaseIndex } from "@/lib/projectPhase";
import type { WorkReader } from "@/lib/openWork";
import { nextVisit, swedishDay, unread, type TimelineEvent, type TimelinePhaseMark, type TimelineWho } from "@/lib/timelineRules";

// The timeline week by week (#996): what has happened and what is planned,
// read from what the project already keeps. Nothing of its own is stored. A
// finished task without a known day is left out here; it is in "Fas och steg".
// Someone outside the team gets what happened, and why and who only for a
// decision made in the open: the rest is left out here, so it isn't in the
// page's data either.

const person = { select: { id: true, name: true, image: true } } as const;

export async function getTimelineEvents(
  project: { id: string; slug: string; phase: ProjectPhase },
  locale: string,
  reader: WorkReader,
): Promise<{ events: TimelineEvent[]; phases: TimelinePhaseMark[]; start: string; today: string }> {
  const forTeam = reader.inside;
  const [t, tPhase, tGate, format] = await Promise.all([
    getTranslations({ locale, namespace: "TimelineWeeks" }),
    getTranslations({ locale, namespace: "ProjectPhase" }),
    getTranslations({ locale, namespace: "PhaseGate" }),
    getFormatter({ locale }),
  ]);
  const [about, cards, activity, decisions, gates, members, milestones, calendar, updates, results, targets, agents] = await Promise.all([
    prisma.project.findUniqueOrThrow({ where: { id: project.id }, select: { createdAt: true, title: true, ownerId: true, owner: person, initiator: person } }),
    prisma.kanbanCard.findMany({
      where: { projectSlug: project.slug, source: { not: "github" }, column: { not: "BACKLOG" }, OR: [{ column: "DONE" }, { dueDate: { not: null } }] },
      select: { id: true, title: true, column: true, dueDate: true, assignee: person, tokenLedger: { select: { createdAt: true } } },
    }),
    prisma.activityEvent.findMany({
      where: { projectId: project.id, type: { in: ["task_completed", "phase_restarted"] } },
      orderBy: { createdAt: "asc" },
      select: { id: true, type: true, payload: true, createdAt: true, user: person },
    }),
    prisma.projectDecision.findMany({ where: { projectId: project.id }, select: { id: true, title: true, why: true, createdAt: true, decidedBy: person } }),
    prisma.phaseGateDecision.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "asc" }, select: { id: true, fromPhase: true, outcome: true, note: true, decidedById: true, createdAt: true } }),
    prisma.projectMember.findMany({ where: { projectId: project.id, role: { not: "FOLLOWER" }, user: { deletedAt: null } }, select: { id: true, joinedAt: true, user: person } }),
    prisma.milestone.findMany({ where: { projectId: project.id, OR: [{ dueDate: { not: null } }, { completedAt: { not: null } }] }, select: { id: true, title: true, dueDate: true, completedAt: true, status: true } }),
    prisma.calendarEvent.findMany({ where: { projectSlug: project.slug }, select: { id: true, title: true, description: true, startsAt: true, createdBy: person } }),
    prisma.blogPost.findMany({ where: { projectSlug: project.slug }, select: { id: true, title: true, createdAt: true, author: person } }),
    prisma.impactReport.findMany({ where: { projectId: project.id, kind: "DELIVERED", verifiedAt: { not: null } }, select: { id: true, metricDescription: true, metricValue: true, metricUnit: true, valueQualifier: true, verifiedAt: true } }),
    prisma.phaseTarget.findMany({ where: { projectId: project.id }, select: { phase: true, startDate: true, targetDate: true } }),
    agentUserIds(),
  ]);
  const deciders = new Map((gates.length ? await prisma.user.findMany({ where: { id: { in: [...new Set(gates.map((g) => g.decidedById))] } }, ...person }) : []).map((u) => [u.id, u]));

  const now = new Date();
  const today = swedishDay(now);
  const start = swedishDay(about.createdAt);
  const base = `/projects/${project.slug}`;
  const phaseName = (p: ProjectPhase) => tPhase(cardPhaseFor(p));
  const happened = (at: Date) => ({ day: swedishDay(at), at: at.toISOString() });
  const who = (...xs: (TimelineWho | null | undefined)[]) => xs.filter((x): x is TimelineWho => !!x);
  const events: TimelineEvent[] = [
    { id: "start", kind: "start", ...happened(about.createdAt), title: t("started"), note: null, who: who(about.initiator ?? about.owner) },
  ];

  // The last time a card landed in Klart; a card moved back out is not done.
  const finished = new Map<string, { at: Date; by: TimelineWho }>();
  for (const a of activity) {
    const p = (a.payload ?? {}) as { cardId?: unknown; toPhase?: unknown; description?: unknown };
    if (a.type === "task_completed" && typeof p.cardId === "string") finished.set(p.cardId, { at: a.createdAt, by: a.user });
    if (a.type === "phase_restarted" && typeof p.toPhase === "string" && DISPLAY_PHASES.some((d) => d.value === p.toPhase || p.toPhase === "SPRINT"))
      events.push({ id: a.id, kind: "decision", ...happened(a.createdAt), title: t("restarted", { phase: phaseName(p.toPhase as ProjectPhase) }), note: typeof p.description === "string" ? p.description : null, who: who(a.user) });
  }
  for (const c of cards) {
    const href = `${base}/tasks?card=${c.id}&fran=tidslinje`;
    if (c.column === "DONE") {
      const f = finished.get(c.id);
      const at = f?.at ?? c.tokenLedger.map((l) => l.createdAt).sort((a, b) => b.getTime() - a.getTime())[0];
      if (at) events.push({ id: c.id, kind: "done", ...happened(at), title: c.title, note: null, who: who(c.assignee ?? f?.by), href });
    } else if (c.dueDate && swedishDay(c.dueDate) >= today) events.push({ id: c.id, kind: "done", day: swedishDay(c.dueDate), at: null, title: c.title, note: null, who: who(c.assignee), href });
  }
  for (const d of decisions) events.push({ id: d.id, kind: "decision", ...happened(d.createdAt), title: d.title, note: d.why, who: who(d.decidedBy), target: { decisionId: d.id } });
  const phases = DISPLAY_PHASES.map((p) => p.value as ProjectPhase);
  for (const g of gates) {
    const next = phases[phases.indexOf(cardPhaseFor(g.fromPhase)) + 1];
    const title = g.outcome === "CONTINUE" && next ? t("movedOn", { phase: phaseName(next) }) : `${phaseName(g.fromPhase)}: ${tGate(`outcome_${g.outcome}`)}`;
    events.push({ id: g.id, kind: "decision", ...happened(g.createdAt), title, note: g.note, who: who(deciders.get(g.decidedById)), target: { gateDecisionId: g.id } });
  }
  for (const m of members) {
    // The one who started it is in the first event already.
    if (agents.has(m.user.id) || swedishDay(m.joinedAt) === start) continue;
    events.push({ id: m.id, kind: "person", ...happened(m.joinedAt), title: t("joined", { name: m.user.name ?? "?" }), note: null, who: who(m.user), href: `${base}/teamet` });
  }
  for (const m of milestones) {
    if (m.status === "done") {
      if (m.completedAt) events.push({ id: m.id, kind: "milestone", ...happened(m.completedAt), title: m.title, note: null, who: [] });
    } else if (m.dueDate && swedishDay(m.dueDate) >= today) events.push({ id: m.id, kind: "milestone", day: swedishDay(m.dueDate), at: null, title: m.title, note: null, who: [] });
  }
  for (const c of calendar) {
    const past = c.startsAt <= now;
    events.push({ id: c.id, kind: "event", day: swedishDay(c.startsAt), at: past ? c.startsAt.toISOString() : null, title: c.title, note: c.description, who: who(c.createdBy), href: `${base}/calendar` });
  }
  for (const b of updates) events.push({ id: b.id, kind: "update", ...happened(b.createdAt), title: b.title, note: null, who: who(b.author), href: `${base}/updates#post-${b.id}` });
  for (const r of results) {
    const figure = `${r.valueQualifier === "EXACT" ? "" : `${t(`figure.${r.valueQualifier}`)} `}${format.number(r.metricValue)}${r.metricUnit ? ` ${r.metricUnit}` : ""}`;
    events.push({ id: r.id, kind: "result", ...happened(r.verifiedAt!), title: figure, note: r.metricDescription, who: [] });
  }

  // Where each phase began: the day the project was made, and then the gate
  // that led there. What lies ahead has a day only if the team has set one.
  const target = (p: ProjectPhase) => targets.find((x) => cardPhaseFor(x.phase) === p);
  const current = phaseIndex(cardPhaseFor(project.phase));
  const marks = phases.map((phase, i): TimelinePhaseMark => {
    const reached = phaseIndex(phase) <= current;
    const planned = target(phase)?.startDate ?? null;
    if (!reached) {
      const day = planned ?? target(phases[i - 1])?.targetDate;
      return { phase, state: "coming", day: day && swedishDay(day) > today ? swedishDay(day) : null };
    }
    const gate = gates.find((g) => g.outcome === "CONTINUE" && cardPhaseFor(g.fromPhase) === phases[i - 1]);
    const at = i === 0 ? start : gate ? swedishDay(gate.createdAt) : planned ? swedishDay(planned) : null;
    return { phase, state: phaseIndex(phase) === current ? "current" : "done", day: at && at >= start && at <= today ? at : null };
  });
  const end = target(cardPhaseFor(project.phase) as ProjectPhase)?.targetDate;
  const after = phases[phases.indexOf(cardPhaseFor(project.phase)) + 1];
  if (end && after && swedishDay(end) >= today) events.push({ id: "gate", kind: "decision", day: swedishDay(end), at: null, title: t("ready", { phase: phaseName(after) }), note: t("readyNote"), who: [] });

  const shown = events.filter((e) => e.day >= start && (forTeam || e.kind !== "person"));
  const open = (e: TimelineEvent) => !!e.target && !!e.at && reader.reads(new Date(e.at));
  return { events: forTeam ? shown : shown.map((e) => (open(e) ? e : { ...e, note: null, who: [], target: undefined })), phases: marks, start, today };
}

/** From when things are new to the person, or null the first time. Unread: not yet seen on the timeline. */
export async function lastVisitBefore(projectId: string, userId: string): Promise<{ since: Date | null; unread: boolean }> {
  const v = await prisma.projectVisit.findUnique({ where: { projectId_userId: { projectId, userId } } });
  if (!v) return { since: null, unread: false };
  const next = nextVisit(v, new Date());
  return { since: next.sinceAt, unread: unread(next) };
}

/** The person is here now. `read`: they are looking at what is new, on the timeline. */
export async function recordVisit(projectId: string, userId: string, read = false): Promise<void> {
  // Two tabs, or the page and its frame, may write at once: the one who was
  // slower looks again, so a visit is counted once and a "read" is never lost.
  for (let i = 0; i < 3; i++) {
    const now = new Date();
    const v = await prisma.projectVisit.findUnique({ where: { projectId_userId: { projectId, userId } } });
    const next = { ...nextVisit(v, now), ...(read ? { readAt: now } : {}) };
    const { count } = v
      ? await prisma.projectVisit.updateMany({ where: { projectId, userId, seenAt: v.seenAt }, data: next })
      : await prisma.projectVisit.createMany({ data: { projectId, userId, ...next }, skipDuplicates: true });
    if (count) return;
  }
}
