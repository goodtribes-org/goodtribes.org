// Outside the team a decision from before the work was in the open is what was
// decided and when: why, by whom and what people answered never leave the
// server. What is written in the open is read by everyone (#1073).
// And "since last time" (#996) keeps its place until the news has been read.
import { prisma } from "@/lib/prisma";

jest.mock("../../auth", () => ({ auth: async () => null }));
jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn() }));
let mockOnePlace = true;
jest.mock("../../lib/featureFlags", () => ({ ...jest.requireActual("../../lib/featureFlags"), isOnePlace: async () => mockOnePlace }));
jest.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string, values?: Record<string, unknown>) => [key, ...Object.values(values ?? {})].join(" "),
  getFormatter: async () => ({ number: String }),
}));

import { getAwaitingView, linkCandidates } from "@/lib/cardAwaiting";
import { changeFor, mayReadBoard } from "@/lib/boardReader";
import { getDecisionView } from "@/lib/decisions";
import { loadFieldThreads } from "@/lib/fieldComments";
import { pollsFor, readerFor, threadsFor, workReader } from "@/lib/openWork";
import { OPEN_FROM } from "@/lib/openWorkRules";
import { loadPendingWork } from "@/lib/pendingWork";
import { getProjectTimeline } from "@/lib/projectTimeline";
import { getTimelineEvents, lastVisitBefore, recordVisit } from "@/lib/timelineEvents";

const s = `${process.pid}-outside`;
const ids: Record<string, string> = {};
let project: { id: string; slug: string; phase: "PILOT" };
let decisionId = "";
let gateId = "";
// Said outright: what is written "now" has been in the open since OPEN_FROM.
const before = { createdAt: new Date(OPEN_FROM.getTime() - 86_400_000) };
const publishedAt = new Date(OPEN_FROM.getTime() - 2 * 86_400_000);

beforeAll(async () => {
  for (const k of ["Anna", "Folke", "Gunnel"]) ids[k] = (await prisma.user.create({ data: { email: `${k}-${s}@test.goodtribes.org`, name: `${k} Hemlig` } })).id;
  const p = await prisma.project.create({ data: { slug: `p-${s}`, title: "Promenad", phase: "PILOT", ownerId: ids.Anna, tags: [], sdgGoals: [], createdAt: publishedAt, publishedAt } });
  project = { id: p.id, slug: p.slug, phase: "PILOT" };
  await prisma.projectMember.createMany({ data: [{ projectId: p.id, userId: ids.Anna, role: "FOUNDER" }, { projectId: p.id, userId: ids.Folke, role: "FOLLOWER" }] });
  decisionId = (await prisma.projectDecision.create({ data: { ...before, projectId: p.id, title: "Vi går på förmiddagen", why: "Hemligt motiv", phase: "PILOT", decidedById: ids.Anna } })).id;
  gateId = (await prisma.phaseGateDecision.create({ data: { ...before, projectId: p.id, fromPhase: "IDEA", outcome: "CONTINUE", note: "Hemlig anteckning", decidedById: ids.Anna } })).id;
  await prisma.decisionReaction.create({ data: { ...before, decisionId, userId: ids.Anna, kind: "OBJECTION", text: "Hemlig invändning" } });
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
  const weeks = await getTimelineEvents(project, "sv", readerFor(false, null));
  for (const json of [JSON.stringify(timeline), JSON.stringify(weeks)]) {
    expect(json).toContain("Vi går på förmiddagen");
    expect(json).not.toContain("Hemlig");
  }
  expect(timeline.phases.flatMap((p) => p.looseDecisions)).toEqual([expect.objectContaining({ why: null, by: null, objections: 0, open: 0 })]);
});

it("the team sees it all", async () => {
  expect(await getDecisionView({ decisionId }, ids.Anna)).toMatchObject({ why: "Hemligt motiv" });
  expect(JSON.stringify(await getProjectTimeline(project, ids.Anna))).toContain("Hemligt motiv");
  expect(JSON.stringify(await getTimelineEvents(project, "sv", readerFor(true, null)))).toContain("Hemlig anteckning");
});

describe("written in the open", () => {
  const later = new Date(OPEN_FROM.getTime() + 86_400_000);
  const guests = () => [null, ids.Folke, ids.Gunnel];
  let openId = "", votes: string[] = [];
  beforeAll(async () => {
    const at = { createdAt: later };
    const poll = (title: string) => prisma.poll.create({ data: { projectSlug: project.slug, createdById: ids.Anna, title } });
    const [oldVote, newVote] = [await poll("Om det gamla"), await poll("Om det nya")];
    votes = [oldVote.id, newVote.id];
    await prisma.projectDecision.update({ where: { id: decisionId }, data: { pollId: oldVote.id } });
    openId = (await prisma.projectDecision.create({ data: { ...at, projectId: project.id, title: "Vi går varje vecka", why: "Fler hinner", phase: "PILOT", decidedById: ids.Anna, pollId: newVote.id } })).id;
    await prisma.decisionReaction.create({ data: { ...at, decisionId: openId, userId: ids.Anna, kind: "OBJECTION", text: "Vintern är mörk" } });
    // An answer given now to a decision from before opens nothing.
    await prisma.decisionReaction.create({ data: { ...at, decisionId, userId: ids.Anna, kind: "COMMENT", text: "Hemligt svar" } });
    const c = { projectId: project.id, authorId: ids.Anna, field: "leanCanvas.solution" };
    const old = await prisma.fieldComment.create({ data: { ...c, ...before, body: "Hemlig fråga" } });
    await prisma.fieldComment.createMany({ data: [{ ...c, ...at, parentId: old.id, body: "Hemligt svar" }, { ...c, ...at, body: "Räcker en timme?" }, { ...c, ...at, body: "Spam", hiddenAt: later }, { ...c, ...at, field: "impactFollowup.voiceWho", body: "Hemligt namn" }] });
    const r = { projectId: project.id, authorId: ids.Anna, proposedValue: "x" };
    await prisma.projectRevision.createMany({ data: [{ ...r, ...before, field: "leanCanvas.solution" }, { ...r, ...at, field: "leanCanvas.solution" }, { ...r, ...at, field: "leanCanvas.solution", hiddenAt: later }, { ...r, ...at, field: "impactFollowup.voiceQuote" }] });
  });
  afterEach(async () => {
    mockOnePlace = true;
    await prisma.project.update({ where: { id: project.id }, data: { publishedAt, hiddenAt: null } });
  });
  const visible = async (userId: string | null) => {
    const reader = await workReader(project.id, userId);
    const where = threadsFor(reader, false);
    return {
      decision: (await getDecisionView({ decisionId: openId }, userId))?.why ?? null,
      old: await getDecisionView({ decisionId }, userId),
      threads: where ? (await loadFieldThreads(project.id, undefined, where)).map((t) => t.root.body) : [],
      proposals: [...(await loadPendingWork(project.id, userId)).byField.values()].reduce((n, c) => n + c.proposals, 0),
      votes: (await prisma.poll.findMany({ where: { AND: [{ id: { in: votes } }, pollsFor(reader)] } })).map((p) => p.title),
    };
  };

  it("is read by everyone, and only that", async () => {
    for (const who of guests()) {
      expect(await visible(who)).toEqual({ decision: "Fler hinner", old: null, threads: ["Räcker en timme?"], proposals: 1, votes: ["Om det nya"] });
      const json = JSON.stringify([await getProjectTimeline(project, who), await getTimelineEvents(project, "sv", await workReader(project.id, who))]);
      expect(json).toContain("Fler hinner");
      expect(json).not.toMatch(/Hemlig(t|a)? (motiv|anteckning|invändning|svar)/);
    }
  });

  it("stays in the team without the one place, in a hidden project, and when it was written in a draft", async () => {
    const closed = { decision: null, old: null, threads: [], proposals: 0, votes: [] };
    mockOnePlace = false;
    for (const who of guests()) expect(await visible(who)).toEqual(closed);
    mockOnePlace = true;
    await prisma.project.update({ where: { id: project.id }, data: { hiddenAt: new Date() } });
    for (const who of guests()) expect(await visible(who)).toEqual(closed);
    await prisma.project.update({ where: { id: project.id }, data: { hiddenAt: null, publishedAt: new Date(later.getTime() + 1) } });
    for (const who of guests()) expect(await visible(who)).toEqual(closed);
  });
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
