jest.mock("../lib/prisma", () => ({ prisma: {} }));
jest.mock("../lib/projectSignals", () => ({ getAutoDoneKeys: jest.fn() }));

import { buildTimeline, cardWorth, type RawCard } from "../lib/projectTimeline";

const niklas = { id: "u1", name: "Niklas", image: null };
const sara = { id: "u2", name: "Sara", image: null };
const card = (over: Partial<RawCard>): RawCard => ({
  id: "c",
  title: "Kort",
  column: "TODO",
  phase: "IDEA",
  stepKey: "target_audience_interviews",
  priority: "normal",
  lockedTokenValue: null,
  dueDate: null,
  assignee: null,
  ledger: [],
  ...over,
});

describe("project timeline (#379)", () => {
  it("a card is worth its locked value, else its priority's", () => {
    expect(cardWorth({ lockedTokenValue: null, priority: "high" })).toBe(30);
    expect(cardWorth({ lockedTokenValue: 15, priority: "high" })).toBe(15);
  });

  it("puts cards under their phase and step, and marks the current phase", () => {
    const tl = buildTimeline({
      currentPhase: "IDEA",
      doneKeys: new Set(["dream_defined"]),
      gates: [],
      cards: [card({ id: "a" }), card({ id: "b", phase: "PILOT", stepKey: null })],
    });
    const idea = tl.phases.find((p) => p.phase === "IDEA")!;
    expect(idea.status).toBe("current");
    expect(idea.steps.find((s) => s.key === "target_audience_interviews")!.cards.map((c) => c.id)).toEqual(["a"]);
    expect(idea.steps.find((s) => s.key === "dream_defined")!.done).toBe(true);
    const pilot = tl.phases.find((p) => p.phase === "PILOT")!;
    expect(pilot.status).toBe("coming");
    expect(pilot.loose.map((c) => c.id)).toEqual(["b"]);
  });

  it("'Du är här' is the first step of the current phase that isn't done", () => {
    const tl = buildTimeline({ currentPhase: "IDEA", doneKeys: new Set(["dream_defined"]), gates: [], cards: [] });
    const idea = tl.phases.find((p) => p.phase === "IDEA")!;
    expect(idea.steps.filter((s) => s.here)).toHaveLength(1);
    expect(idea.steps.find((s) => s.here)!.key).not.toBe("dream_defined");
  });

  it("SPRINT cards land in Idé", () => {
    const tl = buildTimeline({ currentPhase: "SPRINT", doneKeys: new Set(), gates: [], cards: [card({ id: "s", phase: "SPRINT" })] });
    expect(tl.phases.find((p) => p.phase === "IDEA")!.status).toBe("current");
    expect(tl.phases.find((p) => p.phase === "IDEA")!.steps.flatMap((s) => s.cards).map((c) => c.id)).toEqual(["s"]);
  });

  it("done cards show who got tokens for the work (not the creator/approver bonuses); reversed rows net out", () => {
    const tl = buildTimeline({
      currentPhase: "IDEA",
      doneKeys: new Set(),
      gates: [],
      cards: [
        card({ id: "d", column: "DONE", ledger: [
          { tokens: 12, reason: "Prioritetsbaserad utbetalning (normal): Kort", user: niklas },
          { tokens: 8, reason: "Prioritetsbaserad utbetalning (normal): Kort", user: sara },
          { tokens: 8, reason: "Prioritetsbaserad utbetalning (normal): Kort", user: sara },
          { tokens: -8, reason: "Prioritetsbaserad utbetalning (normal): Kort", user: sara },
          { tokens: 5, reason: "Kortskapare-bonus: Kort", user: niklas },
          { tokens: 5, reason: "Godkännande-bonus: Kort", user: sara },
        ] }),
        card({ id: "o", priority: "high" }),
      ],
    });
    const idea = tl.phases.find((p) => p.phase === "IDEA")!;
    const done = idea.steps.flatMap((s) => s.cards).find((c) => c.id === "d")!;
    expect(done.earned.map((e) => [e.person.name, e.tokens])).toEqual([["Niklas", 12], ["Sara", 8]]);
    expect(idea.worth).toBe(50);
    expect(idea.earned).toBe(20);
  });

  it("leaves the wishlist out and gathers cards without a phase", () => {
    const tl = buildTimeline({ currentPhase: "IDEA", doneKeys: new Set(), gates: [], cards: [card({ id: "w", column: "BACKLOG" }), card({ id: "u", phase: null, stepKey: null })] });
    expect(tl.phases.flatMap((p) => [...p.steps.flatMap((s) => s.cards), ...p.loose]).map((c) => c.id)).toEqual([]);
    expect(tl.untagged.map((c) => c.id)).toEqual(["u"]);
  });

  it("gate decisions go to the phase they were taken in", () => {
    const tl = buildTimeline({
      currentPhase: "PILOT",
      doneKeys: new Set(),
      cards: [],
      gates: [{ id: "g1", outcome: "CONTINUE", note: "Klart", by: "Niklas", openTaskCount: 2, support: 1, objections: 0, open: 0, readable: true, fromPhase: "IDEA", createdAt: new Date("2026-11-20T10:00:00Z") }],
    });
    expect(tl.phases.find((p) => p.phase === "IDEA")!.gates).toEqual([{ id: "g1", outcome: "CONTINUE", note: "Klart", by: "Niklas", openTaskCount: 2, support: 1, objections: 0, open: 0, readable: true, date: "2026-11-20" }]);
    expect(tl.phases.find((p) => p.phase === "IDEA")!.status).toBe("done");
  });

  it("decisions go under their step; without a step, loose in their phase", () => {
    const d = (over: object) => ({ id: "d", title: "Beslut", why: null, date: "2026-11-29", by: "Niklas", support: 0, objections: 0, open: 0, readable: true, phase: "IDEA" as const, stepKey: null, ...over });
    const tl = buildTimeline({
      currentPhase: "IDEA",
      doneKeys: new Set(),
      gates: [],
      cards: [],
      decisions: [d({ id: "d1", stepKey: "target_audience_interviews" }), d({ id: "d2" }), d({ id: "d3", phase: null })],
    });
    const idea = tl.phases.find((p) => p.phase === "IDEA")!;
    expect(idea.steps.find((s) => s.key === "target_audience_interviews")!.decisions.map((x) => x.id)).toEqual(["d1"]);
    expect(idea.looseDecisions.map((x) => x.id)).toEqual(["d2", "d3"]);
    expect(idea.steps[0].decisions[0] ?? null).toBeNull();
  });
  it("phase dates come from PhaseTarget, and only the current phase can be late (#697)", () => {
    const tl = buildTimeline({
      currentPhase: "PILOT",
      doneKeys: new Set(),
      gates: [],
      cards: [],
      targets: [{ phase: "SPRINT", startDate: new Date("2026-01-01"), targetDate: new Date("2026-02-01") }],
      now: new Date("2026-12-01"),
    });
    const idea = tl.phases.find((p) => p.phase === "IDEA")!;
    expect(idea.start).toBe("2026-01-01");
    expect(idea.target).toBe("2026-02-01");
  });

  it("the current phase past its target is late", () => {
    const tl = buildTimeline({
      currentPhase: "IDEA",
      doneKeys: new Set(),
      gates: [],
      cards: [],
      targets: [{ phase: "IDEA", startDate: null, targetDate: new Date("2026-11-01") }],
      now: new Date("2026-12-01"),
    });
    expect(tl.phases.find((p) => p.phase === "IDEA")!.late).toBe(true);
    expect(tl.phases.find((p) => p.phase !== "IDEA")!.late).toBe(false);
  });
});
