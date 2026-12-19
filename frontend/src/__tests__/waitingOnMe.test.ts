import { buildWaiting, type WaitingRow } from "../lib/waitingOnMeRules";

const row = (key: string, kind: WaitingRow["kind"], at: string, count?: number): WaitingRow => ({ key, kind, title: key, project: "Datordonation", href: `/x/${key}`, at: new Date(at), count });

describe("buildWaiting (#776)", () => {
  it("splits decisions from requests and counts unique items once", () => {
    const w = buildWaiting([row("rev-1", "review", "2026-12-10"), row("rev-1", "review", "2026-12-10"), row("inv-1", "invite", "2026-12-01")]);
    expect(w.decide.map((r) => r.key)).toEqual(["rev-1"]);
    expect(w.request.map((r) => r.key)).toEqual(["inv-1"]);
    expect(w.total).toBe(2);
    expect(w.byKind).toEqual({ review: 1, invite: 1 });
  });
  it("puts what holds others up first, then the oldest", () => {
    const w = buildWaiting([row("prop", "proposals", "2026-12-01", 3), row("rev-new", "review", "2026-12-12"), row("obj", "objection", "2026-12-15"), row("rev-old", "review", "2026-12-05")]);
    expect(w.decide.map((r) => r.key)).toEqual(["obj", "rev-old", "rev-new", "prop"]);
    expect(w.total).toBe(6);
  });
  it("is empty when nothing waits", () => {
    expect(buildWaiting([])).toEqual({ decide: [], request: [], total: 0, byKind: {} });
  });
});

describe("buildWaiting counts beyond the rows shown", () => {
  it("uses the real number when more exist than were fetched", () => {
    const rows = Array.from({ length: 20 }, (_, i) => row(`rev-${i}`, "review", "2026-12-10"));
    const w = buildWaiting(rows, { review: 22 });
    expect(w.decide).toHaveLength(20);
    expect(w.byKind.review).toBe(22);
    expect(w.total).toBe(22);
  });
});
