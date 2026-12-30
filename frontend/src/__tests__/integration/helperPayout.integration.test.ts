// #980: a helper from outside the team who took an open first task gets
// their tokens when a lead approves it, and a refused approval changes nothing.
// The first one also lets them into the team (Niklas, 2026-12-30).
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));
jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn(), redis: {} }));
jest.mock("next-intl/server", () => ({ getTranslations: async () => (k: string) => k }));

import { moveKanbanCard } from "@/lib/kanbanMove";

const s = `${process.pid}-helper-payout`;
const slug = `test-${s}`;

describe("approving a first task done by someone outside the team", () => {
  let lead: string, helper: string, stranger: string, projectId: string;
  const user = async (name: string) => (await prisma.user.create({ data: { email: `${name}-${s}@test.goodtribes.org`, name } })).id;
  const card = (subtaskBy?: string) =>
    prisma.kanbanCard.create({
      data: {
        projectSlug: slug, title: "Första uppgift", column: "REVIEW", order: 0, createdById: lead, assigneeId: helper, openToPublic: true,
        ...(subtaskBy ? { subtasks: { create: { title: "Del", done: true, order: 0, completedById: subtaskBy } } } : {}),
      },
      include: { subtasks: true },
    });
  const paid = (cardId: string, userId: string) => prisma.tokenLedger.count({ where: { kanbanCardId: cardId, userId, tokens: { gt: 0 } } });

  beforeAll(async () => {
    [lead, helper, stranger] = [await user("lead"), await user("helper"), await user("stranger")];
    projectId = (await prisma.project.create({ data: { slug, title: slug, ownerId: lead, tags: [], sdgGoals: [], publishedAt: new Date() } })).id;
    await prisma.projectMember.createMany({ data: [{ projectId, userId: lead, role: "FOUNDER" }, { projectId, userId: helper, role: "FOLLOWER" }] });
  });
  afterAll(async () => {
    const users = { in: [lead, helper, stranger] };
    await prisma.ledgerJournalEntry.deleteMany({ where: { userId: users } });
    await prisma.tokenLedger.deleteMany({ where: { projectSlug: slug } });
    await prisma.notification.deleteMany({ where: { userId: users } });
    await prisma.activityEvent.deleteMany({ where: { projectId } });
    await prisma.kanbanCard.deleteMany({ where: { projectSlug: slug } });
    await prisma.project.delete({ where: { id: projectId } });
    await prisma.user.deleteMany({ where: { id: users } });
  });

  it("pays the helper when the dialog sends back the card's own assignee", async () => {
    const c = await card();
    expect(await moveKanbanCard(c.id, "DONE", lead, { assigneeId: helper })).toMatchObject({ ok: true });
    expect(await paid(c.id, helper)).toBe(1);
  });

  it("pays the helper for a subtask they did", async () => {
    const c = await card(helper);
    expect(await moveKanbanCard(c.id, "DONE", lead, { subtaskCompletedBy: { [c.subtasks[0].id]: helper } })).toMatchObject({ ok: true });
    expect(await paid(c.id, helper)).toBe(1);
  });

  it("refuses a new payee outside the team and leaves the card in Review", async () => {
    const c = await card(helper);
    for (const overrides of [{ assigneeId: stranger }, { subtaskCompletedBy: { [c.subtasks[0].id]: stranger } }]) {
      expect(await moveKanbanCard(c.id, "DONE", lead, overrides)).toEqual({ error: "Override target is not a project member" });
    }
    expect((await prisma.kanbanCard.findUniqueOrThrow({ where: { id: c.id } })).column).toBe("REVIEW");
    expect(await prisma.tokenLedger.count({ where: { kanbanCardId: c.id } })).toBe(0);
  });

  describe("and joins the team", () => {
    const roleOf = async (userId: string) => (await prisma.projectMember.findUnique({ where: { projectId_userId: { projectId, userId } } }))?.role ?? null;
    const joined = () => prisma.activityEvent.count({ where: { projectId, userId: helper, type: "member_joined" } });
    const reset = async (role: "FOLLOWER" | null) => {
      await prisma.projectMember.deleteMany({ where: { projectId, userId: helper } });
      await prisma.activityEvent.deleteMany({ where: { projectId, userId: helper } });
      await prisma.projectJoinRequest.deleteMany({ where: { projectId, userId: helper } });
      if (role) await prisma.projectMember.create({ data: { projectId, userId: helper, role } });
    };
    const approve = async (data = {}) => {
      const c = await card();
      await prisma.kanbanCard.update({ where: { id: c.id }, data });
      expect(await moveKanbanCard(c.id, "DONE", lead)).toMatchObject({ ok: true });
    };

    it.each(["FOLLOWER", null] as const)("when the first task is approved (was %s)", async (was) => {
      await reset(was);
      await prisma.projectJoinRequest.create({ data: { projectId, userId: helper } });
      await approve();
      expect([await roleOf(helper), await joined()]).toEqual(["MEMBER", 1]);
      expect(await prisma.projectJoinRequest.count({ where: { projectId, userId: helper, status: "pending" } })).toBe(0);
      await approve();
      expect(await joined()).toBe(1);
    });

    it("not by handing it in, nor by a task that wasn't open", async () => {
      await reset("FOLLOWER");
      const c = await card();
      await prisma.kanbanCard.update({ where: { id: c.id }, data: { column: "DOING" } });
      expect(await moveKanbanCard(c.id, "DONE", helper)).toMatchObject({ card: { column: "REVIEW" } });
      expect(await roleOf(helper)).toBe("FOLLOWER");
      await approve({ openToPublic: false });
      expect(await roleOf(helper)).toBe("FOLLOWER");
    });

    it("not again after leaving, nor after a no: then the leads are asked", async () => {
      await reset(null);
      await prisma.activityEvent.create({ data: { projectId, userId: helper, type: "member_joined" } });
      await approve();
      expect(await roleOf(helper)).toBeNull();
      expect(await prisma.notification.count({ where: { userId: lead, type: "first_task_invite" } })).toBe(1);
      await reset(null);
      await prisma.projectJoinRequest.create({ data: { projectId, userId: helper, status: "rejected" } });
      await approve();
      expect(await roleOf(helper)).toBeNull();
    });

    it("never someone excluded from the project", async () => {
      await reset("FOLLOWER");
      const ban = await prisma.exclusionCase.create({ data: { reportedUserId: helper, reportedById: lead, projectId, reason: "x", status: "resolved", decision: "project_ban" } });
      await approve();
      expect(await roleOf(helper)).toBe("FOLLOWER");
      await prisma.exclusionCase.delete({ where: { id: ban.id } });
    });
  });
});
