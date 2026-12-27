import { SPARE, apart, dayColors } from "@/lib/dayColors";
import { buildDay, dayKey, daysLeft, withFirst, type DayBox, type DayItem } from "@/lib/myDayRules";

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
  it("keeps something where I put it, and still says why it was urgent", () => {
    const mine = new Map<string, DayBox>([["task:a", "help"], ["review:b", "plan"]]);
    const day = buildDay([card("a", { due: d("2026-12-24") }), card("review:b", { kind: "answer", column: null }), card("c", { column: "REVIEW" })], new Map(), now, new Map([...mine, ["task:c", "now" as const]]));
    expect(day.help[0]).toMatchObject({ id: "a", reason: "overdue", chosen: true });
    expect(day.plan[0]).toMatchObject({ reason: "answer", chosen: true });
    // What others hold is never mine to do, wherever I had it.
    expect(day.waiting.map((x) => x.id)).toEqual(["c"]);
    expect(day.now).toEqual([]);
  });
  it("adds nothing to Gör nu once I have moved things myself", () => {
    const items = [card("a"), card("b")];
    expect(withFirst(buildDay(items, new Map(), now)).now).toHaveLength(1);
    expect(withFirst(buildDay(items, new Map(), now, new Map([["task:a", "later"]]))).now).toEqual([]);
  });
  it("puts what waits for my answer in Gör nu, under its own key", () => {
    const x = card("poll:p", { kind: "answer", column: null });
    expect(boxOf(x)).toBe("now:answer");
    expect(dayKey(x)).toBe("poll:p");
  });
});

describe("the projects' colours on Min dag", () => {
  it("tells two red projects apart, and leaves the first as it is", () => {
    const c = dayColors([{ slug: "a", color: "#C5192D" }, { slug: "b", color: "#C92A14" }, { slug: "c", color: "#C41B30" }]);
    expect(c.get("a")).toBe("#C5192D");
    const all = [...c.values()];
    for (const [i, x] of all.entries()) for (const y of all.slice(i + 1)) expect(apart(x, y)).toBeGreaterThan(0.12);
  });
  it("carries white text", () => {
    const lum = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
    for (const c of SPARE) expect(1.05 / (lum(c) + 0.05)).toBeGreaterThan(4.5);
  });
});
