// #1000: "Jag är klar" from the map and Min dag says how it went, waits for a
// lead unless you are one, and pays once. A new member is offered one task.
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));
jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn(), redis: {} }));
jest.mock("next-intl/server", () => ({ getTranslations: async () => (k: string) => k }));

import { handInCard } from "@/lib/handIn";
import { handInSeen, handInVersion } from "@/lib/taskCardRules";
import { isBlockedCard, NOT_BLOCKED } from "@/lib/firstTasks";
import { loadFirstHelp } from "@/lib/firstHelp";
import { loadStartNow } from "@/lib/startNow";
import { moveFromBoard, moveKanbanCard } from "@/lib/kanbanMove";

import { microTaskText, OWN_DREAM_MESSAGE } from "@/lib/microTask";
import { countOpenPhaseTasks, getPhaseCardCounts, getPhaseWork } from "@/lib/phaseWork";
import { markStepDoneIfCardsDone } from "@/lib/ideaStepCards";

const s = `${process.pid}-hand-in`;
const slug = `test-${s}`;

describe("handing in with how it went", () => {
  let lead: string, lead2: string, friend: string, other: string, projectId: string;
  const user = async (name: string) => (await prisma.user.create({ data: { email: `${name}-${s}@test.goodtribes.org`, name } })).id;
  const card = (data: object = {}) =>
    prisma.kanbanCard.create({ data: { projectSlug: slug, title: "Uppgift", column: "TODO", order: 0, createdById: lead, ...data } });
  const now = (id: string) => prisma.kanbanCard.findUniqueOrThrow({ where: { id }, include: { comments: true, subtasks: true } });

  beforeAll(async () => {
    [lead, lead2, friend, other] = [await user("lead"), await user("lead2"), await user("friend"), await user("other")];
    projectId = (await prisma.project.create({ data: { slug, title: slug, ownerId: lead, tags: [], sdgGoals: [], phase: "IDEA" } })).id;
    await prisma.projectMember.createMany({ data: [{ projectId, userId: lead, role: "FOUNDER" }] });
  });
  afterEach(() => prisma.kanbanCard.deleteMany({ where: { projectSlug: slug } }));
  afterAll(async () => {
    const users = { in: [lead, lead2, friend, other] };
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
    await prisma.projectMember.create({ data: { projectId, userId: lead2, role: "ADMIN" } });
    const c = await card({ assigneeId: friend, subtasks: { create: { title: "Del", order: 0 } } });
    expect(await handInCard(c.id, friend, "  ")).toEqual({ ok: false, error: "words" });
    expect(await now(c.id)).toMatchObject({ column: "TODO", comments: [], subtasks: [{ done: false }] });
    // Steps still open are ticked only from the card, which shows them.
    expect(await handInCard(c.id, friend, "Jag saknade en mötesplats.")).toEqual({ ok: false, error: "onCard" });
    expect(await now(c.id)).toMatchObject({ column: "TODO", comments: [], subtasks: [{ done: false }] });
    expect(await handInCard(c.id, friend, "Jag saknade en mötesplats.", { tickSteps: true })).toMatchObject({ ok: true, column: "REVIEW" });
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
    expect(await handInCard(own.id, lead, "")).toMatchObject({ ok: true, column: "DONE" });
    const shared = await card({ assigneeId: lead, subtasks: { create: { title: "Del", order: 0, done: true, completedById: friend } } });
    expect(await handInCard(shared.id, lead, "klart")).toEqual({ ok: false, error: "onCard" });
    expect(await now(shared.id)).toMatchObject({ column: "TODO", comments: [] });
  });

  const seenNow = async (id: string) => { const x = await now(id); return handInSeen({ ...x, tokens: 20, steps: x.subtasks }); };
  const paidTo = async (id: string) => (await prisma.tokenLedger.findMany({ where: { kanbanCardId: id, userId: friend } })).map((p) => p.tokens);
  const notices = (id: string) => prisma.notification.count({ where: { userId: friend, type: "card_tokens_awarded", title: { contains: id } } });

  it("lets only one of two leads answer the same hand-in, whoever is first", async () => {
    for (const round of [0, 1, 2, 3, 4, 5]) {
      const c = await card({ title: `Par ${round}`, assigneeId: friend });
      await handInCard(c.id, friend, "Svar");
      const seen = await seenNow(c.id);
      const approve = () => moveKanbanCard(c.id, "DONE", lead, undefined, { from: "REVIEW", seen });
      const back = () => moveKanbanCard(c.id, "DOING", lead2, undefined, { from: "REVIEW", seen });
      const both = await Promise.all(round % 3 === 0 ? [approve(), back()] : round % 3 === 1 ? [back(), approve()] : [approve(), moveKanbanCard(c.id, "DONE", lead2, undefined, { from: "REVIEW", seen })]);
      expect(both.filter((r) => "ok" in r)).toHaveLength(1);
      expect(both.filter((r) => "error" in r)).toEqual([{ error: "gone" }]);
      const done = (await now(c.id)).column === "DONE";
      expect(await paidTo(c.id)).toEqual(done ? [20] : []);
      expect(await notices(`Par ${round}`)).toBe(done ? 1 : 0);
    }
  });

  it("holds an approval to the hand-in and the pay the lead read", async () => {
    const c = await card({ assigneeId: friend });
    await handInCard(c.id, friend, "Version 1");
    const first = await seenNow(c.id);
    await moveKanbanCard(c.id, "DOING", lead2, undefined, { from: "REVIEW", seen: first });
    expect(await now(c.id)).toMatchObject({ column: "DOING" });
    await handInCard(c.id, friend, "Version 2");
    expect(await moveKanbanCard(c.id, "DONE", lead, undefined, { from: "REVIEW", seen: first })).toEqual({ error: "changed" });
    const second = await seenNow(c.id);
    await prisma.kanbanCard.update({ where: { id: c.id }, data: { assigneeId: lead2 } });
    expect(await moveKanbanCard(c.id, "DONE", lead, undefined, { from: "REVIEW", seen: second })).toEqual({ error: "changed" });
    expect(await now(c.id)).toMatchObject({ column: "REVIEW" });
    expect(await prisma.tokenLedger.count({ where: { kanbanCardId: c.id } })).toBe(0);
    // Dragged back and in again without words: the old words don't stand in for them.
    await moveKanbanCard(c.id, "DOING", lead);
    await moveKanbanCard(c.id, "REVIEW", lead);
    expect((await now(c.id)).handInCommentId).toBeNull();
  });

  it("never pays from a payout dialog opened before the card changed", async () => {
    const c = await card({ assigneeId: friend });
    await handInCard(c.id, friend, "Svar");
    const held = { from: "REVIEW", version: handInVersion(await now(c.id)), seen: await seenNow(c.id) };
    const confirm = () => moveFromBoard(c.id, "DONE", lead, { assigneeId: friend }, held);
    await moveKanbanCard(c.id, "DOING", lead2);
    expect(await confirm()).toEqual({ error: "gone" });
    await handInCard(c.id, friend, "Nytt svar");
    expect(await confirm()).toEqual({ error: "changed" });
    // The dialog said Nadia, 20 TT; the card is now someone else's, and worth 40.
    const again = { from: "REVIEW", version: handInVersion(await now(c.id)), seen: await seenNow(c.id) };
    await prisma.kanbanCard.update({ where: { id: c.id }, data: { assigneeId: lead2, lockedTokenValue: 40 } });
    expect(await moveFromBoard(c.id, "DONE", lead, { assigneeId: friend }, again)).toEqual({ error: "changed" });
    expect(await moveFromBoard(c.id, "DONE", lead, { assigneeId: friend })).toEqual({ error: "changed" });
    expect(await now(c.id)).toMatchObject({ column: "REVIEW", assigneeId: lead2 });
    expect(await prisma.tokenLedger.count({ where: { kanbanCardId: c.id } })).toBe(0);
  });

  it("keeps the task of reading the dream for someone else, and never waits for it (#1004)", async () => {
    const c = await card({ title: microTaskText("sv").title, phase: "IDEA", stepKey: "ai_reviewed", openToPublic: true });
    // Nobody has taken it: not left to do, for the phase, the gate or its step.
    expect(await getPhaseWork(slug, "IDEA")).toMatchObject({ open: 0, openCards: [] });
    expect((await getPhaseCardCounts(slug)).IDEA).toBeUndefined();
    expect(await countOpenPhaseTasks(prisma, slug, "IDEA")).toBe(0);
    const after = await card({ title: "Därefter", openToPublic: true });
    await prisma.kanbanCardDependency.create({ data: { cardId: after.id, dependsOnId: c.id } });
    expect(await isBlockedCard(after.id)).toBe(false);
    expect(await prisma.kanbanCard.count({ where: { id: after.id, ...NOT_BLOCKED } })).toBe(1);
    const step = { projectSlug: slug, phase: "IDEA", stepKey: "ai_reviewed" };
    expect(await markStepDoneIfCardsDone(projectId, step, lead)).toBe(true);
    // Whoever wrote the dream can't finish it, for themselves or for nobody.
    for (const to of [undefined, { assigneeId: lead }, { assigneeId: null }]) expect(await moveKanbanCard(c.id, "DONE", lead, to)).toEqual({ error: OWN_DREAM_MESSAGE });
    const sub = await prisma.kanbanCardSubtask.create({ data: { cardId: c.id, title: "Läs", order: 0, done: true, completedById: lead } });
    expect(await moveKanbanCard(c.id, "DONE", lead)).toEqual({ error: OWN_DREAM_MESSAGE });
    await prisma.kanbanCardSubtask.delete({ where: { id: sub.id } });
    expect(await prisma.tokenLedger.count({ where: { kanbanCardId: c.id } })).toBe(0);
    // Taken, it counts, and it pays the one who read it.
    await prisma.kanbanCard.update({ where: { id: c.id }, data: { assigneeId: friend } });
    expect(await getPhaseWork(slug, "IDEA")).toMatchObject({ open: 1 });
    expect(await isBlockedCard(after.id)).toBe(true);
    await handInCard(c.id, friend, "Fint");
    expect(await moveKanbanCard(c.id, "DONE", lead)).toMatchObject({ ok: true });
    expect(await getPhaseWork(slug, "IDEA")).toMatchObject({ open: 0, done: 1 });
    // The one who wrote the dream is paid for approving the answer, nothing else.
    const paid = await prisma.tokenLedger.findMany({ where: { kanbanCardId: c.id }, select: { userId: true, tokens: true }, orderBy: { tokens: "desc" } });
    expect(paid).toEqual([{ userId: friend, tokens: 20 }, { userId: lead, tokens: 5 }]);
    await prisma.initiativeChecklistItem.deleteMany({ where: { projectId } });
  });

  it("refuses a slow drag that would take back an approval or move the next hand-in", async () => {
    const c = await card({ title: "Långsam", assigneeId: friend });
    await handInCard(c.id, friend, "Svar");
    const held = { from: "REVIEW", version: handInVersion(await now(c.id)) };
    const slow = () => moveFromBoard(c.id, "DOING", lead, undefined, held);
    await moveKanbanCard(c.id, "DONE", lead2);
    const ledger = async () => (await prisma.tokenLedger.findMany({ where: { kanbanCardId: c.id }, orderBy: { id: "asc" } })).map((r) => [r.userId, r.tokens]);
    const paid = await ledger();
    expect(paid).toContainEqual([friend, 20]);
    expect(await slow()).toEqual({ error: "gone" });
    expect(await now(c.id)).toMatchObject({ column: "DONE" });
    expect(await ledger()).toEqual(paid);
    expect(await prisma.notification.count({ where: { type: "card_tokens_revoked", title: { contains: "Långsam" } } })).toBe(0);
    // Opened again on purpose: that takes the tokens back.
    expect(await moveFromBoard(c.id, "TODO", lead, undefined, { from: "DONE", version: held.version })).toMatchObject({ ok: true });
    expect((await ledger()).reduce((sum, [, n]) => sum + Number(n), 0)).toBe(0);
    // A new hand-in isn't what was dragged.
    await handInCard(c.id, friend, "Nytt svar");
    expect(await slow()).toEqual({ error: "changed" });
    expect(await now(c.id)).toMatchObject({ column: "REVIEW" });
    // An old page that doesn't say what it saw is refused too.
    expect(await moveFromBoard(c.id, "DOING", lead)).toEqual({ error: "changed" });
  });

  it("stops a quick approval of words hidden or deleted since", async () => {
    for (const gone of ["hide", "delete"]) {
      const c = await card({ assigneeId: friend });
      await handInCard(c.id, friend, "Svar");
      const seen = await seenNow(c.id);
      if (gone === "hide") await prisma.kanbanCardComment.updateMany({ where: { cardId: c.id }, data: { hiddenAt: new Date() } });
      else await prisma.kanbanCardComment.deleteMany({ where: { cardId: c.id } });
      expect(await moveKanbanCard(c.id, "DONE", lead, undefined, { from: "REVIEW", seen })).toEqual({ error: "changed" });
      // From the card, which shows that there are no words, it still goes.
      const without = handInSeen({ ...(await now(c.id)), handInCommentId: null, tokens: 20, steps: [] });
      expect(await moveKanbanCard(c.id, "DONE", lead, undefined, { from: "REVIEW", seen: without })).toMatchObject({ ok: true });
    }
  });

  it("saves nothing when the card changed while it was being handed in", async () => {
    const c = await card({ assigneeId: friend, subtasks: { create: { title: "Del", order: 0 } } });
    const seen = await seenNow(c.id);
    await prisma.kanbanCardSubtask.create({ data: { cardId: c.id, title: "Ny del", order: 1 } });
    expect(await handInCard(c.id, friend, "Klart", { tickSteps: true, seen })).toEqual({ ok: false, error: "changed" });
    expect(await now(c.id)).toMatchObject({ column: "TODO", comments: [], subtasks: [{ done: false }, { done: false }] });
    const both = await seenNow(c.id);
    await prisma.kanbanCard.update({ where: { id: c.id }, data: { assigneeId: other } });
    expect(await handInCard(c.id, friend, "Klart", { tickSteps: true, seen: both })).toEqual({ ok: false, error: "not_yours" });
    expect(await moveKanbanCard(c.id, "DONE", friend, undefined, { from: "TODO", seen: both, handIn: { text: "Klart" } })).toEqual({ error: "changed" });
    expect(await now(c.id)).toMatchObject({ column: "TODO", comments: [], subtasks: [{ done: false }, { done: false }] });
  });

  it("lets a lead finish shared work with the shares they chose, all at once", async () => {
    const c = await card({ assigneeId: lead, subtasks: { create: [{ title: "A", order: 0, done: true, completedById: friend }, { title: "B", order: 1 }] } });
    const x = await now(c.id);
    const shares = Object.fromEntries(x.subtasks.map((s) => [s.id, s.completedById ?? lead]));
    expect(await handInCard(c.id, lead, "Klart ihop", { tickSteps: true, seen: await seenNow(c.id), overrides: { subtaskCompletedBy: shares } })).toMatchObject({ ok: true, column: "DONE" });
    expect(await now(c.id)).toMatchObject({ column: "DONE", comments: [{ body: "Klart ihop" }] });
    expect(await paidTo(c.id)).toEqual([10]);
  });

  it("refuses someone else's card and strangers", async () => {
    const c = await card({ assigneeId: friend });
    expect(await handInCard(c.id, lead, "x")).toEqual({ ok: false, error: "not_yours" });
    expect(await handInCard(c.id, other, "x")).toEqual({ ok: false, error: "not_allowed" });
  });

  it("offers the shortest open first task, then the one taken, then nothing", async () => {
    expect(await loadFirstHelp(slug, friend)).toEqual({ state: "none" });
    await card({ title: "Vanlig", column: "BACKLOG" });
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
