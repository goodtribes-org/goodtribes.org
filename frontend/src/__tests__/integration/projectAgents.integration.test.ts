// Bakgrundsagenterna (steg 14b, #526): the once-a-day claim, the rule-based
// jobs and the "Behöver hjälp" marker against a real Postgres.
import { prisma } from "@/lib/prisma";

jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn() }));

import { claimAgentRun, runStillJob, runStuckJob } from "@/lib/projectAgents";
import { markCardNeedsHelp, clearCardNeedsHelp } from "@/lib/cardHelp";

const s = `${process.pid}-agents14b`;
const DAY = 24 * 60 * 60 * 1000;

describe("background agents (integration)", () => {
  let ownerId = "";
  let outsiderId = "";
  let projectId = "";
  let slug = "";
  const now = new Date();
  const ago = (d: number) => new Date(now.getTime() - d * DAY);

  beforeAll(async () => {
    const owner = await prisma.user.create({ data: { email: `owner-${s}@test.goodtribes.org`, name: "Owner" } });
    const outsider = await prisma.user.create({ data: { email: `out-${s}@test.goodtribes.org`, name: "Out" } });
    ownerId = owner.id;
    outsiderId = outsider.id;
    const project = await prisma.project.create({ data: { slug: `agents14b-${s}`, title: "Agenter", ownerId, tags: [], sdgGoals: [], createdAt: ago(60) } });
    projectId = project.id;
    slug = project.slug;
    await prisma.projectMember.create({ data: { projectId, userId: ownerId, role: "FOUNDER" } });
  });

  afterAll(async () => {
    await prisma.kanbanCard.deleteMany({ where: { projectSlug: slug } });
    await prisma.notification.deleteMany({ where: { userId: { in: [ownerId, outsiderId] } } });
    await prisma.activityEvent.deleteMany({ where: { projectId } });
    await prisma.project.delete({ where: { id: projectId } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: { in: [ownerId, outsiderId] } } });
  });

  it("a job is claimed once a day, by one visit only", async () => {
    expect(await claimAgentRun(projectId, "still", now)).toBe(true);
    expect(await claimAgentRun(projectId, "still", new Date(now.getTime() + 60_000))).toBe(false);
    const both = await Promise.all([claimAgentRun(projectId, "stuck", now), claimAgentRun(projectId, "stuck", now)]);
    expect(both.filter(Boolean)).toHaveLength(1);
    expect(await claimAgentRun(projectId, "still", new Date(now.getTime() + 25 * 60 * 60 * 1000))).toBe(true);
  });

  it("a still project gets one note from the coach, not one a day", async () => {
    const p = { id: projectId, slug, title: "Agenter", phase: "IDEA" as const, createdAt: ago(60) };
    expect(await runStillJob(p, now)).toBe(1);
    const note = await prisma.agentSuggestion.findFirstOrThrow({ where: { projectId, kind: "STUCK_PROJECT" } });
    expect(note).toMatchObject({ role: "coach", status: "OPEN" });
    await prisma.agentSuggestion.update({ where: { id: note.id }, data: { status: "DISMISSED" } });
    // Removed, and nothing has happened since: it stays away.
    expect(await runStillJob(p, new Date(now.getTime() + 2 * DAY))).toBe(0);
  });

  it("a card stuck in progress is suggested once; a person marks it, and the leads hear of it", async () => {
    const card = await prisma.kanbanCard.create({ data: { projectSlug: slug, title: "Fastnat kort", column: "DOING", order: 0, createdById: ownerId } });
    await prisma.$executeRaw`UPDATE "KanbanCard" SET "updatedAt" = ${ago(20)} WHERE id = ${card.id}`;
    const p = { id: projectId, slug, title: "Agenter", phase: "IDEA" as const, createdAt: ago(60) };

    expect(await runStuckJob(p, now)).toBe(1);
    expect(await runStuckJob(p, now)).toBe(0); // already suggested
    const sug = await prisma.agentSuggestion.findFirstOrThrow({ where: { projectId, kind: "STUCK_CARD" } });
    expect(sug).toMatchObject({ cardId: card.id, role: "project-lead" });

    expect(await markCardNeedsHelp(card.id, outsiderId)).toEqual({ error: "Not a project member" });
    expect(await markCardNeedsHelp(card.id, ownerId, "  Vet inte hur vi når skolorna  ")).toEqual({ ok: true });
    const marked = await prisma.kanbanCard.findUniqueOrThrow({ where: { id: card.id } });
    expect(marked.needsHelpAt).toBeTruthy();
    expect(marked.needsHelpNote).toBe("Vet inte hur vi når skolorna");
    // A marked card is never suggested again while marked.
    await prisma.agentSuggestion.deleteMany({ where: { projectId, kind: "STUCK_CARD" } });
    expect(await runStuckJob(p, now)).toBe(0);

    expect(await clearCardNeedsHelp(card.id, ownerId)).toEqual({ ok: true });
    expect((await prisma.kanbanCard.findUniqueOrThrow({ where: { id: card.id } })).needsHelpAt).toBeNull();
  });

  it("a done card can't be marked", async () => {
    const card = await prisma.kanbanCard.create({ data: { projectSlug: slug, title: "Klart", column: "DONE", order: 1, createdById: ownerId } });
    expect(await markCardNeedsHelp(card.id, ownerId)).toEqual({ error: "The card is done" });
  });
});
