const joinFindMany = jest.fn();
const offerFindMany = jest.fn();
const revisionFindMany = jest.fn();
const reactionFindMany = jest.fn();
const formFindMany = jest.fn();
const counts = { join: jest.fn(), offer: jest.fn(), revision: jest.fn(), reaction: jest.fn(), form: jest.fn() };

jest.mock("../lib/prisma", () => ({
  prisma: {
    projectJoinRequest: { findMany: (a: unknown) => joinFindMany(a), count: (a: unknown) => counts.join(a) },
    taskOffer: { findMany: (a: unknown) => offerFindMany(a), count: (a: unknown) => counts.offer(a) },
    projectRevision: { findMany: (a: unknown) => revisionFindMany(a), count: (a: unknown) => counts.revision(a) },
    decisionReaction: { findMany: (a: unknown) => reactionFindMany(a), count: (a: unknown) => counts.reaction(a) },
    projectFormResponse: { findMany: (a: unknown) => formFindMany(a), count: (a: unknown) => counts.form(a) },
  },
}));
// lib/decisions pulls in notifications and auth; only the two pure helpers are needed.
jest.mock("../lib/decisions", () => ({
  gateTitle: (from: string, outcome: string) => `Fasgrind ${from}: ${outcome}`,
  decisionHref: (slug: string, t: { decisionId?: string; gateDecisionId?: string }) =>
    `/projects/${slug}/tidslinje?${t.decisionId ? `beslut=${t.decisionId}` : `grind=${t.gateDecisionId}`}`,
}));

import { countProjectInbox, isWaitingLong, loadProjectInbox, sortInbox, type InboxItem } from "../lib/projectInbox";

const DAY = 86_400_000;
const NOW = new Date("2026-12-06T12:00:00Z").getTime();
const daysAgo = (n: number) => new Date(NOW - n * DAY);
const who = (id: string) => ({ id, name: id, image: null });
const project = { id: "p1", slug: "slogan" };

beforeEach(() => {
  jest.clearAllMocks();
  joinFindMany.mockResolvedValue([{ id: "j1", message: "Hej!", createdAt: daysAgo(2), user: who("anna") }]);
  offerFindMany.mockResolvedValue([{ id: "o1", answer: "Ja", message: null, createdAt: daysAgo(9), user: who("bo"), card: { id: "c1", title: "Fota" } }]);
  revisionFindMany.mockResolvedValue([{ id: "r1", field: "project.summary", createdAt: daysAgo(1), author: who("cia") }]);
  reactionFindMany.mockResolvedValue([
    { id: "x1", kind: "OBJECTION", text: "Nej", createdAt: daysAgo(4), decisionId: "d1", gateDecisionId: null, user: who("dan"), decision: { title: "Fem föräldrar" }, gateDecision: null },
    { id: "x2", kind: "QUESTION", text: "Varför?", createdAt: daysAgo(3), decisionId: null, gateDecisionId: "g1", user: who("eva"), decision: null, gateDecision: { fromPhase: "IDEA", outcome: "CONTINUE" } },
  ]);
  formFindMany.mockResolvedValue([{ id: "f1", name: null, email: "a@b.se", createdAt: daysAgo(5), form: { id: "form1", title: "Enkät" } }]);
});

describe("inbox helpers", () => {
  it("marks a row that has waited a week, not before", () => {
    expect(isWaitingLong(daysAgo(6.9), NOW)).toBe(false);
    expect(isWaitingLong(daysAgo(7), NOW)).toBe(true);
  });

  it("sorts oldest first", () => {
    const at = (id: string, d: number) => ({ kind: "join", id, at: daysAgo(d), who: who(id), message: null }) as InboxItem;
    expect(sortInbox([at("a", 1), at("b", 5), at("c", 3)]).map((i) => i.id)).toEqual(["b", "c", "a"]);
  });
});

describe("loadProjectInbox", () => {
  it("gathers every kind, oldest first, with links to where they're answered", async () => {
    const items = await loadProjectInbox(project, "lead");
    expect(items.map((i) => `${i.kind}:${i.id}`)).toEqual(["offer:o1", "form:f1", "reaction:x1", "reaction:x2", "join:j1", "revision:r1"]);
    expect(items.find((i) => i.id === "f1")).toMatchObject({ email: "a@b.se", href: "/projects/slogan/formular/form1?tab=answers" });
    expect(items.find((i) => i.id === "x1")).toMatchObject({ reaction: "OBJECTION", decision: "Fem föräldrar", href: "/projects/slogan/tidslinje?beslut=d1" });
    expect(items.find((i) => i.id === "x2")).toMatchObject({ reaction: "QUESTION", decision: "Fasgrind IDEA: CONTINUE", href: "/projects/slogan/tidslinje?grind=g1" });
    expect(items.find((i) => i.id === "r1")).toMatchObject({ href: "/projects/slogan/changes" });
  });

  it("asks only for what is still open: pending rows, untaken cards, unanswered reactions not by the viewer", async () => {
    await loadProjectInbox(project, "lead");
    expect(joinFindMany.mock.calls[0][0].where).toEqual({ projectId: "p1", status: "pending" });
    expect(offerFindMany.mock.calls[0][0].where).toEqual({ status: "PENDING", card: { projectSlug: "slogan", assigneeId: null } });
    expect(revisionFindMany.mock.calls[0][0].where).toEqual({ projectId: "p1", status: "PENDING" });
    expect(reactionFindMany.mock.calls[0][0].where).toMatchObject({ answeredAt: null, userId: { not: "lead" }, kind: { in: ["QUESTION", "OBJECTION"] } });
    expect(formFindMany.mock.calls[0][0].where).toEqual({ form: { projectId: "p1" }, email: { not: null }, handledAt: null });
  });

  it("counts the same sources for the menu", async () => {
    counts.join.mockResolvedValue(1);
    counts.offer.mockResolvedValue(2);
    counts.revision.mockResolvedValue(0);
    counts.reaction.mockResolvedValue(3);
    counts.form.mockResolvedValue(4);
    expect(await countProjectInbox(project, "lead")).toBe(10);
  });
});
