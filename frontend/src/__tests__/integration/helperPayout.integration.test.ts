// #980: a helper from outside the team who took an open first task gets
// their tokens when a lead approves it, and a refused approval changes nothing.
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
});
