import { asWritten, comingUp, eventInput, monthWeeks, readMonth, timeOf, type CalendarEntry } from "../lib/calendarRoomRules";

// Kalender in one place (#1073).
const e = (id: string, day: string, time: string | null = null, done = false): CalendarEntry => ({ id, kind: "event", day, time, title: id, text: null, href: null, done, removable: false });
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

test("whole weeks, Monday first, over a new year and a leap day", () => {
  const dec = monthWeeks(2026, 11);
  expect(dec[0][0]).toBe("2026-11-30");
  expect(dec.at(-1)!.at(-1)).toBe("2027-01-03");
  expect(monthWeeks(2028, 1).flat()).toContain("2028-02-29");
  expect(monthWeeks(2027, 1)).toHaveLength(4);
  for (const w of dec) expect(w).toHaveLength(7);
});

test("a month that isn't one becomes this month in Sweden", () => {
  const now = new Date("2026-12-31T23:30:00Z");
  expect(readMonth(NaN, 3, now)).toEqual({ year: 2027, month: 0 });
  expect(readMonth(2027, 12, now)).toEqual({ year: 2027, month: 0 });
  expect(readMonth(2025, 4, now)).toEqual({ year: 2025, month: 4 });
});

test("the clock is Sweden's, and midnight is no time", () => {
  expect(timeOf(new Date("2027-01-27T17:00:00Z"))).toBe("18:00");
  expect(timeOf(new Date("2027-01-26T23:00:00Z"))).toBeNull();
});

test("what comes next: from today, by time, without what is done", () => {
  expect(comingUp([e("sen", "2027-01-02", "18:00"), e("dag", "2027-01-02"), e("igår", "2026-12-31"), e("klar", "2027-01-01", null, true), e("idag", "2027-01-01")], "2027-01-01", 2).map((x) => x.id)).toEqual(["idag", "dag"]);
});

test("the form: Swedish time in, an end before the start left out, rubbish refused", () => {
  const ok = eventInput(form({ title: " Träff ", type: "meeting", startsAt: "2027-01-27T18:00", endsAt: "2027-01-27T17:00" }))!;
  expect(ok).toMatchObject({ title: "Träff", endsAt: null, day: "2027-01-27" });
  expect(ok.startsAt?.toISOString()).toBe("2027-01-27T17:00:00.000Z");
  expect(eventInput(form({ title: "M", type: "milestone", dueDate: "2027-03-01" }))).toMatchObject({ type: "milestone", day: "2027-03-01" });
  expect(eventInput(form({ title: "", type: "meeting", startsAt: "2027-01-27T18:00" }))).toBeNull();
  expect(eventInput(form({ title: "X", type: "meeting" }))).toBeNull();
  expect(eventInput(form({ title: "X", type: "something", startsAt: "2027-01-27" }))).toBeNull();
});

test("an event written before its clock was read as Swedish keeps the clock it was given", () => {
  const before = new Date("2026-12-20T10:00:00Z"), after = new Date("2027-01-02T10:00:00Z");
  expect(timeOf(asWritten(new Date("2027-01-27T18:00:00Z"), before))).toBe("18:00");
  expect(timeOf(asWritten(new Date("2027-07-01T18:00:00Z"), before))).toBe("18:00");
  expect(timeOf(asWritten(new Date("2027-01-27T17:00:00Z"), after))).toBe("18:00");
});
