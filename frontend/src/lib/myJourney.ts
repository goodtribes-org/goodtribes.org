import { cleanText } from "@/lib/givenDreamRules";
import { type Entry, type JourneyEvent, MAX_WORDS, WISHES, type Wish, isEventKey, journey, questionOf } from "@/lib/myJourneyRules";
import { prisma } from "@/lib/prisma";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";

// Min resa (Niklas 2026-12-25): see prisma/schema/journey.prisma.

const project = { select: { id: true, slug: true, title: true } } as const;

/** Read from where it happened. One's own membership, so private projects are among them, marked as such. */
async function events(userId: string, key?: string): Promise<JourneyEvent[]> {
  const id = (kind: string) => (key ? { id: key.startsWith(`${kind}:`) ? key.slice(kind.length + 1) : "" } : {});
  const inProject = (kind: string) => (key ? { projectId: key.startsWith(`${kind}:`) ? key.slice(kind.length + 1) : "" } : {});
  const alive = { removedAt: null, hiddenAt: null };
  const [cards, started, joined] = await Promise.all([
    prisma.kanbanCard.findMany({ where: { ...id("card"), assigneeId: userId, column: "DONE", project: alive }, orderBy: { updatedAt: "desc" }, take: 200, select: { id: true, title: true, updatedAt: true, handedInAt: true, project } }),
    prisma.project.findMany({ where: { ...id("started"), initiatorId: userId, ...alive }, orderBy: { createdAt: "desc" }, take: 100, select: { ...project.select, createdAt: true } }),
    prisma.projectMember.findMany({ where: { ...inProject("joined"), userId, role: { not: "FOLLOWER" }, project: { ...alive, OR: [{ initiatorId: null }, { initiatorId: { not: userId } }] } }, orderBy: { joinedAt: "desc" }, take: 100, select: { joinedAt: true, project } }),
  ]);
  const ids = [...new Set([...cards.map((c) => c.project.id), ...started.map((p) => p.id), ...joined.map((m) => m.project.id)])];
  const open = new Set((await prisma.project.findMany({ where: { AND: [PUBLIC_PROJECT_WHERE, { id: { in: ids } }] }, select: { id: true } })).map((p) => p.id));
  const of = (p: { id: string; slug: string; title: string }) => ({ project: { slug: p.slug, title: p.title }, open: open.has(p.id) });
  return [
    ...cards.map((c) => ({ key: `card:${c.id}`, kind: "card" as const, title: c.title, at: c.handedInAt ?? c.updatedAt, ...of(c.project) })),
    ...started.map((p) => ({ key: `started:${p.id}`, kind: "started" as const, title: p.title, at: p.createdAt, ...of(p) })),
    ...joined.map((m) => ({ key: `joined:${m.project.id}`, kind: "joined" as const, title: m.project.title, at: m.joinedAt, ...of(m.project) })),
  ];
}

const notesOf = (userId: string) => prisma.journeyNote.findMany({ where: { userId }, select: { key: true, text: true, shown: true, createdAt: true } });

/** For the person only. */
export async function getMyJourney(userId: string): Promise<{ entries: Entry[]; wish: Wish | null; pageOpen: boolean }> {
  const [happened, notes, user] = await Promise.all([events(userId), notesOf(userId), prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { journeyWish: true, showProfile: true } })]);
  return { entries: journey(happened, notes), wish: user.journeyWish, pageOpen: user.showProfile };
}

/** What they chose to show on their own page, and nothing about the rest. */
export async function getShownJourney(userId: string): Promise<Entry[]> {
  const notes = await prisma.journeyNote.findMany({ where: { userId, shown: true, user: { showProfile: true, deletedAt: null } }, select: { key: true, text: true, shown: true, createdAt: true } });
  if (!notes.length) return [];
  return journey(notes.some((n) => isEventKey(n.key)) ? await events(userId) : [], notes).filter((e) => e.shown);
}

/** One's own only: an event must be one's own, and one nobody else may see can't be shown. */
async function mayNote(userId: string, key: string, shown: boolean): Promise<boolean> {
  if (questionOf(key)) return true;
  if (!isEventKey(key)) return false;
  const [event] = await events(userId, key);
  return !!event && (!shown || event.open);
}

export async function saveWords(userId: string, key: string, raw: unknown, shown?: boolean): Promise<boolean> {
  const text = cleanText(raw, MAX_WORDS) || null;
  if (!(await mayNote(userId, key, !!shown))) return false;
  if (!text && questionOf(key)) {
    await prisma.journeyNote.deleteMany({ where: { userId, key } });
    return true;
  }
  const data = { text, ...(shown === undefined ? {} : { shown }) };
  await prisma.journeyNote.upsert({ where: { userId_key: { userId, key } }, create: { userId, key, ...data }, update: data });
  return true;
}

export async function setShown(userId: string, key: string, shown: boolean): Promise<boolean> {
  if (!(await mayNote(userId, key, shown))) return false;
  if (questionOf(key)) return (await prisma.journeyNote.updateMany({ where: { userId, key }, data: { shown } })).count === 1;
  await prisma.journeyNote.upsert({ where: { userId_key: { userId, key } }, create: { userId, key, shown }, update: { shown } });
  return true;
}

export async function setWish(userId: string, wish: unknown): Promise<boolean> {
  const w = WISHES.find((x) => x === wish);
  if (!w) return false;
  await prisma.user.update({ where: { id: userId }, data: { journeyWish: w } });
  return true;
}
