// Real Postgres (#927): work on GitHub pays once, only to members, and stays
// paid when an issue is reopened or the source is connected again.
import { prisma } from "@/lib/prisma";
import { githubExtraDoneBySlug, githubWorkCounts, payGithubWork, saveRepoWork } from "@/lib/githubWork";
import type { RawIssue } from "@/lib/githubWorkRules";

const ai = { nodes: [{ commit: { message: "x\n\nCo-Authored-By: Claude <noreply@anthropic.com>" } }] };
const issue = (number: number, login: string, withAi: boolean, state = "CLOSED"): RawIssue => ({
  number, title: `Ärende ${number}`, url: "u", state, stateReason: state === "CLOSED" ? "COMPLETED" : null, closedAt: state === "CLOSED" ? "2026-12-01T00:00:00Z" : null, updatedAt: "2026-12-01T00:00:00Z",
  assignees: { nodes: [] }, closedByPullRequestsReferences: { nodes: [{ merged: true, author: { __typename: "User", login }, commits: withAi ? ai : { nodes: [] } }] },
});

describe("githubWork (integration)", () => {
  const slug = `ghwork-${process.pid}`;
  let owner: { id: string }, project: { id: string; slug: string };
  const sum = async (userId: string) => (await prisma.tokenLedger.aggregate({ where: { projectSlug: slug, userId }, _sum: { tokens: true } }))._sum.tokens ?? 0;
  const connect = (payees: Record<string, string>) => prisma.githubWorkSource.create({ data: { projectId: project.id, repo: "Org/Repo", payees, payFrom: new Date() } });

  beforeAll(async () => {
    owner = await prisma.user.create({ data: { email: `${slug}@test.goodtribes.org`, name: "Owner" } });
    project = await prisma.project.create({ data: { slug, title: "P", ownerId: owner.id, tags: [], sdgGoals: [], members: { create: { userId: owner.id, role: "FOUNDER" } } } });
  });
  afterAll(async () => {
    await prisma.ledgerJournalEntry.deleteMany({ where: { projectSlug: slug } });
    await prisma.tokenLedger.deleteMany({ where: { projectSlug: slug } });
    await prisma.notification.deleteMany({ where: { userId: owner.id } });
    await prisma.project.delete({ where: { id: project.id } });
    await prisma.user.delete({ where: { id: owner.id } });
  });

  it("pays the whole value also for work done with AI, waits for the unknown, and never pays twice", async () => {
    let s = await connect({ anna: owner.id });
    await saveRepoWork(s.id, { issues: [issue(1, "anna", true), issue(2, "anna", false), issue(3, "okand", false)], pulls: [] });
    // Two runs at once (the button and the cron): each piece is claimed once.
    const runs = await Promise.all([payGithubWork(s.id), payGithubWork(s.id)]);
    expect(runs.reduce((n, r) => n + r.paid, 0)).toBe(2);
    expect(await sum(owner.id)).toBe(40);
    // Nothing went to anyone else, the foundation included.
    expect(await prisma.tokenLedger.count({ where: { projectSlug: slug, userId: { not: owner.id } } })).toBe(0);

    // Reopened and finished again.
    await saveRepoWork(s.id, { issues: [issue(1, "anna", true, "OPEN")], pulls: [] });
    await saveRepoWork(s.id, { issues: [issue(1, "anna", true)], pulls: [] });
    await payGithubWork(s.id);
    // Disconnected and connected again, in another case.
    await prisma.githubWorkSource.delete({ where: { id: s.id } });
    s = await prisma.githubWorkSource.create({ data: { projectId: project.id, repo: "org/repo", payees: { anna: owner.id }, payFrom: new Date() } });
    await saveRepoWork(s.id, { issues: [issue(1, "anna", true), issue(2, "anna", false)], pulls: [] });
    await payGithubWork(s.id);
    expect(await sum(owner.id)).toBe(40);
    // Nothing went to anyone else, the foundation included.
    expect(await prisma.tokenLedger.count({ where: { projectSlug: slug, userId: { not: owner.id } } })).toBe(0);

    // Counted once when it is also a card on the board.
    await prisma.kanbanCard.create({ data: { projectSlug: slug, title: "x", column: "DONE", source: "github", githubItemId: "i1", githubRepoName: "Org/Repo", githubNumber: 1, createdById: owner.id } });
    const counts = await githubWorkCounts(project);
    expect([counts.extraDone, counts.byUser.get(owner.id)]).toEqual([1, 2]);
    // The project card in the lists adds the same number.
    expect((await githubExtraDoneBySlug([project, { id: "none", slug: "none" }])).get(slug)).toBe(1);
  });

  it("pays nobody who isn't a member, and nothing while the payout is off", async () => {
    const outsider = await prisma.user.create({ data: { email: `${slug}-ut@test.goodtribes.org` } });
    const s = await prisma.githubWorkSource.create({ data: { projectId: project.id, repo: "org/annat", payees: { ute: outsider.id, anna: owner.id } } });
    await saveRepoWork(s.id, { issues: [issue(9, "ute", false), issue(10, "anna", false)], pulls: [] });
    expect((await payGithubWork(s.id)).paid).toBe(0);
    await prisma.githubWorkSource.update({ where: { id: s.id }, data: { payFrom: new Date() } });
    expect((await payGithubWork(s.id)).paid).toBe(1);
    expect(await sum(outsider.id)).toBe(0);
    await prisma.user.delete({ where: { id: outsider.id } });
  });
});
