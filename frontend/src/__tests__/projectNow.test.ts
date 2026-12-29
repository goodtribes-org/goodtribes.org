import { pickNow, type NowFacts } from "../lib/projectNowRules";

const nothing: NowFacts = { review: null, waiting: 0, mine: null, handedIn: null, free: null, next: null };
const card = { id: "k", title: "Gå en runda" };

describe("what I can do now in a project (#1073)", () => {
  it("offers a newcomer a free task, or a question when there is none", () => {
    expect(pickNow({ ...nothing, free: { ...card, time: "MIN30" } })).toEqual({ kind: "free", card: { ...card, time: "MIN30" }, time: "MIN30" });
    expect(pickNow(nothing)).toEqual({ kind: "ask" });
  });
  it("lets me go on with what I have before anything new", () => {
    expect(pickNow({ ...nothing, mine: card, free: { ...card, time: null } }).kind).toBe("mine");
    expect(pickNow({ ...nothing, handedIn: card, free: { ...card, time: null } }).kind).toBe("handedIn");
  });
  it("puts people who wait before my own work", () => {
    expect(pickNow({ ...nothing, review: { ...card, by: "Maja" }, waiting: 2, mine: card })).toMatchObject({ kind: "review", by: "Maja" });
    expect(pickNow({ ...nothing, waiting: 2, mine: card })).toEqual({ kind: "waiting", count: 2 });
  });
});
