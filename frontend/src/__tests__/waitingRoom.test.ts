const cards = jest.fn(), partners = jest.fn(), comments = jest.fn(), cardCount = jest.fn(), partnerCount = jest.fn(), inbox = jest.fn(), membership = jest.fn();
jest.mock("../lib/prisma", () => ({
  prisma: {
    projectMember: { findUnique: () => membership() },
    kanbanCard: { findMany: (a: unknown) => cards(a), count: (a: unknown) => cardCount(a) },
    partnership: { findMany: (a: unknown) => partners(a), count: (a: unknown) => partnerCount(a) },
    kanbanCardComment: { findMany: (a: unknown) => comments(a) },
  },
}));
jest.mock("../lib/projectInbox", () => ({ loadProjectInbox: () => inbox(), countProjectInbox: async () => 1 }));

import { countWaiting, loadWaiting } from "../lib/waitingRoom";

const day = (n: number) => new Date(Date.UTC(2026, 11, n));
const project = { id: "p1", slug: "laga" };
beforeEach(() => {
  jest.clearAllMocks();
  inbox.mockResolvedValue([{ kind: "join", id: "j1", at: day(5), who: { id: "a", name: "A", image: null }, message: null }]);
  cards.mockResolvedValue([{ id: "c1", title: "Fota", handedInAt: day(2), updatedAt: day(9), handInCommentId: "k1", assignee: { id: "m", name: "Maja", image: null } }, { id: "c2", title: "Äldre", handedInAt: null, updatedAt: day(8), handInCommentId: null, assignee: null }]);
  comments.mockResolvedValue([{ id: "k1", body: "Det gick bra" }]);
  partners.mockResolvedValue([{ id: "p1", createdAt: day(1), description: null, organisation: { id: "o", name: "Org", slug: "org", imageUrl: null } }]);
  cardCount.mockResolvedValue(2);
  partnerCount.mockResolvedValue(1);
  membership.mockResolvedValue({ role: "ADMIN", mayApproveOwn: false, project: { ownerId: "f" } });
});

it("puts everything together, oldest first, with what was said when it was handed in", async () => {
  const all = await loadWaiting({ project, me: "me", realLead: true });
  expect(all.map((i) => i.id)).toEqual(["p1", "c1", "j1", "c2"]);
  expect(all[1]).toMatchObject({ kind: "card", text: "Det gick bra" });
  expect(await countWaiting({ project, me: "me", realLead: true })).toBe(4);
});
it("leaves out one's own cards and the ones GitHub handles", async () => {
  await loadWaiting({ project, me: "me", realLead: true });
  expect(cards.mock.calls[0][0].where).toMatchObject({ column: "REVIEW", source: { not: "github" }, OR: [{ assigneeId: null }, { assigneeId: { not: "me" } }] });
});
it("leaves out work the lead did a part of, unless they may approve their own (#1113)", async () => {
  await loadWaiting({ project, me: "me", realLead: true });
  expect(JSON.stringify(cards.mock.calls[0][0].where.NOT)).toContain('"completedById":"me"');
  membership.mockResolvedValue({ role: "FOUNDER", mayApproveOwn: false, project: { ownerId: "me" } });
  await loadWaiting({ project, me: "me", realLead: true });
  expect(cards.mock.calls[1][0].where.NOT).toBeUndefined();
});
it("gives a site admin passing through only the inbox", async () => {
  expect((await loadWaiting({ project, me: "me", realLead: false })).map((i) => i.id)).toEqual(["j1"]);
  expect(await countWaiting({ project, me: "me", realLead: false })).toBe(1);
  expect(cards).not.toHaveBeenCalled();
});
