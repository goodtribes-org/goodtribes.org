import { checkFounderAsk, founderDeadline, nextHandoverStep, tokenOrder, type HandoverAsk } from "../lib/dreamHandoverRules";

const released = new Date("2026-12-01T12:00:00Z");
const day = (n: number) => new Date(released.getTime() + n * 86_400_000);
const holders = [
  { userId: "b", tokens: 10, firstAt: day(-30) },
  { userId: "owner", tokens: 50, firstAt: day(-40) },
  { userId: "a", tokens: 20, firstAt: day(-20) },
  { userId: "c", tokens: 10, firstAt: day(-35) },
  { userId: "zero", tokens: 0, firstAt: day(-50) },
];
const ask = (userId: string, status: HandoverAsk["status"], expiresAt: Date, askedBy: HandoverAsk["askedBy"] = "TOKENS"): HandoverAsk => ({ userId, status, expiresAt, askedBy });
const step = (now: Date, asks: HandoverAsk[], interests: { userId: string; createdAt: Date }[] = []) =>
  nextHandoverStep({ releasedAt: released, now, ownerId: "owner", asks, holders, interests });

describe("dream handover (#667)", () => {
  it("orders holders by tokens, then who got tokens first, and drops empty balances", () => {
    expect(tokenOrder(holders).map((h) => h.userId)).toEqual(["owner", "a", "c", "b"]);
  });

  it("gives the founder a week before asking anyone", () => {
    expect(step(day(3), [])).toEqual({ kind: "wait", reason: "founder", until: founderDeadline(released) });
    expect(step(day(7), [])).toEqual({ kind: "ask", userId: "a" });
  });

  it("waits for an open question's answer", () => {
    expect(step(day(9), [ask("a", "OPEN", day(14))])).toEqual({ kind: "wait", reason: "answer", until: day(14) });
  });

  it("moves on after a no, or a week without an answer", () => {
    expect(step(day(9), [ask("a", "DECLINED", day(14))])).toEqual({ kind: "ask", userId: "c" });
    expect(step(day(15), [ask("a", "OPEN", day(14))])).toEqual({ kind: "ask", userId: "c" });
    expect(step(day(22), [ask("a", "EXPIRED", day(14)), ask("c", "DECLINED", day(21))])).toEqual({ kind: "ask", userId: "b" });
  });

  it("goes on in token order at once when the founder's own question got a no", () => {
    expect(step(day(2), [ask("x", "DECLINED", day(9), "FOUNDER")])).toEqual({ kind: "ask", userId: "a" });
  });

  it("keeps a holder whose question the founder cancelled in the queue", () => {
    expect(step(day(10), [ask("a", "CANCELLED", day(14)), ask("x", "DECLINED", day(16), "FOUNDER")])).toEqual({ kind: "ask", userId: "a" });
  });

  it("gives it to the first who asked to take over once every holder has been asked", () => {
    const asks = [ask("a", "DECLINED", day(14)), ask("c", "EXPIRED", day(21)), ask("b", "DECLINED", day(28))];
    const interests = [
      { userId: "late", createdAt: day(5) },
      { userId: "early", createdAt: day(1) },
    ];
    expect(step(day(30), asks, interests)).toEqual({ kind: "give", userId: "early" });
    expect(step(day(30), asks)).toEqual({ kind: "wait", reason: "no_interest" });
  });

  it("checks who the founder may ask", () => {
    expect(checkFounderAsk({ isFounder: true, released: true, targetIsOwner: false, targetEligible: true })).toEqual({ ok: true });
    expect(checkFounderAsk({ isFounder: false, released: true, targetIsOwner: false, targetEligible: true })).toEqual({ ok: false, error: "not_founder" });
    expect(checkFounderAsk({ isFounder: true, released: false, targetIsOwner: false, targetEligible: true })).toEqual({ ok: false, error: "not_released" });
    expect(checkFounderAsk({ isFounder: true, released: true, targetIsOwner: true, targetEligible: true })).toEqual({ ok: false, error: "self" });
    expect(checkFounderAsk({ isFounder: true, released: true, targetIsOwner: false, targetEligible: false })).toEqual({ ok: false, error: "not_eligible" });
  });
});
