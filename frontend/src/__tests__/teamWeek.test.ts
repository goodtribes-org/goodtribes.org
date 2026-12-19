import { endOfWeek, teamWeek } from "../lib/teamWeek";

// Thursday 2027-01-14 12:00 UTC → the week ends Monday 2027-01-18 00:00 Swedish time (23:00 UTC the day before).
const now = new Date("2027-01-14T12:00:00Z");
const card = (id: string, due: string) => ({ id, title: id, dueDate: new Date(due), assigneeName: "Ali Hassan" });

describe("teamWeek", () => {
  it("ends the week on Monday, Swedish time", () => {
    expect(endOfWeek(now).toISOString()).toBe("2027-01-17T23:00:00.000Z");
    // Sunday 23:30 in Stockholm is still this week; Monday 00:30 is the next.
    expect(endOfWeek(new Date("2027-01-17T22:30:00Z")).toISOString()).toBe("2027-01-17T23:00:00.000Z");
    expect(endOfWeek(new Date("2027-01-17T23:30:00Z")).toISOString()).toBe("2027-01-24T23:00:00.000Z");
  });

  it("doesn't show the recommended card twice, but counts it", () => {
    const r = teamWeek([card("late", "2027-01-10T09:00:00Z"), card("today", "2027-01-14T08:00:00Z"), card("friday", "2027-01-15T09:00:00Z"), card("sat", "2027-01-16T09:00:00Z")], now, { exclude: "late" });
    expect(r.rows.map((c) => c.id)).toEqual(["today", "friday", "sat"]);
    expect(r.total).toBe(4);
  });
  it("keeps cards due this week and late ones, oldest first, at most three", () => {
    const r = teamWeek([card("next-week", "2027-01-19T09:00:00Z"), card("friday", "2027-01-15T09:00:00Z"), card("late", "2027-01-10T09:00:00Z"), card("sunday", "2027-01-17T20:00:00Z"), card("today", "2027-01-14T08:00:00Z")], now);
    expect(r.total).toBe(4);
    expect(r.rows.map((c) => c.id)).toEqual(["late", "today", "friday"]);
    expect(r.rows.map((c) => c.overdue)).toEqual([true, true, false]);
  });
  it("is empty without dated cards this week", () => {
    expect(teamWeek([card("next-week", "2027-01-19T09:00:00Z")], now)).toEqual({ rows: [], total: 0 });
  });
});
