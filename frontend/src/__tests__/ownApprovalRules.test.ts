import { mayFinish, mayGiveOwnApproval, workersOn, type Approver } from "@/lib/ownApprovalRules";

// #1113: who takes a task to Done, and so who pays for it.
const founder: Approver = { userId: "f", isLead: true, mayOwn: true };
const lead: Approver = { userId: "l", isLead: true, mayOwn: false };
const trusted: Approver = { userId: "t", isLead: false, mayOwn: true };
const member: Approver = { userId: "m", isLead: false, mayOwn: false };
const card = (assigneeId: string | null, steps: (string | null)[] = [], more: object = {}) => ({ assigneeId, createdById: "x", subtasks: steps.map((completedById) => ({ completedById })), ...more });

describe("who takes a task to Done", () => {
  it.each([
    ["the founder, their own", founder, card("f"), true],
    ["the founder, someone else's", founder, card("m"), true],
    ["a lead, someone else's", lead, card("m"), true],
    ["a lead, their own", lead, card("l"), false],
    ["a lead, when they did a part of it", lead, card("m", ["m", "l"]), false],
    ["a lead, when others did all the steps of their card", lead, card("l", ["m"]), true],
    ["a lead given the right, their own", { ...lead, mayOwn: true }, card("l"), true],
    ["a member given the right, their own", trusted, card("t", ["t"]), true],
    ["a member given the right, someone else's", trusted, card("m"), false],
    ["a member given the right, shared work", trusted, card("t", ["t", "m"]), false],
    ["a member given the right, a card nobody has", trusted, card(null, [], { createdById: "t" }), false],
    ["a member, their own", member, card("m"), false],
    ["a lead, a card nobody has that they wrote", lead, card(null, [], { createdById: "l" }), false],
    ["a lead, a card nobody has that someone else wrote", lead, card(null), true],
    // One's own card of a task for several pays that person, whoever ticked its steps (#1010).
    ["a lead, their own card of a task for several", lead, card("l", ["m"], { forManyFromId: "a" }), false],
    ["nobody signed in", null, card("m"), false],
  ] as const)("%s", (_, who, c, may) => expect(mayFinish(c, who)).toBe(may));

  it("counts whoever is paid as having done it", () => {
    expect(workersOn(card("m", ["m", "l", "m"]))).toEqual(["m", "l"]);
    expect(workersOn(card("m", [null]))).toEqual(["m"]);
  });
});

describe("who gives the right", () => {
  const ask = (a: object) => mayGiveOwnApproval({ actorId: "l", ownerId: "f", ownerIsAgent: false, actorIsSiteAdmin: false, ...a });
  it("is the founder, and a site admin only when one of our agents owns the project", () => {
    expect(ask({ actorId: "f" })).toBe(true);
    expect(ask({})).toBe(false);
    expect(ask({ actorIsSiteAdmin: true })).toBe(false);
    expect(ask({ actorIsSiteAdmin: true, ownerIsAgent: true })).toBe(true);
    expect(ask({ ownerIsAgent: true })).toBe(false);
  });
});
