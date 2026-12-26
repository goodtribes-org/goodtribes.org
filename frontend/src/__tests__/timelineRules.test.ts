import { describe, expect, it } from "@jest/globals";
import { buildWeeks, monday, newsSince, nextVisit, nextWeek, placePhases, swedishDay, unread, type TimelineEvent, type TimelinePhaseMark } from "../lib/timelineRules";

const ev = (id: string, day: string, over: Partial<TimelineEvent> = {}): TimelineEvent => ({ id, kind: "done", day, at: `${day}T10:00:00.000Z`, title: id, note: null, who: [], ...over });
const mark = (phase: string, state: TimelinePhaseMark["state"], day: string | null = null): TimelinePhaseMark => ({ phase, state, day });

describe("timeline week by week (#996)", () => {
  it("starts the week on Monday, in Swedish time", () => {
    expect(monday("2026-12-26")).toBe("2026-12-21");
    expect(monday("2026-12-21")).toBe("2026-12-21");
    expect(monday("2027-01-03")).toBe("2026-12-28");
    expect(swedishDay(new Date("2026-12-20T23:30:00Z"))).toBe("2026-12-21");
  });

  it("puts everything in its week and shows a few weeks ahead", () => {
    const { first, now, weeks } = buildWeeks([ev("b", "2026-12-23"), ev("a", "2026-12-01"), ev("c", "2026-12-22")], "2026-12-01", "2026-12-26");
    expect(first).toBe("2026-11-30");
    expect(now).toBe(3);
    expect(weeks).toHaveLength(7);
    expect(weeks[0].map((e) => e.id)).toEqual(["a"]);
    expect(weeks[3].map((e) => e.id)).toEqual(["c", "b"]);
  });

  it("does not run years ahead for one far-off date", () => {
    const { now, weeks } = buildWeeks([ev("far", "2031-01-01", { at: null })], "2026-12-01", "2026-12-26");
    expect(weeks).toHaveLength(now + 27);
    expect(weeks.flat()).toHaveLength(0);
  });

  it("steps over quiet weeks but stops at this week", () => {
    const weeks = [[1], [], [], [], [1], []];
    expect(nextWeek(weeks, 0, 1, 2)).toBe(2);
    expect(nextWeek(weeks, 2, 1, 2)).toBe(4);
    expect(nextWeek(weeks, 4, 1, 2)).toBeNull();
    expect(nextWeek(weeks, 2, -1, 2)).toBe(0);
    expect(nextWeek(weeks, 0, -1, 2)).toBeNull();
  });

  it("places the phases in order and never on top of each other", () => {
    const first = "2026-11-30";
    const apart = (at: number[]) => at.slice(1).every((x, i) => x - at[i] >= 70);
    // Began the same week, one planned, the rest without a day.
    const a = placePhases([mark("IDEA", "done", first), mark("PILOT", "current", "2026-12-02"), mark("PRODUCTION", "coming", "2027-01-11"), mark("ESTABLISH", "coming")], first, 8, 40, 70);
    expect(a.lead).toBe(0);
    expect(apart(a.at)).toBe(true);
    expect(a.at[3]).toBeGreaterThan(8 * 40);
    // Reached without a known day: before the first week, with those before it.
    const b = placePhases([mark("IDEA", "done", first), mark("PILOT", "done"), mark("PRODUCTION", "current", "2026-12-14"), mark("ESTABLISH", "coming")], first, 8, 40, 70);
    expect(b.lead).toBe(140);
    expect(b.at.slice(0, 2)).toEqual([35, 105]);
    expect(apart(b.at)).toBe(true);
    expect(b.width).toBeGreaterThanOrEqual(b.at[3] + 35);
  });

  it("keeps news nobody has read for the next visit", () => {
    const t = (d: number) => new Date(Date.UTC(2026, 11, d));
    const back = nextVisit({ seenAt: t(1), sinceAt: null, readAt: null }, t(20));
    expect(back.sinceAt).toEqual(t(1));
    expect(unread(back)).toBe(true);
    // Only a quick look at a task that time: still the same news the day after.
    expect(nextVisit(back, t(21)).sinceAt).toEqual(t(1));
    // Seen on the timeline: next time counts from the last visit.
    const read = { ...back, readAt: t(20) };
    expect(unread(read)).toBe(false);
    expect(nextVisit(read, t(21)).sinceAt).toEqual(t(20));
  });

  it("counts a new visit first after a pause, and a reload keeps what is new", () => {
    const t = (h: number) => new Date(Date.UTC(2026, 11, 1, h));
    const v1 = nextVisit(null, t(8));
    expect(v1.sinceAt).toBeNull();
    const v2 = nextVisit(v1, t(9));
    expect(v2).toEqual({ seenAt: t(9), sinceAt: null, readAt: null });
    const v3 = nextVisit(v2, t(48));
    expect(v3).toEqual({ seenAt: t(48), sinceAt: t(9), readAt: null });
    expect(nextVisit(v3, t(49)).sinceAt).toEqual(t(9));
  });

  it("news is what has happened since, newest first, without what I did alone", () => {
    const me = { id: "me", name: "Jag", image: null };
    const ali = { id: "ali", name: "Ali", image: null };
    const events = [ev("old", "2026-12-01"), ev("mine", "2026-12-10", { who: [me] }), ev("ours", "2026-12-11", { who: [me, ali] }), ev("his", "2026-12-12", { who: [ali] }), ev("plan", "2027-01-10", { at: null })];
    expect(newsSince(events, "2026-12-05T00:00:00.000Z", "me").map((e) => e.id)).toEqual(["his", "ours"]);
    expect(newsSince(events, null, "me")).toEqual([]);
  });
});
