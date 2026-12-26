import { whenToDate } from "@/lib/newTaskRules";

describe("whenToDate", () => {
  it("ends the week on Sunday, also on a Sunday and across a new year", () => {
    expect(whenToDate("week", "", new Date(2026, 11, 26))).toBe("2026-12-27");
    expect(whenToDate("week", "", new Date(2026, 11, 27))).toBe("2026-12-27");
    expect(whenToDate("week", "", new Date(2026, 11, 28))).toBe("2027-01-03");
  });
  it("ends the month on its last day", () => {
    expect(whenToDate("month", "", new Date(2027, 1, 3))).toBe("2027-02-28");
    expect(whenToDate("month", "", new Date(2026, 11, 31))).toBe("2026-12-31");
  });
  it("uses the picked day, and nothing when there is no hurry or no day yet", () => {
    expect(whenToDate("day", "2027-01-27", new Date())).toBe("2027-01-27");
    expect(whenToDate("day", "", new Date())).toBeUndefined();
    expect(whenToDate("any", "2027-01-27", new Date())).toBeUndefined();
  });
});
