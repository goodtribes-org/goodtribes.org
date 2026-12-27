import { prisma } from "@/lib/prisma";
import { agentUserIds } from "@/lib/aiAgents";
import { getFounderWords } from "@/lib/founderWords";
import { cardPhaseFor } from "@/lib/phaseWork";
import { isWorkPayout } from "@/lib/projectTimeline";
import { phaseIndex } from "@/lib/projectPhase";
import { getThanksState } from "@/lib/thanks";

// Beside Min dag (#1044): what came of what I did, what the others have done
// lately and where our dreams are. Only what has really happened; a part with
// nothing in it isn't shown. Only reads, only projects I'm a member of.

const DAYS = 86_400_000;
const person = { select: { id: true, name: true, image: true } } as const;
type Person = { id: string; name: string | null; image: string | null };
export type DayEvent = { id: string; kind: "done" | "joined"; who: Person; title: string | null; projectId: string; at: string; tokens: number; href: string; thanked: boolean; thanks: number };

export async function getDayAround(userId: string, projects: { id: string; slug: string }[], dreamIds: string[], now = new Date()) {
  const ids = projects.map((p) => p.id);
  const slugOf = new Map(projects.map((p) => [p.id, p.slug]));
  const since = (days: number) => new Date(now.getTime() - days * DAYS);
  const [payouts, thanks, raw, agents, dreams, sums, own] = await Promise.all([
    prisma.tokenLedger.findMany({
      where: { userId, tokens: { gt: 0 }, createdAt: { gte: since(14) }, kanbanCard: { column: "DONE", assigneeId: userId }, project: { id: { in: ids } } },
      select: { reason: true, tokens: true, kanbanCard: { select: { id: true, title: true } }, project: { select: { slug: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.kudos.findFirst({ where: { toUserId: userId, createdAt: { gte: since(30) } }, orderBy: { createdAt: "desc" }, select: { message: true, fromUser: person } }),
    prisma.activityEvent.findMany({
      where: { projectId: { in: ids }, type: { in: ["task_completed", "member_joined"] }, createdAt: { gte: since(30) } },
      select: { id: true, type: true, payload: true, createdAt: true, projectId: true, user: person },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    agentUserIds(),
    prisma.project.findMany({ where: { id: { in: dreamIds } }, select: { id: true, slug: true, description: true, summary: true, phase: true } }),
    prisma.tokenLedger.groupBy({ by: ["projectSlug"], where: { project: { id: { in: dreamIds } } }, _sum: { tokens: true } }),
    prisma.tokenLedger.groupBy({ by: ["projectSlug"], where: { userId, project: { id: { in: dreamIds } } }, _sum: { tokens: true } }),
  ]);

  // One line per task, however many payouts it gave me.
  const got = new Map<string, { id: string; title: string; tokens: number; href: string }>();
  for (const l of payouts.filter((x) => isWorkPayout(x.reason))) {
    const c = l.kanbanCard!;
    const row = got.get(c.id) ?? { id: c.id, title: c.title, tokens: 0, href: `/projects/${l.project.slug}/tasks?card=${c.id}&fran=mitt` };
    got.set(c.id, { ...row, tokens: row.tokens + l.tokens });
  }

  const cardOf = (e: (typeof raw)[number]) => { const id = (e.payload as { cardId?: unknown } | null)?.cardId; return typeof id === "string" ? id : null; };
  const cards = new Map((await prisma.kanbanCard.findMany({
    where: { id: { in: raw.flatMap((e) => (e.type === "task_completed" ? cardOf(e) ?? [] : [])) }, column: "DONE" },
    select: { id: true, title: true, assignee: person, tokenLedger: { select: { tokens: true, reason: true } } },
  })).map((c) => [c.id, c]));
  const seen = new Set<string>();
  const events = raw.flatMap((e): Omit<DayEvent, "thanked" | "thanks">[] => {
    const slug = slugOf.get(e.projectId!)!;
    const base = { id: e.id, projectId: e.projectId!, at: e.createdAt.toISOString() };
    const cardId = cardOf(e);
    // Whoever moved the card approved it; the one who did it is on the card.
    const card = cardId ? cards.get(cardId) : undefined;
    if (e.type === "task_completed" && (!card || seen.has(card.id))) return [];
    if (card) seen.add(card.id);
    const who = card?.assignee ?? e.user;
    if (who.id === userId || agents.has(who.id)) return [];
    return card
      ? [{ ...base, kind: "done", who, title: card.title, tokens: card.tokenLedger.filter((l) => isWorkPayout(l.reason)).reduce((n, l) => n + l.tokens, 0), href: `/projects/${slug}/tasks?card=${card.id}&fran=mitt` }]
      : [{ ...base, kind: "joined", who, title: null, tokens: 0, href: `/projects/${slug}/teamet` }];
  }).slice(0, 5);
  const state = await getThanksState(events.map((e) => ({ targetType: "activityEvent", targetId: e.id })), userId);

  const sum = (rows: typeof sums, slug: string) => rows.find((r) => r.projectSlug === slug)?._sum.tokens ?? 0;
  const words = await Promise.all(dreams.map((p) => getFounderWords(p.id, p.description).catch(() => ({ dream: null }))));
  return {
    got: [...got.values()].slice(0, 3),
    thanks,
    events: events.map((e): DayEvent => ({ ...e, thanked: state.thanked.has(`activityEvent:${e.id}`), thanks: state.counts.get(`activityEvent:${e.id}`) ?? 0 })),
    dreams: dreamIds.flatMap((id) => {
      const i = dreams.findIndex((p) => p.id === id);
      const p = dreams[i];
      return p ? [{ id, text: words[i].dream ?? p.summary, phase: cardPhaseFor(p.phase), step: phaseIndex(p.phase), total: sum(sums, p.slug), mine: sum(own, p.slug) }] : [];
    }),
  };
}
export type DayAround = Awaited<ReturnType<typeof getDayAround>>;
