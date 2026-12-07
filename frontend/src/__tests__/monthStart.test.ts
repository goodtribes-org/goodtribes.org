import { monthStart } from "@/lib/monthStart";

describe("månadens framsteg (#537)", () => {
  it("starts the month at Swedish midnight, never later", () => {
    // 1 December 00:30 in Stockholm (23:30 UTC on 30 November) is December.
    expect(monthStart(new Date("2026-11-30T23:30:00Z")).toISOString()).toBe("2026-11-30T22:00:00.000Z");
    expect(monthStart(new Date("2026-12-15T12:00:00Z")).toISOString()).toBe("2026-11-30T22:00:00.000Z");
    // Summer time: 1 July begins at 22:00 UTC on 30 June.
    expect(monthStart(new Date("2026-07-10T12:00:00Z")).getTime()).toBeLessThanOrEqual(Date.parse("2026-06-30T22:00:00Z"));
  });
});
