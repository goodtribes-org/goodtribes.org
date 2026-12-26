import { startLaterKey, startNow } from "@/lib/startNowRules";
import { isTodoKey } from "@/lib/remindLaterRules";
import type { StartQuestion } from "@/lib/startQuestionRules";

const answered = (area: StartQuestion["area"]): StartQuestion => ({ area, state: "answered", text: "x" });
const base = { projectId: "p1", later: new Set<string>(), alone: true };

describe("startNow (#1000)", () => {
  it("asks the first question that is still open", () => {
    const questions: StartQuestion[] = [answered("people"), { area: "problem", state: "draft", text: "y" }, { area: "idea", state: "open" }];
    expect(startNow({ ...base, questions })).toEqual({ kind: "question", question: questions[1] });
  });
  it("leaves out the one put off, only for this project", () => {
    const questions: StartQuestion[] = [{ area: "problem", state: "open" }, { area: "idea", state: "open" }];
    expect(startNow({ ...base, questions, later: new Set([startLaterKey("p1", "problem")]) })).toMatchObject({ question: { area: "idea" } });
    expect(startNow({ ...base, questions, later: new Set([startLaterKey("p2", "problem")]) })).toMatchObject({ question: { area: "problem" } });
  });
  it("then suggests inviting someone, while alone and until put off", () => {
    const questions = [answered("people")];
    expect(startNow({ ...base, questions })).toEqual({ kind: "invite" });
    expect(startNow({ ...base, questions, alone: false })).toBeNull();
    expect(startNow({ ...base, questions, later: new Set([startLaterKey("p1", "invite")]) })).toBeNull();
  });
  it("uses keys Påminn senare accepts", () => {
    for (const what of ["people", "why_you", "invite"] as const) expect(isTodoKey(startLaterKey("cmy4i88e900134wrie62onzxx", what))).toBe(true);
  });
});
