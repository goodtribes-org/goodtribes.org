import { daysUntil, parseDay, proposeSchedule, sortByDate } from "@/lib/decisionDates";

const today = new Date(2026, 11, 4); // 4 Dec 2026, local

describe("proposeSchedule", () => {
  it("puts decisions to take now in the coming week and later ones after, the gate last", () => {
    const plan = proposeSchedule(
      [
        { key: "poll:a", now: true },
        { key: "dec:b", now: true },
        { key: "step:interviews", now: false },
        { key: "gate:IDEA", now: false },
        { key: "step:canvas", now: false },
      ],
      {},
      today,
    );
    expect(plan).toEqual({
      "poll:a": "2026-12-07",
      "dec:b": "2026-12-09",
      "step:interviews": "2026-12-18",
      "step:canvas": "2026-12-25",
      "gate:IDEA": "2027-01-01",
    });
  });

  it("never moves a date that's already set, and skips bad or repeated keys", () => {
    const plan = proposeSchedule(
      [{ key: "poll:a", now: true }, { key: "poll:a", now: true }, { key: "nope", now: true }, { key: "dec:b", now: true }],
      { "poll:a": "2026-12-05" },
      today,
    );
    expect(plan).toEqual({ "dec:b": "2026-12-09" });
  });
});

describe("daysUntil", () => {
  it("counts whole calendar days", () => {
    expect(daysUntil("2026-12-04", today)).toBe(0);
    expect(daysUntil("2026-12-07", today)).toBe(3);
    expect(daysUntil("2026-12-01", today)).toBe(-3);
    expect(daysUntil("2027-01-04", today)).toBe(31);
  });
});

describe("sortByDate", () => {
  it("puts dated items first by date and keeps the rest in order", () => {
    const items = [{ key: "a" }, { key: "b" }, { key: "c" }, { key: "d" }];
    expect(sortByDate(items, { c: "2026-12-10", a: "2026-12-20" }).map((i) => i.key)).toEqual(["c", "a", "b", "d"]);
  });
});

describe("parseDay", () => {
  it("accepts real dates only", () => {
    expect(parseDay("2026-12-31")?.toISOString()).toBe("2026-12-31T00:00:00.000Z");
    expect(parseDay("2026-02-30")).toBeNull();
    expect(parseDay("31/12/2026")).toBeNull();
    expect(parseDay("1999-01-01")).toBeNull();
  });
});
