import { finishOnCard, handInSeen, isLastStep, onePayee, resultComment, taskView } from "@/lib/taskCardRules";

describe("Uppgiftskortet", () => {
  it("shows one view per state and reader", () => {
    const c = (column: string, assigneeId: string | null = "ali") => ({ column, assigneeId });
    expect(taskView(c("TODO", null), "ali", false)).toBe("free");
    expect(taskView(c("DOING"), "ali", false)).toBe("mine");
    expect(taskView(c("DOING"), "eva", true)).toBe("theirs");
    expect(taskView(c("DOING"), null, false)).toBe("theirs");
    expect(taskView(c("REVIEW"), "ali", false)).toBe("handedIn");
    expect(taskView(c("REVIEW"), "eva", true)).toBe("approve");
    expect(taskView(c("DONE"), "eva", true)).toBe("done");
    expect(taskView({ ...c("REVIEW"), source: "github" }, "eva", true)).toBe("github");
  });
  it("knows the step that would hand the card in", () => {
    const steps = [{ id: "a", done: true }, { id: "b", done: false }];
    expect(isLastStep(steps, "b")).toBe(true);
    expect(isLastStep(steps, "a")).toBe(false);
    expect(isLastStep([{ id: "a", done: false }, { id: "b", done: false }], "a")).toBe(false);
  });
  it("names a payee only when there is exactly one, the assignee", () => {
    expect(onePayee({ assigneeId: "ali", tokens: 20, steps: [] })).toEqual({ userId: "ali", tokens: 20 });
    expect(onePayee({ assigneeId: "ali", tokens: 20, steps: [{ completedById: "ali" }, { completedById: "eva" }] })).toBeNull();
    expect(onePayee({ assigneeId: "ali", tokens: 20, steps: [{ completedById: "eva" }] })).toBeNull();
    expect(onePayee({ assigneeId: null, tokens: 20, steps: [] })).toBeNull();
  });
  it("puts the words of this hand-in first, only while it waits, and never an earlier comment", () => {
    const list = [{ id: "a" }, { id: "b" }];
    expect(resultComment({ column: "REVIEW", handInCommentId: "a" }, list)).toEqual({ id: "a" });
    expect(resultComment({ column: "REVIEW", handInCommentId: null }, list)).toBeNull();
    expect(resultComment({ column: "REVIEW", handInCommentId: "hidden" }, list)).toBeNull();
    expect(resultComment({ column: "DOING", handInCommentId: "a" }, list)).toBeNull();
  });
  it("tells one hand-in from the next, and one payout from another", () => {
    const at = new Date("2026-12-26T15:00:00.000Z");
    const read = { handedInAt: at, handInCommentId: "a", assigneeId: "ali", tokens: 20, steps: [{ id: "1", completedById: "ali" }, { id: "2", completedById: "eva" }] };
    expect(handInSeen({ ...read, handedInAt: at.toISOString(), steps: [...read.steps].reverse() })).toBe(handInSeen(read));
    for (const change of [{ handedInAt: new Date() }, { handInCommentId: "b" }, { assigneeId: "eva" }, { tokens: 40 }, { steps: [] }]) expect(handInSeen({ ...read, ...change })).not.toBe(handInSeen(read));
  });
  it("sends finishing to the card when steps are left or a lead shares the pay", () => {
    expect(finishOnCard([], "ali", true)).toBe(false);
    expect(finishOnCard([{ done: false }], "ali", false)).toBe(true);
    const shared = [{ done: true, completedById: "eva" }];
    expect([finishOnCard(shared, "ali", true), finishOnCard(shared, "ali", false)]).toEqual([true, false]);
  });
});
