import { buildDay, dayKey, daysLeft, withFirst, type DayItem } from "@/lib/myDayRules";

const now = new Date("2026-12-26T12:00:00Z");
const d = (s: string) => new Date(`${s}T00:00:00Z`);
const card = (id: string, over: Partial<DayItem> = {}): DayItem => ({ kind: "task", id, title: id, due: null, column: "TODO", priority: "normal", needsHelp: false, awaiting: false, phaseNow: false, ...over });
const boxOf = (x: DayItem, put = new Map<string, Date>()) => {
  const day = buildDay([x], put, now);
  return (Object.keys(day) as (keyof typeof day)[]).filter((k) => day[k].length).map((k) => `${k}:${day[k][0].reason}`).join();
};

describe("Min dag", () => {
  it("counts days by the Swedish calendar, so due today isn't late", () => {
    expect(daysLeft(d("2026-12-26"), now)).toBe(0);
    expect(daysLeft(new Date("2026-12-26T23:30:00Z"), now)).toBe(1);
  });
  it("places a card by what is already known about it", () => {
    expect(boxOf(card("a", { due: d("2026-12-24") }))).toBe("now:overdue");
    expect(boxOf(card("a", { due: d("2026-12-26") }))).toBe("now:dueToday");
    expect(boxOf(card("a", { due: d("2026-12-29") }))).toBe("now:dueSoon");
    expect(boxOf(card("a", { due: d("2026-12-30") }))).toBe("plan:due");
    expect(boxOf(card("a", { column: "DOING" }))).toBe("now:doing");
    expect(boxOf(card("a", { phaseNow: true }))).toBe("plan:phaseNow");
    expect(boxOf(card("a", { priority: "urgent" }))).toBe("plan:priority");
    expect(boxOf(card("a"))).toBe("later:noDate");
    expect(boxOf(card("a", { kind: "own", column: null }))).toBe("plan:own");
    expect(boxOf(card("a", { needsHelp: true, due: d("2026-12-24") }))).toBe("help:helpAsked");
  });
  it("keeps what others hold apart, and lets my own choice go first", () => {
    expect(boxOf(card("a", { column: "REVIEW", due: d("2026-12-24") }))).toBe("waiting:review");
    expect(boxOf(card("a", { awaiting: true }))).toBe("waiting:decision");
    const put = new Map([["task:a", new Date("2026-12-27T06:00:00Z")]]);
    expect(boxOf(card("a", { due: d("2026-12-24") }), put)).toBe("later:putOff");
    expect(boxOf(card("a", { due: d("2026-12-24") }), new Map([["task:a", d("2026-12-20")]]))).toBe("now:overdue");
  });
  it("shows every item once, soonest first", () => {
    const many = [card("late", { due: d("2027-01-20") }), card("x"), card("early", { due: d("2027-01-02") }), card("big", { priority: "high" })];
    const day = withFirst(buildDay(many, new Map(), now));
    const all = Object.values(day).flat().map(dayKey);
    expect(new Set(all).size).toBe(4);
    expect(all).toHaveLength(4);
    expect(day.now[0]).toMatchObject({ id: "early", reason: "first" });
    expect(day.plan.map((x) => x.id)).toEqual(["late", "big"]);
  });
  it("never brings back something I put off as the first thing", () => {
    const day = withFirst(buildDay([card("a")], new Map([["task:a", d("2027-01-02")]]), now));
    expect(day.now).toEqual([]);
  });
});
