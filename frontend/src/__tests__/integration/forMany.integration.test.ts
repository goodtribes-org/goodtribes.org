// #1010: a first task several people can do. The task stays open; everyone who
// takes it gets one ordinary card, which goes through the board's own hand-in
// and pays once per person.
import { readFileSync } from "fs";
import { join } from "path";
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));
jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn(), redis: {} }));
jest.mock("next-intl/server", () => ({ getTranslations: async () => (k: string) => k }));
jest.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
let me: string | null = null;
jest.mock("../../auth", () => ({ auth: async () => (me ? { user: { id: me, name: "Prov" } } : null) }));

import { saveFirstTask, takeFirstTask } from "@/app/[locale]/projects/[slug]/first-task-actions";
import { takeCard } from "@/app/[locale]/projects/[slug]/arbetsyta/path-actions";
import { abandonCard, claimCard, setCardOpenToPublic, toggleSubtask, updateCard } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/actions";
import { giveBackForMany, takeForMany } from "@/lib/forMany";
import { getOpenFirstTasks, getWayInTask } from "@/lib/firstTasks";
import { handInCard } from "@/lib/handIn";
import { creditAiForStep } from "@/lib/ideaStepCards";
import { moveKanbanCard } from "@/lib/kanbanMove";
import { countOpenPhaseTasks } from "@/lib/phaseWork";

const s = `${process.pid}-for-many`;
const slug = `test-${s}`;
const as = async <T>(who: string, act: () => Promise<T>) => { me = who; try { return await act(); } finally { me = null; } };

describe("a first task open to several", () => {
  let lead: string, writer: string, member: string, a: string, b: string, projectId: string;
  const user = async (name: string) => (await prisma.user.create({ data: { email: `${name}-${s}@test.goodtribes.org`, name, createdAt: new Date("2026-01-01") } })).id;
  const task = (data: object = {}) =>
    prisma.kanbanCard.create({ data: { projectSlug: slug, title: "Gör en provresa", column: "TODO", createdById: writer, openToPublic: true, forMany: true, firstTaskTime: "MIN30", phase: "PILOT", stepKey: "x", subtasks: { create: [{ title: "Gå runt", order: 0 }, { title: "Berätta", order: 1 }] }, ...data } });
  const own = (id: string) => prisma.kanbanCard.findMany({ where: { forManyFromId: id }, include: { subtasks: { orderBy: { order: "asc" } } } });
  const tokens = async (userId: string) => (await prisma.tokenLedger.aggregate({ where: { userId, projectSlug: slug }, _sum: { tokens: true } }))._sum.tokens ?? 0;

  beforeAll(async () => {
    // CI builds its database from the schema, which can't hold a CHECK, so take
    // the migration's own.
    const [found] = await prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM pg_constraint WHERE conname = 'KanbanCard_forMany_open_check'`;
    if (!found.n) {
      const sql = readFileSync(join(process.cwd(), "prisma/migrations/20261226220000_first_task_for_many/migration.sql"), "utf8");
      await prisma.$executeRawUnsafe(/ALTER TABLE "KanbanCard" ADD CONSTRAINT[^;]+;/.exec(sql)![0]);
    }
    [lead, writer, member, a, b] = [await user("lead"), await user("writer"), await user("member"), await user("a"), await user("b")];
    projectId = (await prisma.project.create({ data: { slug, title: slug, ownerId: lead, tags: [], sdgGoals: [], phase: "PILOT", publishedAt: new Date() } })).id;
    await prisma.projectMember.createMany({ data: [{ projectId, userId: lead, role: "FOUNDER" }, { projectId, userId: writer, role: "ADMIN" }, { projectId, userId: member, role: "MEMBER" }] });
  });
  afterEach(async () => {
    await prisma.tokenLedger.deleteMany({ where: { projectSlug: slug } });
    await prisma.kanbanCard.deleteMany({ where: { projectSlug: slug } });
  });
  afterAll(async () => {
    const users = { in: [lead, writer, member, a, b] };
    await prisma.ledgerJournalEntry.deleteMany({ where: { userId: users } });
    await prisma.notification.deleteMany({ where: { userId: users } });
    await prisma.activityEvent.deleteMany({ where: { projectId } });
    await prisma.project.delete({ where: { id: projectId } });
    await prisma.user.deleteMany({ where: { id: users } });
  });

  it("gives everyone their own card and stays open, also when many press at once", async () => {
    const t = await task();
    const [r1, r2, r3] = await Promise.all([takeForMany(t.id, a), takeForMany(t.id, a), takeForMany(t.id, b)]);
    expect(r1!.cardId).toBe(r2!.cardId);
    expect([r1!.isNew, r2!.isNew].sort()).toEqual([false, true]);
    expect(r3!.cardId).not.toBe(r1!.cardId);
    const cards = await own(t.id);
    expect(cards).toHaveLength(2);
    expect(cards[0]).toMatchObject({ title: t.title, column: "TODO", openToPublic: true, forMany: false, firstTaskTime: "MIN30", phase: "PILOT", stepKey: null, createdById: writer });
    expect(cards[0].subtasks.map((x) => [x.title, x.done])).toEqual([["Gå runt", false], ["Berätta", false]]);
    expect(await prisma.kanbanCard.findUnique({ where: { id: t.id } })).toMatchObject({ assigneeId: null, column: "TODO", forMany: true });
    const seen = await getOpenFirstTasks(slug, a);
    expect(seen.map((x) => x.id)).toEqual([t.id]);
    expect(seen[0]).toMatchObject({ many: true, steps: ["Gå runt", "Berätta"], mine: { id: r1!.cardId, handedIn: false } });
    expect(await getWayInTask(slug, null)).toEqual({ id: t.id, time: "MIN30", mine: null });
  });

  it("is taken from the project page, the board and Hem, each time as one's own card", async () => {
    const t = await task();
    const first = await as(a, () => takeFirstTask(t.id, null));
    const again = await as(a, () => claimCard(t.id));
    const mine = (await own(t.id)).find((c) => c.assigneeId === a)!;
    expect(first).toEqual({ ok: true, cardId: mine.id });
    expect(again).toMatchObject({ ok: true, card: { id: mine.id } });
    expect(await prisma.projectMember.findUnique({ where: { projectId_userId: { projectId, userId: a } } })).toMatchObject({ role: "FOLLOWER" });
    // Nobody is bothered each time somebody begins.
    expect(await prisma.notification.count({ where: { userId: lead, type: "task_claimed" } })).toBe(0);
    const taken = await as(member, () => takeCard(t.id));
    expect(taken).toMatchObject({ ok: true });
    expect((await own(t.id)).map((c) => c.assigneeId).sort()).toEqual([a, member].sort());
  });

  it("pays each person once on approval, and the writer nothing per person", async () => {
    const t = await task();
    const mine = (await takeForMany(t.id, a))!.cardId;
    const theirs = (await takeForMany(t.id, b))!.cardId;
    expect(await handInCard(mine, a, "Jag tvekade vid knappen.", { tickSteps: true })).toMatchObject({ ok: true, column: "REVIEW" });
    expect(await tokens(a)).toBe(0);
    expect(await moveKanbanCard(mine, "DONE", lead)).toMatchObject({ ok: true });
    expect([await tokens(a), await tokens(lead), await tokens(writer), await tokens(b)]).toEqual([20, 5, 0, 0]);
    // The other one goes on, and the task is still there for the next person.
    expect(await prisma.kanbanCard.findUnique({ where: { id: theirs } })).toMatchObject({ column: "TODO", assigneeId: b });
    expect((await as(a, () => takeFirstTask(t.id, null)))).toEqual({ ok: true, cardId: mine });
  });

  it("never lets the task itself be given away, ticked, moved on or paid", async () => {
    const t = await task();
    const step = await prisma.kanbanCardSubtask.findFirstOrThrow({ where: { cardId: t.id } });
    for (const column of ["DOING", "REVIEW", "DONE"]) expect(await moveKanbanCard(t.id, column, lead)).toHaveProperty("error");
    expect(await as(lead, () => updateCard(t.id, { assigneeId: member }))).toEqual({ error: "for_many" });
    expect(await as(lead, () => toggleSubtask(step.id, true))).toEqual({ error: "for_many" });
    expect(await creditAiForStep(slug, "x")).toBe(0);
    // And the database says no to whatever forgets to ask.
    await expect(prisma.kanbanCard.update({ where: { id: t.id }, data: { assigneeId: a } })).rejects.toThrow();
    await expect(prisma.kanbanCard.update({ where: { id: t.id }, data: { column: "DONE" } })).rejects.toThrow();
    expect(await prisma.tokenLedger.count({ where: { projectSlug: slug } })).toBe(0);
  });

  it("is never what the project waits for", async () => {
    const t = await task();
    await takeForMany(t.id, a);
    expect(await countOpenPhaseTasks(prisma, slug, "PILOT")).toBe(0);
    await prisma.kanbanCard.create({ data: { projectSlug: slug, title: "Vanlig", column: "TODO", createdById: lead, phase: "PILOT" } });
    expect(await countOpenPhaseTasks(prisma, slug, "PILOT")).toBe(1);
  });

  it("gives a card back without leaving a free copy beside the task", async () => {
    const t = await task();
    const mine = (await takeForMany(t.id, a))!.cardId;
    expect(await as(a, () => updateCard(mine, { assigneeId: null }))).toEqual({ error: "for_many" });
    expect(await as(b, () => abandonCard(mine))).toHaveProperty("error");
    expect(await as(a, () => abandonCard(mine))).toMatchObject({ ok: true });
    expect(await own(t.id)).toHaveLength(0);
    // With something written it is kept, but not open to anyone.
    const next = (await takeForMany(t.id, a))!.cardId;
    await prisma.kanbanCardComment.create({ data: { cardId: next, authorId: a, body: "Halvvägs" } });
    expect(await giveBackForMany({ id: next, projectSlug: slug }, a)).toBe(true);
    expect(await prisma.kanbanCard.findUnique({ where: { id: next } })).toMatchObject({ assigneeId: null, openToPublic: false, column: "BACKLOG" });
    expect((await takeForMany(t.id, a))!.isNew).toBe(true);
    // Handed in: no longer given back.
    const sent = (await takeForMany(t.id, b))!.cardId;
    await handInCard(sent, b, "Klar", { tickSteps: true });
    expect(await as(b, () => abandonCard(sent))).toHaveProperty("error");
  });

  it("is chosen by a lead for a task nobody has begun, and ends when it is closed", async () => {
    const plain = await task({ forMany: false });
    const fields = { why: "x", time: "MIN30", many: true };
    expect(await as(member, () => saveFirstTask(plain.id, true, fields))).toHaveProperty("error");
    expect(await as(lead, () => saveFirstTask(plain.id, true, fields))).toEqual({ ok: true });
    const mine = (await takeForMany(plain.id, a))!.cardId;
    expect(await as(lead, () => saveFirstTask(mine, true, fields))).toEqual({ error: "for_many" });
    await as(lead, () => setCardOpenToPublic(plain.id, false));
    expect(await prisma.kanbanCard.findUnique({ where: { id: plain.id } })).toMatchObject({ forMany: false, openToPublic: false });
    expect(await takeForMany(plain.id, b)).toBeNull();
    // Whoever had begun keeps their card.
    expect(await handInCard(mine, a, "Klar", { tickSteps: true })).toMatchObject({ ok: true });
  });
});
