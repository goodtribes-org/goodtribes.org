import { checkStoryText, cleanHeading, FRESH_MS, isStoryColor, MAX_STORY_TEXT, pickStoryQuestion, STORY_COLORS, type StoryMoment } from "@/lib/storyRules";
import { pageColor, projectColor } from "@/lib/projectColor";

const now = new Date("2026-12-23T12:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
const calm: StoryMoment = { now, askAfter: ago(1), isLead: true, hasDream: true, hasWhy: true, joinedAt: null, interviewAt: null, changedWayAt: null, resultAt: null, last: {} };
const ask = (m: Partial<StoryMoment>) => pickStoryQuestion({ ...calm, ...m });

test("asks nothing when nothing has happened", () => {
  expect(ask({})).toBeNull();
  expect(ask({ askAfter: null })).toBeNull();
});

test("asks about what happened, once", () => {
  expect(ask({ interviewAt: ago(2) })).toBe("MEETING");
  expect(ask({ interviewAt: ago(2), last: { MEETING: ago(1) } })).toBeNull();
  expect(ask({ interviewAt: ago(2), last: { MEETING: ago(9) } })).toBe("MEETING");
  expect(ask({ interviewAt: new Date(now.getTime() - FRESH_MS) })).toBeNull();
  expect(ask({ changedWayAt: ago(3), interviewAt: ago(2) })).toBe("SETBACK");
  expect(ask({ resultAt: ago(3), changedWayAt: ago(2) })).toBe("RESULT");
});

test("at most once a week", () => {
  expect(ask({ interviewAt: ago(1), askAfter: new Date(now.getTime() + 1) })).toBeNull();
});

test("the dream and why come first for a lead, but never again after an answer or Inte nu", () => {
  expect(ask({ askAfter: null, hasDream: false, hasWhy: false })).toBe("DREAM");
  expect(ask({ askAfter: null, hasWhy: false })).toBe("WHY");
  expect(ask({ askAfter: null, hasDream: false, isLead: false })).toBeNull();
  expect(ask({ hasDream: false, hasWhy: false })).toBeNull();
});

test("only the newcomer is asked why they joined", () => {
  expect(ask({ joinedAt: ago(4), isLead: false })).toBe("JOINED");
  expect(ask({ joinedAt: ago(40), isLead: false })).toBeNull();
});

test("text and heading are trimmed and limited", () => {
  expect(checkStoryText("  a\r\n\r\n\r\n\r\nb ")).toEqual({ ok: true, text: "a\n\nb" });
  expect(checkStoryText("   ")).toEqual({ ok: false, error: "empty" });
  expect(checkStoryText({})).toEqual({ ok: false, error: "empty" });
  expect(checkStoryText("x".repeat(MAX_STORY_TEXT + 1))).toEqual({ ok: false, error: "tooLong" });
  expect(cleanHeading("  Det  vi såg ")).toBe("Det vi såg");
  expect(cleanHeading(" ")).toBeNull();
});

test("white text is readable on every colour, and an unknown one falls back", () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const c of Object.values(STORY_COLORS)) expect(1.05 / (lum(c) + 0.05)).toBeGreaterThanOrEqual(4.5);
  expect(isStoryColor("toString")).toBe(false);
  expect(pageColor({ storyColor: "sea", sdgGoals: [4] })).toBe(STORY_COLORS.sea);
  expect(pageColor({ storyColor: "red;}", sdgGoals: [4] })).toBe(projectColor([4]));
});
