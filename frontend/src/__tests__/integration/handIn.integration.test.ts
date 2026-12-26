// #1000: "Jag är klar" from the map and Min dag says how it went, waits for a
// lead unless you are one, and pays once. A new member is offered one task.
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));
jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn(), redis: {} }));
jest.mock("next-intl/server", () => ({ getTranslations: async () => (k: string) => k }));

import { handInCard } from "@/lib/handIn";
import { loadFirstHelp } from "@/lib/firstHelp";
import { loadStartNow } from "@/lib/startNow";
import { moveKanbanCard } from "@/lib/kanbanMove";

const s = `${process.pid}-hand-in`;
const slug = `test-${s}`;

describe("handing in with how it went", () => {
  let lead: string, friend: string, other: string, projectId: string;
  const user = async (name: string) => (await prisma.user.create({ data: { email: `${name}-${s}@test.goodtribes.org`, name } })).id;
  const card = (data: object = {}) =>
    prisma.kanbanCard.create({ data: { projectSlug: slug, title: "Uppgift", column: "TODO", order: 0, createdById: lead, ...data } });
  const now = (id: string) => prisma.kanbanCard.findUniqueOrThrow({ where: { id }, include: { comments: true, subtasks: true } });

  beforeAll(async () => {
    [lead, friend, other] = [await user("lead"), await user("friend"), await user("other")];
    projectId = (await prisma.project.create({ data: { slug, title: slug, ownerId: lead, tags: [], sdgGoals: [], phase: "IDEA" } })).id;
    await prisma.projectMember.createMany({ data: [{ projectId, userId: lead, role: "FOUNDER" }] });
  });
  afterEach(() => prisma.kanbanCard.deleteMany({ where: { projectSlug: slug } }));
  afterAll(async () => {
    const users = { in: [lead, friend, other] };
    await prisma.ledgerJournalEntry.deleteMany({ where: { userId: users } });
    await prisma.tokenLedger.deleteMany({ where: { projectSlug: slug } });
    await prisma.notification.deleteMany({ where: { userId: users } });
    await prisma.activityEvent.deleteMany({ where: { projectId } });
    await prisma.project.delete({ where: { id: projectId } });
    await prisma.user.deleteMany({ where: { id: users } });
  });

  it("asks a lone founder of a draft the open questions, and nobody else", async () => {
    const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    expect(await loadStartNow(project, lead)).toMatchObject({ kind: "question", question: { area: "people", state: "open" } });
    expect(await loadStartNow(project, friend)).toBeNull();
    expect(await loadStartNow({ ...project, publishedAt: new Date() }, lead)).toBeNull();
  });

  it("needs words from a member, keeps them on the card and pays once when a lead approves", async () => {
    await prisma.projectMember.create({ data: { projectId, userId: friend, role: "MEMBER" } });
    const c = await card({ assigneeId: friend, subtasks: { create: { title: "Del", order: 0 } } });
    expect(await handInCard(c.id, friend, "  ")).toEqual({ ok: false, error: "words" });
    expect(await now(c.id)).toMatchObject({ column: "TODO", comments: [], subtasks: [{ done: false }] });
    expect(await handInCard(c.id, friend, "Jag saknade en mötesplats.")).toEqual({ ok: true, column: "REVIEW" });
    expect(await now(c.id)).toMatchObject({ column: "REVIEW", comments: [{ authorId: friend, body: "Jag saknade en mötesplats." }], subtasks: [{ done: true, completedById: friend }] });
    // A second press neither approves nor repeats it.
    expect(await handInCard(c.id, friend, "igen")).toEqual({ ok: false, error: "gone" });
    await moveKanbanCard(c.id, "DONE", lead);
    await moveKanbanCard(c.id, "DONE", lead);
    const paid = await prisma.tokenLedger.findMany({ where: { kanbanCardId: c.id, userId: friend } });
    expect(paid.map((p) => p.tokens)).toEqual([20]);
  });

  it("lets a lead finish their own card without words, but not pay others unseen", async () => {
    const own = await card({ assigneeId: lead });
    expect(await handInCard(own.id, lead, "")).toEqual({ ok: true, column: "DONE" });
    const shared = await card({ assigneeId: lead, subtasks: { create: { title: "Del", order: 0, done: true, completedById: friend } } });
    expect(await handInCard(shared.id, lead, "klart")).toEqual({ ok: false, error: "shared" });
    expect(await now(shared.id)).toMatchObject({ column: "TODO", comments: [] });
  });

  it("refuses someone else's card and strangers", async () => {
    const c = await card({ assigneeId: friend });
    expect(await handInCard(c.id, lead, "x")).toEqual({ ok: false, error: "not_yours" });
    expect(await handInCard(c.id, other, "x")).toEqual({ ok: false, error: "not_allowed" });
  });

  it("offers the shortest open first task, then the one taken, then nothing", async () => {
    expect(await loadFirstHelp(slug, friend)).toEqual({ state: "none" });
    await card({ title: "Vanlig" });
    expect(await loadFirstHelp(slug, friend)).toEqual({ state: "others" });
    await card({ title: "Lång", openToPublic: true, firstTaskTime: "HOURS2_4" });
    const short = await card({ title: "Kort", openToPublic: true, firstTaskTime: "MIN15" });
    expect(await loadFirstHelp(slug, friend)).toMatchObject({ state: "offer", card: { id: short.id, time: "MIN15" }, more: true });
    await prisma.kanbanCard.update({ where: { id: short.id }, data: { assigneeId: friend } });
    expect(await loadFirstHelp(slug, friend)).toMatchObject({ state: "mine", card: { id: short.id } });
    await handInCard(short.id, friend, "klart");
    expect(await loadFirstHelp(slug, friend)).toBeNull();
  });
});
