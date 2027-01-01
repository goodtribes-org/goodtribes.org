// #1113: the founder, and those they let, approve their own tasks. Everyone
// else's own work waits for someone else, from every way into Done.
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));
jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn(), redis: {} }));

import { AGENT_ROLES, getAgentUser } from "@/lib/aiAgents";
import { handInCard } from "@/lib/handIn";
import { moveKanbanCard, OWN_WORK_MESSAGE } from "@/lib/kanbanMove";
import { approverIn, ownWorkWhere, setOwnApproval } from "@/lib/ownApproval";
import { workersOn } from "@/lib/ownApprovalRules";
import { getWaitingOnMe } from "@/lib/waitingOnMe";

const s = `${process.pid}-own-approval`;
const slug = `test-${s}`;

describe("approving one's own tasks", () => {
  let founder: string, lead: string, member: string, follower: string, admin: string, projectId: string;
  const user = async (name: string, data: object = {}) => (await prisma.user.create({ data: { email: `${name}-${s}@test.goodtribes.org`, name, ...data } })).id;
  const card = (data: object = {}) => prisma.kanbanCard.create({ data: { projectSlug: slug, title: "Uppgift", column: "DOING", order: 0, createdById: founder, ...data } });
  const column = async (id: string) => (await prisma.kanbanCard.findUniqueOrThrow({ where: { id } })).column;
  const paid = async (id: string) => (await prisma.tokenLedger.findMany({ where: { kanbanCardId: id }, orderBy: { tokens: "desc" } })).map((r) => [r.userId, r.tokens]);

  beforeAll(async () => {
    [founder, lead, member, follower, admin] = [await user("founder"), await user("lead"), await user("member"), await user("follower"), await user("admin", { siteRole: "ADMIN" })];
    projectId = (await prisma.project.create({ data: { slug, title: slug, ownerId: founder, tags: [], sdgGoals: [] } })).id;
    await prisma.projectMember.createMany({ data: [[founder, "FOUNDER"], [lead, "ADMIN"], [member, "MEMBER"], [follower, "FOLLOWER"]].map(([userId, role]) => ({ projectId, userId, role: role as "ADMIN" })) });
  });
  afterEach(async () => {
    await prisma.kanbanCard.deleteMany({ where: { projectSlug: slug } });
    await prisma.projectMember.updateMany({ where: { projectId }, data: { mayApproveOwn: false } });
  });
  afterAll(async () => {
    const users = { in: [founder, lead, member, follower, admin] };
    await prisma.ledgerJournalEntry.deleteMany({ where: { userId: users } });
    await prisma.tokenLedger.deleteMany({ where: { projectSlug: slug } });
    await prisma.notification.deleteMany({ where: { userId: users } });
    await prisma.activityEvent.deleteMany({ where: { projectId } });
    await prisma.projectStewardshipEvent.deleteMany({ where: { projectId } });
    await prisma.project.delete({ where: { id: projectId } });
    await prisma.user.deleteMany({ where: { id: users } });
  });

  it("lets the founder finish their own", async () => {
    const c = await card({ assigneeId: founder });
    expect(await handInCard(c.id, founder, "")).toMatchObject({ ok: true, column: "DONE" });
    expect(await paid(c.id)).toEqual([[founder, 20]]);
  });

  it("hands in a lead's own for someone else, and refuses them approving it", async () => {
    const c = await card({ assigneeId: lead });
    expect(await handInCard(c.id, lead, "")).toEqual({ ok: false, error: "words" });
    expect(await handInCard(c.id, lead, "Jag ringde tre skolor.")).toMatchObject({ ok: true, column: "REVIEW" });
    expect(await prisma.notification.count({ where: { userId: founder, title: { contains: "Uppgift" } } })).toBeGreaterThan(0);
    expect(await moveKanbanCard(c.id, "DONE", lead)).toEqual({ error: OWN_WORK_MESSAGE });
    expect([await column(c.id), await paid(c.id)]).toEqual(["REVIEW", []]);
    await moveKanbanCard(c.id, "DONE", founder);
    expect(await paid(c.id)).toEqual([[lead, 20], [founder, 5], [founder, 5]]); // wrote it and approved it
  });

  it("counts a part of the work as one's own, also when chosen in the payout dialog", async () => {
    const shared = await card({ assigneeId: member, column: "REVIEW", subtasks: { create: [{ title: "a", order: 0, done: true, completedById: member }, { title: "b", order: 1, done: true, completedById: lead }] } });
    expect(await moveKanbanCard(shared.id, "DONE", lead)).toEqual({ error: OWN_WORK_MESSAGE });
    const free = await card();
    expect(await moveKanbanCard(free.id, "DONE", lead, { assigneeId: lead })).toEqual({ error: OWN_WORK_MESSAGE });
    expect([await column(free.id), await paid(free.id)]).toEqual(["DOING", []]);
  });

  it("gives a member the right to their own work only, and takes it back without touching what is paid", async () => {
    expect(await setOwnApproval(projectId, founder, member, true)).toEqual({ ok: true });
    expect(await approverIn(projectId, member)).toEqual({ userId: member, isLead: false, mayOwn: true });
    const own = await card({ assigneeId: member });
    expect(await handInCard(own.id, member, "")).toMatchObject({ ok: true, column: "DONE" });
    expect(await paid(own.id)).toEqual([[member, 20], [founder, 5]]);
    // Someone else's step can't be made theirs on the way.
    const shared = await card({ assigneeId: member, subtasks: { create: { title: "a", order: 0, done: true, completedById: lead } } });
    const step = await prisma.kanbanCardSubtask.findFirstOrThrow({ where: { cardId: shared.id } });
    await moveKanbanCard(shared.id, "DONE", member, { subtaskCompletedBy: { [step.id]: member } });
    expect([await column(shared.id), await paid(shared.id)]).toEqual(["REVIEW", []]);
    const others = await card({ assigneeId: lead, column: "REVIEW" });
    await moveKanbanCard(others.id, "DONE", member);
    expect([await column(others.id), await paid(others.id)]).toEqual(["REVIEW", []]);

    expect(await setOwnApproval(projectId, founder, member, false)).toEqual({ ok: true });
    const later = await card({ assigneeId: member });
    expect(await handInCard(later.id, member, "Klart")).toMatchObject({ ok: true, column: "REVIEW" });
    expect(await paid(own.id)).toHaveLength(2);
    expect((await prisma.projectStewardshipEvent.findMany({ where: { projectId, toUserId: member }, orderBy: { createdAt: "asc" } })).map((e) => e.kind)).toEqual(["OWN_APPROVAL_GIVEN", "OWN_APPROVAL_TAKEN"]);
    expect(await prisma.notification.count({ where: { userId: member, type: "own_approval_given" } })).toBe(1);
  });

  it("is the founder's to give, or a site admin's when an agent owns the project", async () => {
    const no = { ok: false, error: "not_allowed" };
    expect(await setOwnApproval(projectId, lead, lead, true)).toEqual(no);
    expect(await setOwnApproval(projectId, admin, lead, true)).toEqual(no);
    expect(await setOwnApproval(projectId, founder, follower, true)).toEqual(no);
    expect(await setOwnApproval(projectId, founder, admin, true)).toEqual(no);
    const agent = await getAgentUser(Object.keys(AGENT_ROLES)[0] as keyof typeof AGENT_ROLES);
    await prisma.project.update({ where: { id: projectId }, data: { ownerId: agent!.id } });
    try {
      expect(await setOwnApproval(projectId, founder, lead, true)).toEqual(no);
      expect(await setOwnApproval(projectId, admin, lead, true)).toEqual({ ok: true });
      const c = await card({ assigneeId: lead });
      expect(await handInCard(c.id, lead, "")).toMatchObject({ ok: true, column: "DONE" });
    } finally {
      await prisma.project.update({ where: { id: projectId }, data: { ownerId: founder } });
    }
  });

  it("shows a lead only what they may approve, by the same rule as the move", async () => {
    const step = (completedById: string | null) => ({ title: "a", order: 0, done: true, completedById });
    for (const data of [
      { assigneeId: lead }, { assigneeId: member }, { createdById: lead }, {},
      { assigneeId: member, subtasks: { create: [step(lead)] } }, { assigneeId: lead, subtasks: { create: [step(member)] } }, { assigneeId: lead, subtasks: { create: [step(null)] } },
    ]) await card({ column: "REVIEW", ...data });
    const all = await prisma.kanbanCard.findMany({ where: { projectSlug: slug }, include: { subtasks: true } });
    const own = await prisma.kanbanCard.findMany({ where: { projectSlug: slug, ...ownWorkWhere(lead) }, select: { id: true } });
    expect(own.map((c) => c.id).sort()).toEqual(all.filter((c) => workersOn(c).includes(lead)).map((c) => c.id).sort());
    const waiting = JSON.stringify(await getWaitingOnMe(lead, null, new Date(), { all: true }));
    expect(own.some((c) => waiting.includes(`review:${c.id}`))).toBe(false);
    expect(waiting).toContain(`review:${all.find((c) => c.assigneeId === member && !c.subtasks.length)!.id}`);
  });
});
