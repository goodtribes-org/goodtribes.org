import { prisma } from "@/lib/prisma";
import { isLeadRole } from "@/lib/authz";
import { pageColor } from "@/lib/projectColor";
import { toDisplayPhase, type ProjectPhaseValue } from "@/lib/projectPhase";
import { cardWorth } from "@/lib/projectTimeline";
import { finishOnCard } from "@/lib/taskCardRules";
import { getWaitingOnMe } from "@/lib/waitingOnMe";
import { stockholmTime } from "@/lib/fundingCalls/types";
import { dayColors } from "@/lib/dayColors";
import { buildDay, dayKey, dayOf, place, withFirst, type DayBox, type DayItem } from "@/lib/myDayRules";
import type { WaitingKind } from "@/lib/waitingOnMeRules";
import { mayFinish } from "@/lib/ownApprovalRules";

// Min dag (#988): every open card of mine in every project, the points I put
// on projects' lists, my own private notes and what waits for my answer. Only
// reads; what I decide about them (#1044) is saved by day-actions.ts.

const live = { hiddenAt: null, archivedAt: null, removedAt: null };
const projectSelect = { slug: true, title: true, phase: true, storyColor: true, sdgGoals: true } as const;

export type MyDayItem = DayItem & {
  project: { slug: string; title: string; color: string };
  phase: string | null;
  stepKey: string | null;
  worth: number;
  href: string;
  /** A mirrored GitHub card is read-only here. */
  locked: boolean;
  /** A lead's own card is done at once; everyone else's waits for approval (#1000). */
  /** Done at once when I finish it; otherwise someone else approves it (#1113). */
  alone: boolean;
  /** What is to be done, read again when it is handed in (#1121). */
  what: string | null;
  /** For an answer: what kind of question it is, and how many it stands for. */
  answer?: { kind: WaitingKind; count: number };
  /** Finishing is asked on the card itself (finishOnCard). */
  onCard: boolean;
};

export async function getMyDay(userId: string, email: string | null | undefined, now = new Date()) {
  const today = dayOf(now);
  const midnight = stockholmTime(`${today}T00:00:00`) ?? now;
  const [cards, points, notes, putOff, waiting, choiceRows, plan, memberships, doneCards, doneNotes] = await Promise.all([
    prisma.kanbanCard.findMany({
      where: { assigneeId: userId, column: { not: "DONE" }, project: live },
      select: { id: true, title: true, description: true, dueDate: true, column: true, phase: true, stepKey: true, priority: true, lockedTokenValue: true, handedInAt: true, needsHelpAt: true, awaitingDecisionAt: true, source: true, assigneeId: true, createdById: true, forManyFromId: true, subtasks: { select: { done: true, completedById: true } }, project: { select: { ...projectSelect, ownerId: true, members: { where: { userId, role: { not: "FOLLOWER" } }, select: { role: true, mayApproveOwn: true } } } } },
      orderBy: { updatedAt: "desc" },
      take: 1000,
    }),
    prisma.todoItem.findMany({
      where: { createdById: userId, done: false, project: { ...live, members: { some: { userId, role: { not: "FOLLOWER" } } } } },
      select: { id: true, title: true, dueDate: true, project: { select: projectSelect } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.personalTodo.findMany({
      where: { userId, doneAt: null, project: live },
      select: { id: true, text: true, project: { select: projectSelect } },
      orderBy: { createdAt: "asc" },
      take: 200,
    }),
    prisma.todoSnooze.findMany({ where: { userId, until: { gt: now } }, select: { key: true, until: true } }),
    getWaitingOnMe(userId, email, now, { all: true }),
    prisma.dayChoice.findMany({ where: { userId }, select: { key: true, box: true } }),
    prisma.dayPlan.findUnique({ where: { userId } }),
    prisma.projectMember.findMany({ where: { userId, role: { not: "FOLLOWER" }, project: live }, select: { project: { select: { id: true, ...projectSelect } } }, orderBy: [{ joinedAt: "asc" }, { id: "asc" }] }),
    // What I finished today stays, ticked, until tomorrow.
    prisma.activityEvent.findMany({ where: { userId, type: "task_completed", createdAt: { gte: midnight } }, select: { payload: true } }).then((events) =>
      prisma.kanbanCard.findMany({
        where: { assigneeId: userId, column: "DONE", project: live, OR: [{ handedInAt: { gte: midnight } }, { id: { in: events.flatMap((e) => { const id = (e.payload as { cardId?: unknown } | null)?.cardId; return typeof id === "string" ? [id] : []; }) } }] },
        select: { id: true, title: true, dueDate: true, priority: true, lockedTokenValue: true, source: true, project: { select: projectSelect } },
        orderBy: { updatedAt: "asc" },
        take: 30,
      })),
    prisma.personalTodo.findMany({ where: { userId, doneAt: { gte: midnight }, project: live }, select: { id: true, text: true, project: { select: projectSelect } }, orderBy: { doneAt: "asc" }, take: 30 }),
  ]);
  const choices = new Map(choiceRows.map((r) => [r.key, r.box.toLowerCase() as DayBox]));

  // A card of mine that also waits for my answer is one thing to do, not two:
  // the question stands, except my own cry for help, which I can't answer.
  const own = new Map(cards.map((c) => [c.id, c]));
  const cardOf = (key: string) => own.get(key.slice(key.indexOf(":") + 1));
  const decide = waiting.decide.filter((r) => !(r.kind === "help" && cardOf(r.key)));
  const asked = new Set(decide.filter((r) => ["awaiting", "answered"].includes(r.kind)).flatMap((r) => cardOf(r.key)?.id ?? []));

  // Every project the numbers can belong to, each with a colour of its own.
  // Mine first, then one I only have a card in (an open first task).
  type P = { slug: string; title: string; storyColor: string | null; sdgGoals: number[] };
  const mine = memberships.map((m) => m.project);
  const all = new Map<string, P>([...mine, ...[...cards, ...points, ...notes, ...doneCards, ...doneNotes].map((x) => x.project)].map((p) => [p.slug, p]));
  const colors = dayColors([...all.values()].map((p) => ({ slug: p.slug, color: pageColor(p) })));
  const project = (p: P) => ({ slug: p.slug, title: p.title, color: colors.get(p.slug)! });
  const plain = { what: null, column: null, priority: null, needsHelp: false, awaiting: false, phaseNow: false, phase: null, stepKey: null, worth: 0, locked: false, alone: false, onCard: false };
  // Handed in today is done for me, even while it waits for someone else.
  const handedIn = cards.filter((c) => c.column === "REVIEW" && c.handedInAt && c.handedInAt >= midnight);
  const alone = (c: (typeof cards)[number]) => {
    const m = c.project.members[0];
    return !!m && mayFinish(c, { userId, isLead: isLeadRole(m.role), mayOwn: m.mayApproveOwn || c.project.ownerId === userId });
  };
  const items: MyDayItem[] = [
    ...decide.map((r) => {
      const slug = r.href.split("/")[2]?.split(/[?#]/)[0] ?? "";
      const p = all.get(slug);
      return { ...plain, kind: "answer" as const, id: r.key, title: r.title, due: null, project: p ? project(p) : { slug, title: r.project, color: "#12486C" }, href: `${r.href}${r.href.includes("?") ? "&" : "?"}fran=mitt`, answer: { kind: r.kind, count: r.count ?? 1 } };
    }),
    ...cards.filter((c) => !asked.has(c.id) && !handedIn.includes(c)).map((c) => ({
      kind: "task" as const, id: c.id, title: c.title, what: c.description, due: c.dueDate, column: c.column, priority: c.priority,
      needsHelp: !!c.needsHelpAt, awaiting: !!c.awaitingDecisionAt,
      phaseNow: !!c.phase && toDisplayPhase(c.phase as ProjectPhaseValue) === toDisplayPhase(c.project.phase as ProjectPhaseValue),
      phase: c.phase, stepKey: c.stepKey, worth: c.source === "github" ? 0 : cardWorth(c), locked: c.source === "github", alone: alone(c), onCard: finishOnCard(c.subtasks, userId, alone(c)),
      project: project(c.project), href: `/projects/${c.project.slug}/tasks?card=${c.id}&fran=mitt`,
    })),
    ...points.map((x) => ({ ...plain, kind: "item" as const, id: x.id, title: x.title, due: x.dueDate, project: project(x.project), href: `/projects/${x.project.slug}/calendar` })),
    ...notes.map((x) => ({ ...plain, kind: "own" as const, id: x.id, title: x.text, due: null, project: project(x.project), href: `/projects/${x.project.slug}/arbetsyta` })),
  ];
  const day = withFirst(buildDay(items, new Map(putOff.map((r) => [r.key, r.until])), now, choices));
  const finished = [
    ...[...handedIn, ...doneCards].map((c) => ({ ...plain, kind: "task" as const, id: c.id, title: c.title, due: c.dueDate, priority: c.priority, worth: c.source === "github" ? 0 : cardWorth(c), review: handedIn.some((h) => h.id === c.id), project: project(c.project), href: `/projects/${c.project.slug}/tasks?card=${c.id}&fran=mitt` })),
    ...doneNotes.map((x) => ({ ...plain, kind: "own" as const, id: x.id, title: x.text, due: null, review: false, project: project(x.project), href: `/projects/${x.project.slug}/arbetsyta` })),
  ].map((x) => ({ ...x, box: choices.get(dayKey(x)) ?? place(x, now)[0] }));
  // The one number (Väntar på mig): the real one, also past the rows fetched.
  const invites = waiting.byKind.invite ?? 0;
  const fresh = plan?.day === today ? plan : null;
  return {
    day,
    finished,
    decideTotal: waiting.total - invites - (waiting.decide.length - decide.length),
    request: waiting.request,
    empty: items.length + finished.length + waiting.total === 0,
    projects: mine.map((p) => ({ id: p.id, ...project(p) })),
    goal: fresh?.goal ?? "",
    stars: fresh?.stars ?? [],
  };
}
export type MyDay = Awaited<ReturnType<typeof getMyDay>>;
