import { allowedKinds, lastQuestion, pickNudge, type NudgeInput } from "@/lib/coachNudge";

const now = Date.parse("2026-12-01T09:00:00Z");
const base: NudgeInput = { level: "DIRECT", todos: [], pulse: [], promises: [], unansweredCoach: null, now };

const join = { kind: "joinRequest" as const, id: "j1", name: "Sara", project: "Lunch i Sjöstan", href: "/x" };
const overdue = { kind: "task" as const, id: "t1", title: "Skriv avtalet", project: "Lunch i Sjöstan", href: "/x", due: new Date("2026-11-28"), overdue: true };
const next = { kind: "nextStep" as const, id: "s1", project: "Lunch i Sjöstan", step: "target_audience_interviews", href: "/x", projectStill: false };
const latePromise = { id: "p1", text: "ringa måltidschefen", dueAt: new Date("2026-11-29") };

describe("coach nudges by rules (#377)", () => {
  it("Av says nothing, whatever is waiting", () => {
    expect(allowedKinds("OFF")).toEqual([]);
    expect(pickNudge({ ...base, level: "OFF", todos: [join, overdue], promises: [latePromise] })).toBeNull();
  });

  it("Lugn only brings up what waits for your answer", () => {
    expect(pickNudge({ ...base, level: "CALM", todos: [overdue, next], promises: [latePromise] })).toBeNull();
    expect(pickNudge({ ...base, level: "CALM", todos: [overdue, join] })).toMatchObject({ kind: "waiting", key: "joinRequest", values: { name: "Sara" } });
  });

  it("Lugn brings up an unanswered coach question only while it's fresh", () => {
    const fresh = { id: "c1", createdAt: new Date(now - 86_400_000) };
    const old = { id: "c2", createdAt: new Date(now - 5 * 86_400_000) };
    expect(pickNudge({ ...base, level: "CALM", unansweredCoach: fresh })).toMatchObject({ key: "coachWaiting" });
    expect(pickNudge({ ...base, level: "CALM", unansweredCoach: old })).toBeNull();
  });

  it("Rak adds the daily message: an overdue task before the next step", () => {
    expect(pickNudge({ ...base, todos: [next, overdue] })).toMatchObject({ kind: "daily", key: "taskOverdue", values: { task: "Skriv avtalet" } });
    expect(pickNudge({ ...base, todos: [next] })).toMatchObject({ key: "nextStep", values: { step: "target_audience_interviews" } });
  });

  it("links the sentence to where the person can do it themselves (Codex H3)", () => {
    expect(pickNudge({ ...base, todos: [overdue] })?.doItHref).toBe(overdue.href);
    expect(pickNudge({ ...base, todos: [next] })?.doItHref).toBe(next.href);
  });

  it("Rak doesn't nag about promises or still projects", () => {
    expect(pickNudge({ ...base, promises: [latePromise], pulse: [{ title: "Cykelköket", status: "still", isLead: true }] })).toBeNull();
  });

  it("Pushig brings up a passed promise before the daily message", () => {
    expect(pickNudge({ ...base, level: "PUSHY", todos: [overdue], promises: [latePromise] })).toMatchObject({ kind: "push", key: "promiseLate", values: { text: "ringa måltidschefen" } });
    expect(pickNudge({ ...base, level: "PUSHY", pulse: [{ title: "Cykelköket", status: "still", isLead: true }] })).toMatchObject({ key: "projectStill" });
  });

  it("a promise without a date, or not yet due, isn't late", () => {
    const later = { id: "p2", text: "x", dueAt: new Date("2026-12-05") };
    const undated = { id: "p3", text: "y", dueAt: null };
    expect(pickNudge({ ...base, level: "PUSHY", promises: [later, undated] })).toBeNull();
  });

  it("what waits for your answer always comes first", () => {
    expect(pickNudge({ ...base, level: "PUSHY", todos: [overdue, join], promises: [latePromise] })).toMatchObject({ kind: "waiting" });
  });
});

describe("objections as coach nudges (#380)", () => {
  const objection = { id: "r1", who: "Ali", decision: "Lunch på tisdagar", project: "Lunch i Sjöstan", href: "/projects/lunch/tidslinje?beslut=d2" };
  it("an objection to your decision waits for your answer: shown from Lugn up, never on Av", () => {
    expect(pickNudge({ ...base, level: "CALM", objections: [objection] })).toMatchObject({ kind: "waiting", key: "objection", href: objection.href, values: { name: "Ali" } });
    expect(pickNudge({ ...base, level: "OFF", objections: [objection] })).toBeNull();
  });
  it("comes before a join request", () => {
    expect(pickNudge({ ...base, todos: [join], objections: [objection] })).toMatchObject({ key: "objection" });
  });
});

describe("lastQuestion", () => {
  it("picks the last sentence that asks something", () => {
    expect(lastQuestion("Fem kort ligger i granskas. Vem frågar du, och när? Jag kan skriva mejlet.")).toBe("Vem frågar du, och när?");
  });
  it("falls back to the last sentence and caps the length", () => {
    expect(lastQuestion("Bra jobbat.\nNu testar vi.")).toBe("Nu testar vi.");
    expect(lastQuestion(`${"a".repeat(300)}?`)).toHaveLength(240);
    expect(lastQuestion("")).toBe("");
  });
});
