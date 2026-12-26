import { isLastStep, onePayee, resultComment, taskView } from "@/lib/taskCardRules";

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
  it("puts the doer's last words first, only while it waits", () => {
    const list = [{ authorId: "ali", n: 1 }, { authorId: "ali", n: 2 }, { authorId: "eva", n: 3 }];
    expect(resultComment({ column: "REVIEW", assigneeId: "ali" }, list)).toEqual({ authorId: "ali", n: 2 });
    expect(resultComment({ column: "DOING", assigneeId: "ali" }, list)).toBeNull();
  });
});
