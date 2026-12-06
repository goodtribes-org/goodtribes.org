import { isRemindChoice, isTodoKey, remindAt, todoKey } from "../lib/remindLaterRules";

describe("remindAt", () => {
  it("is 07:00 Swedish time tomorrow, also late in the evening", () => {
    // 23:40 in Stockholm on 6 December (winter, UTC+1).
    expect(remindAt("tomorrow", new Date("2026-12-06T22:40:00Z")).toISOString()).toBe("2026-12-07T06:00:00.000Z");
  });
  it("is a week ahead, across the change to summer time", () => {
    expect(remindAt("week", new Date("2026-03-25T10:00:00Z")).toISOString()).toBe("2026-04-01T05:00:00.000Z");
  });
});

describe("keys and choices", () => {
  it("builds and checks todo keys", () => {
    expect(todoKey({ kind: "task", id: "cm123" })).toBe("task:cm123");
    expect(isTodoKey("update:update-cm1")).toBe(true);
    expect(isTodoKey("task:")).toBe(false);
    expect(isTodoKey("task:a b")).toBe(false);
    expect(isTodoKey(42)).toBe(false);
  });
  it("knows the two choices", () => {
    expect(isRemindChoice("week")).toBe(true);
    expect(isRemindChoice("month")).toBe(false);
  });
});
