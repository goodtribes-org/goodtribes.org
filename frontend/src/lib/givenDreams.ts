import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { agentUserIds } from "@/lib/aiAgents";
import { createProjectRecord } from "@/lib/createProject";
import { soundsLikeCrisis } from "@/lib/dreamTalkRules";
import { type AdminDream, MAX_THOUGHT, cleanText, dreamTitle, givenDreamHref, mixed } from "@/lib/givenDreamRules";
import { createNotification } from "@/lib/notify";
import { OPEN_DREAM_CARD_SELECT, type OpenDreamCardData, listWhere } from "@/lib/openDreams";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { escapeHtml } from "@/lib/renderBody";

// Bortgivna drömmar (Niklas 2026-12-25): see prisma/schema/given-dreams.prisma.

export type GiveResult = "given" | "empty" | "crisis";

/** Kept without a word about who gave it: this function must never be handed a user, an address or an IP. */
export async function giveAwayDream(raw: unknown, locale: string): Promise<GiveResult> {
  const text = cleanText(raw);
  if (!text) return "empty";
  if (soundsLikeCrisis(text)) return "crisis";
  await prisma.givenDream.create({ data: { text, locale: locale === "en" ? "en" : "sv" } });
  // One word to the ones who read when the first is waiting, not one per dream.
  if ((await prisma.givenDream.count({ where: { status: "WAITING" } })) === 1) {
    const admins = await prisma.user.findMany({ where: { siteRole: { in: ["ADMIN", "OWNER"] }, deletedAt: null }, select: { id: true } });
    await Promise.all(admins.map((a) => createNotification({ userId: a.id, type: "given_dream_waiting", title: "En bortgiven dröm väntar på att bli läst", body: "Ingen ser den förrän någon av er har läst den.", url: "/site-admin/given-dreams" })));
  }
  return "given";
}

const VISIBLE_THOUGHTS = { hiddenAt: null } satisfies Prisma.GivenDreamThoughtWhereInput;
const CARD_SELECT = {
  id: true, text: true, locale: true, createdAt: true,
  _count: { select: { thoughts: { where: VISIBLE_THOUGHTS }, projects: { where: PUBLIC_PROJECT_WHERE } } },
} satisfies Prisma.GivenDreamSelect;
export type GivenDreamCardData = Prisma.GivenDreamGetPayload<{ select: typeof CARD_SELECT }>;

type ListOpts = { sdg?: number; q?: string; seeksDriver?: boolean; skip: number; take: number };
export type MixedDream = { kind: "open"; dream: OpenDreamCardData } | { kind: "given"; dream: GivenDreamCardData };

/** Open dreams and the ones given away in one list, the newest first. A dream given away has no global goals, so a goal leaves them out. */
export async function listAllDreams({ skip, take, ...opts }: ListOpts): Promise<{ total: number; dreams: MixedDream[] }> {
  const [open, given] = await Promise.all([
    prisma.project.findMany({ where: listWhere(opts), select: { id: true, openForHelpAt: true } }),
    opts.sdg ? [] : prisma.givenDream.findMany({
      where: { status: "SHOWN", ...(opts.q ? { text: { contains: opts.q, mode: "insensitive" } } : {}), ...(opts.seeksDriver ? { projects: { none: PUBLIC_PROJECT_WHERE } } : {}) },
      select: { id: true, createdAt: true },
    }),
  ]);
  const page = mixed(open.map((p) => ({ id: p.id, at: p.openForHelpAt! })), given.map((g) => ({ id: g.id, at: g.createdAt })), skip, take);
  const ids = (kind: string) => page.filter((x) => x.kind === kind).map((x) => x.id);
  const [openRows, givenRows] = await Promise.all([
    prisma.project.findMany({ where: { id: { in: ids("open") } }, select: OPEN_DREAM_CARD_SELECT }),
    prisma.givenDream.findMany({ where: { id: { in: ids("given") } }, select: CARD_SELECT }),
  ]);
  const dreams = page.flatMap(({ kind, id }): MixedDream[] => {
    if (kind === "open") return openRows.filter((r) => r.id === id).map((dream) => ({ kind: "open", dream }));
    return givenRows.filter((r) => r.id === id).map((dream) => ({ kind: "given", dream }));
  });
  return { total: open.length + given.length, dreams };
}

/** The dream's page: only one that is shown, with what others wrote and the projects everyone may see. */
export async function loadGivenDream(id: string) {
  const dream = await prisma.givenDream.findFirst({
    where: { id, status: "SHOWN" },
    select: {
      id: true, text: true, locale: true,
      thoughts: { where: VISIBLE_THOUGHTS, orderBy: { createdAt: "asc" }, take: 200, select: { id: true, text: true, createdAt: true, author: { select: { id: true, name: true, deletedAt: true } } } },
      projects: { where: PUBLIC_PROJECT_WHERE, orderBy: { publishedAt: "asc" }, take: 50, select: { id: true, slug: true, title: true, summary: true } },
    },
  });
  if (!dream) return null;
  const agents = [...(await agentUserIds())];
  const people = await prisma.projectMember.groupBy({ by: ["projectId"], where: { projectId: { in: dream.projects.map((p) => p.id) }, role: { not: "FOLLOWER" }, userId: { notIn: agents } }, _count: true });
  return { ...dream, projects: dream.projects.map((p) => ({ ...p, people: people.find((x) => x.projectId === p.id)?._count ?? 0 })) };
}

/** On a project's page: the dream it came from and the other projects of it. Null when that isn't shown. */
export async function sameDream(projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { givenDreamId: true } });
  if (!project?.givenDreamId) return null;
  return prisma.givenDream.findFirst({
    where: { id: project.givenDreamId, status: "SHOWN" },
    select: { id: true, text: true, locale: true, projects: { where: { AND: [PUBLIC_PROJECT_WHERE, { id: { not: projectId } }] }, orderBy: { publishedAt: "asc" }, take: 20, select: { slug: true, title: true, summary: true } } },
  });
}

/** False when the dream isn't shown any more. The owners of the projects that came out of it hear about it. */
export async function addThought(dreamId: string, author: { id: string; name?: string | null }, raw: unknown): Promise<string | null> {
  const text = cleanText(raw, MAX_THOUGHT);
  const dream = text && (await prisma.givenDream.findFirst({ where: { id: dreamId, status: "SHOWN" }, select: { id: true, text: true, projects: { where: PUBLIC_PROJECT_WHERE, select: { ownerId: true } } } }));
  if (!dream) return null;
  const thought = await prisma.givenDreamThought.create({ data: { dreamId, authorId: author.id, text } });
  const agents = await agentUserIds();
  const owners = new Set(dream.projects.map((p) => p.ownerId).filter((o) => o !== author.id && !agents.has(o)));
  await Promise.all([...owners].map((userId) => createNotification({ userId, type: "given_dream_thought", title: `${author.name?.trim() || "Någon"} har en tanke om drömmen ni delar`, body: text.slice(0, 200), url: `${givenDreamHref(dreamId)}#tankar` })));
  return thought.id;
}

/** One's own private project of the dream. Several people may start one each, without asking (Niklas). */
export async function startFromGivenDream(dreamId: string, ownerId: string): Promise<{ id: string; slug: string } | null> {
  const dream = await prisma.givenDream.findFirst({ where: { id: dreamId, status: "SHOWN" }, select: { id: true, text: true, locale: true } });
  if (!dream) return null;
  const project = await createProjectRecord({
    title: dreamTitle(dream.text),
    summary: dream.text.slice(0, 300),
    description: `<p>${escapeHtml(dream.text).replace(/\n/g, "<br>")}</p>`,
    ownerId,
    contentLocale: dream.locale,
  });
  await prisma.project.update({ where: { id: project.id }, data: { givenDreamId: dream.id } });
  return { id: project.id, slug: project.slug };
}

export async function listForReading(): Promise<{ waiting: AdminDream[]; read: AdminDream[] }> {
  const select = { id: true, text: true, original: true, status: true, hideReason: true, createdAt: true, _count: { select: { projects: true } } } satisfies Prisma.GivenDreamSelect;
  const [waiting, read] = await Promise.all([
    prisma.givenDream.findMany({ where: { status: "WAITING" }, orderBy: { createdAt: "asc" }, take: 100, select }),
    prisma.givenDream.findMany({ where: { status: { not: "WAITING" } }, orderBy: { reviewedAt: "desc" }, take: 100, select }),
  ]);
  const row = ({ _count, createdAt, ...d }: (typeof waiting)[number]): AdminDream => ({ ...d, createdAt: createdAt.toISOString(), projects: _count.projects });
  return { waiting: waiting.map(row), read: read.map(row) };
}

type Decision = { status: "SHOWN" } | { status: "HIDDEN"; reason: NonNullable<AdminDream["hideReason"]> } | { status: "WAITING" };
/** Holds only for the words that were read: false when someone else changed them or decided first. */
export async function decideGivenDream(id: string, adminId: string, seen: { text: string; status: AdminDream["status"] }, to: Decision): Promise<boolean> {
  const { count } = await prisma.givenDream.updateMany({
    where: { id, text: seen.text, status: seen.status },
    data: { status: to.status, hideReason: to.status === "HIDDEN" ? to.reason : null, reviewedById: adminId, reviewedAt: new Date() },
  });
  return count === 1;
}

/** Names out and spelling right. What the person wrote is kept, for site admins only. */
export async function correctGivenDream(id: string, seenText: string, raw: unknown): Promise<boolean> {
  const text = cleanText(raw);
  if (!text) return false;
  if (text === seenText) return true;
  return prisma.$transaction(async (tx) => {
    const now = await tx.givenDream.findFirst({ where: { id, text: seenText, status: "WAITING" }, select: { original: true } });
    if (!now) return false;
    const { count } = await tx.givenDream.updateMany({ where: { id, text: seenText, status: "WAITING" }, data: { text, original: now.original ?? seenText } });
    return count === 1;
  });
}
