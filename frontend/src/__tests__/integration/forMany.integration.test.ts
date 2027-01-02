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
import { startStepCard } from "@/app/[locale]/projects/[slug]/(workspace)/ide/actions";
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
    prisma.kanbanCard.create({ data: { projectSlug: slug, title: "Gör en provresa", description: "<p>Klart när du har gått runt.</p>", column: "TODO", createdById: writer, openToPublic: true, forMany: true, firstTaskTime: "MIN30", phase: "PILOT", stepKey: "x", subtasks: { create: [{ title: "Gå runt", order: 0 }, { title: "Berätta", order: 1 }] }, ...data } });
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
    expect(seen[0]).toMatchObject({ many: true, what: t.description, steps: ["Gå runt", "Berätta"], mine: { id: r1!.cardId, handedIn: false } });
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

  // Codex, f6a5f8ab0 and 7ebabdc57.
  it("never lets an old form take back that several can do it", async () => {
    const t = await task();
    expect(await as(lead, () => saveFirstTask(t.id, true, { why: "Ny text", many: false, wasMany: false }))).toEqual({ error: "changed" });
    expect(await prisma.kanbanCard.findUnique({ where: { id: t.id } })).toMatchObject({ forMany: true, firstTaskWhy: null });
    expect(await as(lead, () => saveFirstTask(t.id, true, { why: "Ny text", many: false, wasMany: true }))).toEqual({ ok: true });
    expect(await prisma.kanbanCard.findUnique({ where: { id: t.id } })).toMatchObject({ forMany: false, firstTaskWhy: "Ny text" });
  });

  it("never lets someone's own card change hands, before or after approval", async () => {
    const t = await task({ stepKey: null, subtasks: undefined });
    const mine = (await takeForMany(t.id, member))!.cardId;
    await takeForMany(t.id, writer);
    for (const assigneeId of [writer, "", null]) expect(await as(lead, () => updateCard(mine, { assigneeId }))).toEqual({ error: "for_many" });
    expect(await as(lead, () => setCardOpenToPublic(mine, true))).toEqual({ error: "for_many" });
    expect(await moveKanbanCard(mine, "DONE", lead, { assigneeId: writer })).toHaveProperty("error");
    expect(await prisma.kanbanCard.findUnique({ where: { id: mine } })).toMatchObject({ assigneeId: member, column: "TODO" });
    // The editor sends the same person along with other changes.
    expect(await as(lead, () => updateCard(mine, { assigneeId: member, title: "Nytt namn" }))).toBeUndefined();
    await moveKanbanCard(mine, "DONE", lead);
    expect(await as(lead, () => updateCard(mine, { assigneeId: writer }))).toEqual({ error: "for_many" });
    await expect(prisma.kanbanCard.update({ where: { id: mine }, data: { assigneeId: writer } })).rejects.toThrow();
  });

  // Codex, c021bc9b1.
  it("never pays for a card given back, however its last step is ticked", async () => {
    const t = await task();
    const old = (await takeForMany(t.id, member))!.cardId;
    const steps = async (cardId: string) => (await prisma.kanbanCardSubtask.findMany({ where: { cardId }, orderBy: { order: "asc" } })).map((x) => x.id);
    const [one, two] = await steps(old);
    expect(await as(member, () => toggleSubtask(one, true))).toBeUndefined();
    await prisma.kanbanCardComment.create({ data: { cardId: old, authorId: member, body: "Halvvägs" } });
    await giveBackForMany({ id: old, projectSlug: slug }, member);
    const mine = (await takeForMany(t.id, member))!.cardId;
    expect(mine).not.toBe(old);
    for (const who of [member, lead]) expect(await as(who, () => toggleSubtask(two, true))).toEqual({ error: "for_many" });
    // Even with every step ticked it goes nowhere.
    await prisma.kanbanCardSubtask.updateMany({ where: { cardId: old }, data: { done: true, completedById: member } });
    for (const column of ["REVIEW", "DONE", "TODO"]) expect(await moveKanbanCard(old, column, lead)).toHaveProperty("error");
    expect(await handInCard(mine, member, "Klart", { tickSteps: true })).toMatchObject({ ok: true });
    expect(await moveKanbanCard(mine, "DONE", lead)).toMatchObject({ ok: true });
    expect(await tokens(member)).toBe(20);
    expect(await prisma.kanbanCard.findUnique({ where: { id: old }, include: { comments: true } })).toMatchObject({ column: "BACKLOG", assigneeId: null, comments: [{ body: "Halvvägs" }] });
  });

  it("pays each owner alone, whoever its steps are given to", async () => {
    const t = await task();
    const [x, y] = [(await takeForMany(t.id, member))!.cardId, (await takeForMany(t.id, writer))!.cardId];
    const [step] = await prisma.kanbanCardSubtask.findMany({ where: { cardId: x } });
    expect(await as(writer, () => toggleSubtask(step.id, true))).toEqual({ error: "for_many" });
    for (const [id, who] of [[x, member], [y, writer]] as const) await prisma.kanbanCardSubtask.updateMany({ where: { cardId: id }, data: { done: true, completedById: who } });
    expect(await moveKanbanCard(x, "DONE", lead, { subtaskCompletedBy: { [step.id]: writer } })).toHaveProperty("error");
    // Should one have been ticked by somebody else all the same, the owner is still paid.
    await prisma.kanbanCardSubtask.updateMany({ where: { cardId: x }, data: { completedById: writer } });
    for (const id of [x, y]) expect(await moveKanbanCard(id, "DONE", lead)).toMatchObject({ ok: true });
    expect([await tokens(member), await tokens(writer)]).toEqual([20, 20]);
  });

  // Codex, e1f3c130a.
  it("refuses an approval that names nobody or someone else, and then pays the owner once", async () => {
    const t = await task({ subtasks: undefined });
    const mine = (await takeForMany(t.id, member))!.cardId;
    expect(await handInCard(mine, member, "Klart")).toMatchObject({ ok: true, column: "REVIEW" });
    for (const assigneeId of [null, "", writer]) expect(await moveKanbanCard(mine, "DONE", lead, { assigneeId })).toHaveProperty("error");
    expect(await prisma.kanbanCard.findUnique({ where: { id: mine } })).toMatchObject({ assigneeId: member, column: "REVIEW" });
    expect([await tokens(member), await tokens(lead)]).toEqual([0, 0]);
    expect(await moveKanbanCard(mine, "DONE", lead, {})).toMatchObject({ ok: true });
    expect([await tokens(member), await tokens(lead)]).toEqual([20, 5]);
    expect(await takeForMany(t.id, member)).toEqual({ cardId: mine, isNew: false });
    expect(await own(t.id)).toHaveLength(1);
  });

  it("stops a save that began before the task was opened to several", async () => {
    const t = await task({ forMany: false });
    // The other lead's save lands between this one's reading and writing.
    const spy = jest.spyOn(prisma.kanbanCard, "updateMany").mockImplementationOnce(((args: never) => (async () => {
      await prisma.$executeRaw`UPDATE "KanbanCard" SET "forMany" = true WHERE id = ${t.id}`;
      return prisma.kanbanCard.updateMany(args);
    })()) as never);
    expect(await as(lead, () => saveFirstTask(t.id, true, { why: "Äldre text", many: false, wasMany: false }))).toEqual({ error: "changed" });
    spy.mockRestore();
    expect(await prisma.kanbanCard.findUnique({ where: { id: t.id } })).toMatchObject({ forMany: true, firstTaskWhy: null });
  });

  it("never lets a card given back with something written be taken by anyone", async () => {
    const t = await task();
    const mine = (await takeForMany(t.id, member))!.cardId;
    await prisma.kanbanCardComment.create({ data: { cardId: mine, authorId: member, body: "Halvvägs" } });
    await giveBackForMany({ id: mine, projectSlug: slug }, member);
    expect(await as(lead, () => takeCard(mine))).toMatchObject({ ok: false });
    expect(await as(lead, () => startStepCard(slug, mine))).toHaveProperty("error");
    expect(await as(a, () => claimCard(mine))).toHaveProperty("error");
    expect(await as(lead, () => saveFirstTask(mine, true, {}))).toEqual({ error: "for_many" });
    expect((await prisma.kanbanCard.findUnique({ where: { id: mine } }))!.assigneeId).toBeNull();
  });

  it("asks the same of a visitor on the board as on the project's page", async () => {
    const newcomer = await user("newcomer");
    await prisma.user.update({ where: { id: newcomer }, data: { createdAt: new Date() } });
    const t = await task();
    const routes: (() => Promise<unknown>)[] = [() => takeFirstTask(t.id, null), () => claimCard(t.id)];
    // Three open ones is the most for a new account; the one they have is still shown.
    const first = await task();
    const had = (await takeForMany(first.id, newcomer))!.cardId;
    for (let i = 0; i < 2; i++) await task({ forMany: false, assigneeId: newcomer, title: `Egen ${i}` });
    for (const go of routes) expect(await as(newcomer, go)).toEqual({ error: "new_account_cap" });
    expect(await as(newcomer, () => claimCard(first.id))).toMatchObject({ ok: true, card: { id: had } });
    // Someone the council has excluded, and a project that isn't published.
    await prisma.exclusionCase.create({ data: { reportedUserId: b, reportedById: lead, projectId, reason: "x", status: "resolved", decision: "project_ban" } as never });
    for (const go of routes) expect(await as(b, go)).toEqual({ error: "Forbidden" });
    await prisma.exclusionCase.deleteMany({ where: { projectId } });
    await prisma.project.update({ where: { id: projectId }, data: { publishedAt: null } });
    for (const go of routes) expect(await as(b, go)).toEqual({ error: "Not found" });
    await prisma.project.update({ where: { id: projectId }, data: { publishedAt: new Date() } });
    expect(await own(t.id)).toHaveLength(0);
    // And from the board one follows the project too.
    expect(await as(b, () => claimCard(t.id))).toMatchObject({ ok: true });
    expect(await prisma.projectMember.findUnique({ where: { projectId_userId: { projectId, userId: b } } })).toMatchObject({ role: "FOLLOWER" });
    await prisma.kanbanCard.deleteMany({ where: { projectSlug: slug } });
    await prisma.notification.deleteMany({ where: { userId: newcomer } });
    await prisma.user.delete({ where: { id: newcomer } });
  });

  it("gives nobody a card while the task waits for another one", async () => {
    const t = await task();
    const before = (await takeForMany(t.id, a))!.cardId;
    const first = await prisma.kanbanCard.create({ data: { projectSlug: slug, title: "Först", column: "TODO", createdById: lead } });
    await prisma.kanbanCardDependency.create({ data: { cardId: t.id, dependsOnId: first.id } });
    expect(await as(member, () => takeCard(t.id))).toEqual({ ok: false, error: "blocked" });
    expect(await as(member, () => startStepCard(slug, t.id))).toHaveProperty("error");
    expect(await as(b, () => claimCard(t.id))).toHaveProperty("error");
    expect(await takeForMany(t.id, b)).toBeNull();
    // Whoever had begun goes on.
    expect(await takeForMany(t.id, a)).toEqual({ cardId: before, isNew: false });
    expect(await as(a, () => claimCard(t.id))).toMatchObject({ ok: true, card: { id: before } });
    await moveKanbanCard(first.id, "DONE", lead);
    expect(await as(member, () => takeCard(t.id))).toMatchObject({ ok: true });
  });
});
