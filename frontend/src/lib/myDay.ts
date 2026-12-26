import { prisma } from "@/lib/prisma";
import { PROJECT_LEAD_ROLES } from "@/lib/authz";
import { pageColor } from "@/lib/projectColor";
import { toDisplayPhase, type ProjectPhaseValue } from "@/lib/projectPhase";
import { cardWorth } from "@/lib/projectTimeline";
import { finishOnCard } from "@/lib/taskCardRules";
import { getWaitingOnMe } from "@/lib/waitingOnMe";
import { buildDay, withFirst, type DayItem } from "@/lib/myDayRules";

// Min dag (#988): every open card of mine in every project, the points I put
// on projects' lists, and my own private notes. Only reads.

const live = { hiddenAt: null, archivedAt: null, removedAt: null };
const projectSelect = { slug: true, title: true, phase: true, storyColor: true, sdgGoals: true } as const;

export type MyDayItem = DayItem & {
  project: { title: string; color: string };
  phase: string | null;
  stepKey: string | null;
  worth: number;
  href: string;
  /** A mirrored GitHub card is read-only here. */
  locked: boolean;
  /** A lead's own card is done at once; everyone else's waits for approval (#1000). */
  isLead: boolean;
  /** Finishing is asked on the card itself (finishOnCard). */
  onCard: boolean;
};

export async function getMyDay(userId: string, email: string | null | undefined, now = new Date()) {
  const [cards, points, notes, putOff, waiting] = await Promise.all([
    prisma.kanbanCard.findMany({
      where: { assigneeId: userId, column: { not: "DONE" }, project: live },
      select: { id: true, title: true, dueDate: true, column: true, phase: true, stepKey: true, priority: true, lockedTokenValue: true, needsHelpAt: true, awaitingDecisionAt: true, source: true, subtasks: { select: { done: true, completedById: true } }, project: { select: { ...projectSelect, members: { where: { userId, role: { in: [...PROJECT_LEAD_ROLES] } }, select: { id: true } } } } },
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
  ]);

  // A card of mine that also waits for my answer is one thing to do, not two:
  // the question stands, except my own cry for help, which I can't answer.
  const own = new Map(cards.map((c) => [c.id, c]));
  const cardOf = (key: string) => own.get(key.slice(key.indexOf(":") + 1));
  const decide = waiting.decide.filter((r) => !(r.kind === "help" && cardOf(r.key)));
  const asked = new Set(decide.filter((r) => ["awaiting", "answered"].includes(r.kind)).flatMap((r) => cardOf(r.key)?.id ?? []));

  const project = (p: { title: string; storyColor: string | null; sdgGoals: number[] }) => ({ title: p.title, color: pageColor(p) });
  const plain = { column: null, priority: null, needsHelp: false, awaiting: false, phaseNow: false, phase: null, stepKey: null, worth: 0, locked: false, isLead: false, onCard: false };
  const items: MyDayItem[] = [
    ...cards.filter((c) => !asked.has(c.id)).map((c) => ({
      kind: "task" as const, id: c.id, title: c.title, due: c.dueDate, column: c.column, priority: c.priority,
      needsHelp: !!c.needsHelpAt, awaiting: !!c.awaitingDecisionAt,
      phaseNow: !!c.phase && toDisplayPhase(c.phase as ProjectPhaseValue) === toDisplayPhase(c.project.phase as ProjectPhaseValue),
      phase: c.phase, stepKey: c.stepKey, worth: c.source === "github" ? 0 : cardWorth(c), locked: c.source === "github", isLead: c.project.members.length > 0, onCard: finishOnCard(c.subtasks, userId, c.project.members.length > 0),
      project: project(c.project), href: `/projects/${c.project.slug}/tasks?card=${c.id}&fran=mitt`,
    })),
    ...points.map((x) => ({ ...plain, kind: "item" as const, id: x.id, title: x.title, due: x.dueDate, project: project(x.project), href: `/projects/${x.project.slug}/calendar` })),
    ...notes.map((x) => ({ ...plain, kind: "own" as const, id: x.id, title: x.text, due: null, project: project(x.project), href: `/projects/${x.project.slug}/arbetsyta` })),
  ];
  const day = buildDay(items, new Map(putOff.map((r) => [r.key, r.until])), now);
  // The one number (Väntar på mig): the real one, also past the rows fetched.
  const invites = waiting.byKind.invite ?? 0;
  const empty = items.length + waiting.total === 0;
  // Nothing taken yet: the way into my own projects, where the tasks are.
  const projects = empty
    ? await prisma.projectMember.findMany({ where: { userId, role: { not: "FOLLOWER" }, project: live }, select: { project: { select: projectSelect } }, orderBy: { joinedAt: "desc" }, take: 6 })
    : [];
  return {
    day: decide.length ? day : withFirst(day),
    decide,
    decideTotal: waiting.total - invites - (waiting.decide.length - decide.length),
    request: waiting.request,
    empty,
    projects: projects.map(({ project: p }) => ({ slug: p.slug, title: p.title, color: pageColor(p) })),
  };
}
