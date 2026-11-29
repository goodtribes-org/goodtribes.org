jest.mock("../lib/prisma", () => ({ prisma: {} }));
jest.mock("../lib/notify", () => ({ createNotification: jest.fn() }));
jest.mock("../lib/authz", () => ({ getProjectRole: jest.fn(), isLeadRole: jest.fn() }));

import { decisionHref, objectionStatus } from "../lib/decisions";

describe("decisions: objections in hindsight (#380)", () => {
  const holdings = new Map([
    ["niklas", 40],
    ["sara", 30],
    ["ali", 20],
  ]);

  it("a third of the project's tokens is the line for a vote", () => {
    expect(objectionStatus(["ali"], holdings)).toEqual({ objectionTokens: 20, total: 90, threshold: 30, reached: false });
    expect(objectionStatus(["sara"], holdings)).toMatchObject({ objectionTokens: 30, reached: true });
    expect(objectionStatus(["ali", "sara"], holdings)).toMatchObject({ objectionTokens: 50, reached: true });
  });

  it("the same person objecting twice counts once", () => {
    expect(objectionStatus(["ali", "ali"], holdings).objectionTokens).toBe(20);
  });

  it("someone without tokens can object, but weighs nothing", () => {
    expect(objectionStatus(["guest"], holdings)).toMatchObject({ objectionTokens: 0, reached: false });
  });

  it("a project without tokens never goes to a vote", () => {
    expect(objectionStatus(["ali"], new Map())).toEqual({ objectionTokens: 0, total: 0, threshold: 0, reached: false });
  });

  it("negative balances (reversed payouts) don't count", () => {
    expect(objectionStatus(["x"], new Map([["x", -10], ["y", 30]]))).toMatchObject({ objectionTokens: 0, total: 30, threshold: 10 });
  });

  it("links open the decision on the timeline", () => {
    expect(decisionHref("lunch", { decisionId: "d1" })).toBe("/projects/lunch/tidslinje?beslut=d1");
    expect(decisionHref("lunch", { gateDecisionId: "g1" })).toBe("/projects/lunch/tidslinje?grind=g1");
  });
});
