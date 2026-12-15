import { addMonthsUtc, currentSitePeriod, parseSitePeriodAnchor, sitePeriod } from "../lib/aiSitePeriod";

// The site cap's period (#738): the credit's period, or the calendar month.

const iso = (d: Date) => d.toISOString();
const anchor = new Date("2026-12-14T20:04:00Z");

describe("sitePeriod", () => {
  it("is the calendar month without an anchor, as before", () => {
    const p = sitePeriod(new Date("2026-12-15T10:00:00Z"), null);
    expect(p).toEqual({ start: new Date("2026-12-01T00:00:00Z"), end: new Date("2027-01-01T00:00:00Z"), key: "2026-12", kind: "calendar" });
  });

  it("runs from the credit to the next one", () => {
    const p = sitePeriod(new Date("2026-12-15T10:00:00Z"), anchor);
    expect([iso(p.start), iso(p.end), p.key, p.kind]).toEqual(["2026-12-14T20:04:00.000Z", "2027-01-14T20:04:00.000Z", "2026-12-14", "credit"]);
  });

  it("is the previous period just before the anchor's time and the new one exactly at it", () => {
    expect(iso(sitePeriod(new Date("2027-01-14T20:03:59Z"), anchor).start)).toBe("2026-12-14T20:04:00.000Z");
    expect(iso(sitePeriod(new Date("2027-01-14T20:04:00Z"), anchor).start)).toBe("2027-01-14T20:04:00.000Z");
  });

  it("works for times before the anchor too", () => {
    const p = sitePeriod(new Date("2026-12-01T00:00:00Z"), anchor);
    expect([iso(p.start), iso(p.end)]).toEqual(["2026-11-14T20:04:00.000Z", "2026-12-14T20:04:00.000Z"]);
    expect(iso(sitePeriod(new Date("2025-03-20T00:00:00Z"), anchor).start)).toBe("2025-03-14T20:04:00.000Z");
  });

  it("moves a day the month lacks to its last day, and comes back after", () => {
    const end = new Date("2027-01-31T12:00:00Z");
    expect(iso(addMonthsUtc(end, 1))).toBe("2027-02-28T12:00:00.000Z");
    expect(iso(addMonthsUtc(end, 2))).toBe("2027-03-31T12:00:00.000Z");
    expect(iso(addMonthsUtc(end, 13))).toBe("2028-02-29T12:00:00.000Z");
    expect(iso(addMonthsUtc(end, -2))).toBe("2026-11-30T12:00:00.000Z");
    const p = sitePeriod(new Date("2027-03-01T00:00:00Z"), end);
    expect([iso(p.start), iso(p.end)]).toEqual(["2027-02-28T12:00:00.000Z", "2027-03-31T12:00:00.000Z"]);
  });

  it("always holds now, across many months", () => {
    for (let h = 0; h < 24 * 800; h += 7) {
      const now = new Date(anchor.getTime() - 400 * 86_400_000 + h * 3_600_000);
      const p = sitePeriod(now, anchor);
      expect(p.start.getTime()).toBeLessThanOrEqual(now.getTime());
      expect(p.end.getTime()).toBeGreaterThan(now.getTime());
    }
  });
});

describe("the anchor setting", () => {
  it("reads a full date and time only", () => {
    expect(iso(parseSitePeriodAnchor("2026-12-14T20:04:00Z")!)).toBe("2026-12-14T20:04:00.000Z");
    expect(iso(parseSitePeriodAnchor(" 2026-12-14T21:04:00+01:00 ")!)).toBe("2026-12-14T20:04:00.000Z");
    for (const bad of [undefined, "", "2026-12", "14", "2026-12-14", "inte ett datum", "2026-13-45T99:00"]) {
      expect(parseSitePeriodAnchor(bad)).toBeNull();
    }
  });

  it("falls back to the calendar month on a bad anchor", () => {
    expect(currentSitePeriod(new Date("2026-12-15T10:00:00Z"), { ANTHROPIC_CREDIT_PERIOD_ANCHOR: "fel" }).kind).toBe("calendar");
    expect(currentSitePeriod(new Date("2026-12-15T10:00:00Z"), { ANTHROPIC_CREDIT_PERIOD_ANCHOR: "2026-12-14T20:04:00Z" }).key).toBe("2026-12-14");
  });
});
