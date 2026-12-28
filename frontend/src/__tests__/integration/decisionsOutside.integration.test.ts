// Outside the team a decision is what was decided and when (Niklas,
// 2026-12-26): why, by whom and what people answered never leave the server.
// And "since last time" (#996) keeps its place until the news has been read.
import { prisma } from "@/lib/prisma";

jest.mock("../../auth", () => ({ auth: async () => null }));
jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn() }));
jest.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string, values?: Record<string, unknown>) => [key, ...Object.values(values ?? {})].join(" "),
  getFormatter: async () => ({ number: String }),
}));

import { getAwaitingView, linkCandidates } from "@/lib/cardAwaiting";
import { changeFor, mayReadBoard } from "@/lib/boardReader";
import { getDecisionView } from "@/lib/decisions";
import { fetchActivityItems } from "@/lib/activityFeed";
import { getProjectTimeline } from "@/lib/projectTimeline";
import { getTimelineEvents, lastVisitBefore, recordVisit } from "@/lib/timelineEvents";

const s = `${process.pid}-outside`;
const ids: Record<string, string> = {};
let project: { id: string; slug: string; phase: "PILOT" };
let decisionId = "";
let gateId = "";

beforeAll(async () => {
  for (const k of ["Anna", "Folke", "Gunnel"]) ids[k] = (await prisma.user.create({ data: { email: `${k}-${s}@test.goodtribes.org`, name: `${k} Hemlig` } })).id;
  const p = await prisma.project.create({ data: { slug: `p-${s}`, title: "Promenad", phase: "PILOT", ownerId: ids.Anna, tags: [], sdgGoals: [], publishedAt: new Date() } });
  project = { id: p.id, slug: p.slug, phase: "PILOT" };
  await prisma.projectMember.createMany({ data: [{ projectId: p.id, userId: ids.Anna, role: "FOUNDER" }, { projectId: p.id, userId: ids.Folke, role: "FOLLOWER" }] });
  decisionId = (await prisma.projectDecision.create({ data: { projectId: p.id, title: "Vi går på förmiddagen", why: "Hemligt motiv", phase: "PILOT", decidedById: ids.Anna } })).id;
  gateId = (await prisma.phaseGateDecision.create({ data: { projectId: p.id, fromPhase: "IDEA", outcome: "CONTINUE", note: "Hemlig anteckning", decidedById: ids.Anna } })).id;
  await prisma.decisionReaction.create({ data: { decisionId, userId: ids.Anna, kind: "OBJECTION", text: "Hemlig invändning" } });
});

afterAll(async () => {
  await prisma.project.delete({ where: { id: project.id } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
});

it.each([["a guest", null], ["a follower", "Folke"], ["a stranger", "Gunnel"]])("%s sees what was decided, never why or who", async (_, who) => {
  const userId = who ? ids[who] : null;
  expect(await getDecisionView({ decisionId }, userId)).toBeNull();
  expect(await getDecisionView({ gateDecisionId: gateId }, userId)).toBeNull();
  const timeline = await getProjectTimeline(project, userId);
  const weeks = await getTimelineEvents(project, "sv", false);
  for (const json of [JSON.stringify(timeline), JSON.stringify(weeks)]) {
    expect(json).toContain("Vi går på förmiddagen");
    expect(json).not.toContain("Hemlig");
  }
  expect(timeline.phases.flatMap((p) => p.looseDecisions)).toEqual([expect.objectContaining({ why: null, by: null, objections: 0, open: 0 })]);
});

it("the team sees it all", async () => {
  expect(await getDecisionView({ decisionId }, ids.Anna)).toMatchObject({ why: "Hemligt motiv" });
  expect(JSON.stringify(await getProjectTimeline(project, ids.Anna))).toContain("Hemligt motiv");
  expect(JSON.stringify(await getTimelineEvents(project, "sv", true))).toContain("Hemlig anteckning");
});

it("what the team writes to each other on a card stays in the team (#1064)", async () => {
  const card = await prisma.kanbanCard.create({ data: { projectSlug: project.slug, createdById: ids.Anna, title: "Ring kommunen" } });
  await prisma.kanbanCardComment.create({ data: { cardId: card.id, authorId: ids.Anna, body: "Hemligt telefonnummer" } });
  const scope = { projectId: project.id, projectSlug: project.slug };
  expect(JSON.stringify(await fetchActivityItems(50))).not.toContain("Hemligt telefonnummer");
  expect(JSON.stringify(await fetchActivityItems(50, { ...scope, team: false }))).not.toContain("Hemligt telefonnummer");
  expect(JSON.stringify(await fetchActivityItems(50, { ...scope, team: true }))).toContain("Hemligt telefonnummer");

  const change = (assigneeId: string | null) => JSON.stringify({ action: "updated", card: { id: card.id, assigneeId, comments: [{ body: "Hemligt telefonnummer" }] } });
  for (const userId of [null, ids.Folke, ids.Gunnel]) expect(await changeFor(project.slug, userId, change(null))).not.toContain("Hemligt");
  expect(await changeFor(project.slug, ids.Gunnel, change(ids.Gunnel))).toContain("Hemligt");
  expect(await changeFor(project.slug, ids.Anna, change(null))).toContain("Hemligt");
});

it("a card's question, who it went to and the vote objections started stay in the team", async () => {
  const poll = await prisma.poll.create({ data: { projectSlug: project.slug, createdById: ids.Anna, title: "Ska beslutet stå kvar?" } });
  await prisma.projectDecision.update({ where: { id: decisionId }, data: { pollId: poll.id } });
  const wait = { projectSlug: project.slug, createdById: ids.Anna, awaitingDecisionAt: new Date(), awaitingDecisionNote: "Hemlig fråga", awaitingPollId: poll.id, awaitingLinkedAt: new Date() };
  const card = await prisma.kanbanCard.create({ data: { ...wait, title: "Boka lokal", awaitingDecisionById: ids.Anna } });
  // Gunnel isn't in the team but took an open task, and asked something herself.
  const hers = await prisma.kanbanCard.create({ data: { ...wait, title: "Måla skylt", openToPublic: true, assigneeId: ids.Gunnel, awaitingDecisionById: ids.Gunnel, awaitingDecisionNote: "Vilken färg?" } });

  for (const userId of [null, ids.Folke, ids.Gunnel]) {
    expect(await getAwaitingView(card.id, userId)).toMatchObject({ state: "waiting", note: null, markedBy: null, askedLeads: null, link: null });
  }
  expect(await getAwaitingView(hers.id, ids.Gunnel)).toMatchObject({ state: "waiting", note: "Vilken färg?", askedLeads: null, link: null });
  expect((await linkCandidates(hers.id, ids.Gunnel)).map((c) => c.id)).not.toContain(poll.id);
  expect(await getAwaitingView(card.id, ids.Anna)).toMatchObject({ state: "vote_open", note: "Hemlig fråga", link: { id: poll.id } });
  expect((await linkCandidates(card.id, ids.Anna)).map((c) => c.id)).toContain(poll.id);
});

it("an open board follows what the person may read now", async () => {
  const raw = JSON.stringify({ action: "updated", card: { id: "k", awaitingDecisionNote: "Hemlig fråga", awaitingPollId: "p" } });
  const role = (r: "MEMBER" | "FOLLOWER") => prisma.projectMember.updateMany({ where: { projectId: project.id, userId: ids.Folke }, data: { role: r } });
  await role("MEMBER");
  expect(await changeFor(project.slug, ids.Folke, raw)).toBe(raw);
  await role("FOLLOWER");
  expect(await changeFor(project.slug, ids.Folke, raw)).toBe('{"action":"updated","card":{"id":"k"}}');
  await prisma.project.update({ where: { id: project.id }, data: { hiddenAt: new Date() } });
  expect(await changeFor(project.slug, ids.Folke, raw)).toBeNull();
  expect(await mayReadBoard(project.slug, null)).toBe(false);
  expect(await changeFor(project.slug, ids.Anna, raw)).toBe(raw);
  await prisma.project.update({ where: { id: project.id }, data: { hiddenAt: null } });
});

it("keeps what is new until it has been read, also when two pages write at once", async () => {
  await recordVisit(project.id, ids.Anna);
  expect(await lastVisitBefore(project.id, ids.Anna)).toEqual({ since: null, unread: false });
  const before = new Date(Date.now() - 30 * 86_400_000);
  await prisma.projectVisit.updateMany({ where: { userId: ids.Anna }, data: { seenAt: before } });
  await Promise.all([recordVisit(project.id, ids.Anna), recordVisit(project.id, ids.Anna)]);
  expect(await lastVisitBefore(project.id, ids.Anna)).toEqual({ since: before, unread: true });
  await Promise.all([recordVisit(project.id, ids.Anna), recordVisit(project.id, ids.Anna, true)]);
  expect(await lastVisitBefore(project.id, ids.Anna)).toEqual({ since: before, unread: false });
});
