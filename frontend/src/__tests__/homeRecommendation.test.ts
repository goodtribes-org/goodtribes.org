import { mainRecommendation } from "../lib/homeRecommendation";

const step = { key: "lean_canvas_created", label: "Social Lean Canvas", href: "/p/ide?step=lean_canvas_created" };
const due = { id: "c1", title: "Kontakta tre skolor", href: "/p/tasks?card=c1", due: "19 jan.", overdue: false };
const review = { id: "rev-c2", kind: "review" as const, title: "Godkänn: Boka intervjuer", href: "/p/tasks?card=c2" };
const gate = { id: "gate", kind: "gate" as const, title: "Vidare till Uppstart", href: "/p/ide" };
const empty = { waiting: [], decisions: [], dueCard: null, step: null };

describe("mainRecommendation (#768)", () => {
  it("puts others waiting on you first, what blocks them before an offer that can wait", () => {
    const r = mainRecommendation({ ...empty, waiting: [{ key: "offers", label: "2 erbjudanden", href: "/x" }], decisions: [review], dueCard: due, step });
    expect(r).toMatchObject({ source: { kind: "decision", id: "rev-c2" }, reason: "waitingOnYou" });
    expect(mainRecommendation({ ...empty, waiting: [{ key: "offers", label: "2 erbjudanden", href: "/x" }], dueCard: due, step })).toMatchObject({ source: { kind: "waiting", key: "offers" } });
    expect(mainRecommendation({ ...empty, decisions: [gate, review], dueCard: due, step })).toMatchObject({ source: { kind: "decision", id: "rev-c2" }, reason: "waitingOnYou" });
  });
  it("then your card due soon or overdue, before the step", () => {
    expect(mainRecommendation({ ...empty, dueCard: due, step })).toMatchObject({ source: { kind: "card", id: "c1" }, reason: "dueSoon", due: "19 jan." });
    expect(mainRecommendation({ ...empty, dueCard: { ...due, overdue: true }, step })?.reason).toBe("overdue");
  });
  it("then the step you're on, and the decision point only when nothing else is left", () => {
    expect(mainRecommendation({ ...empty, decisions: [gate], step })).toMatchObject({ source: { kind: "step" }, reason: "nextStep" });
    expect(mainRecommendation({ ...empty, decisions: [gate] })).toMatchObject({ source: { kind: "decision", id: "gate" }, reason: "gate" });
  });
  it("a join request comes after decisions but before your own work", () => {
    expect(mainRecommendation({ ...empty, waiting: [{ key: "join", label: "1 vill gå med", href: "/m" }], dueCard: due })).toMatchObject({ source: { kind: "waiting", key: "join" } });
  });
  it("recommends nothing when nothing applies", () => {
    expect(mainRecommendation(empty)).toBeNull();
  });
});
