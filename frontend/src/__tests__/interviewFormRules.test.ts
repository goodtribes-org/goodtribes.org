import {
  parseGuideQuestions,
  checkDirect,
  parseInviteEmails,
  invitesAllowed,
  sourceFromVia,
  readVerdicts,
  groupByQuestion,
  INVITES_PER_DAY,
  INVITES_PER_SEND,
} from "@/lib/interviewFormRules";
import { parseQuestions, publicQuestions } from "@/lib/projectFormRules";

const GUIDE =
  "<p><em>Utkast</em></p><h2>Syfte</h2><p>Förstå</p><h2>Frågor</h2><ol>" +
  "<li>Hur ofta går du ut?<br><em>Prövar: Kundsegment &amp; äldre</em></li>" +
  "<li>Vad har du <strong>provat</strong>?</li></ol><h2>Tips</h2><ul><li>Lyssna</li></ul>";

describe("parseGuideQuestions", () => {
  it("reads numbered items and what each tests, skipping tips", () => {
    expect(parseGuideQuestions(GUIDE)).toEqual([
      { id: "q1", label: "Hur ofta går du ut?", type: "longtext", required: false, tests: "Kundsegment & äldre" },
      { id: "q2", label: "Vad har du provat?", type: "longtext", required: false },
    ]);
  });
  it("is empty without a guide", () => {
    expect(parseGuideQuestions(null)).toEqual([]);
    expect(parseGuideQuestions("<p>inget</p>")).toEqual([]);
  });
});

describe("tests on form questions", () => {
  it("survives parseQuestions and never reaches the public form", () => {
    const qs = parseQuestions([{ id: "a", label: "Fråga", type: "longtext", tests: " Antagande " }]);
    expect(qs[0].tests).toBe("Antagande");
    expect(publicQuestions(qs)[0]).not.toHaveProperty("tests");
  });
});

const QS = parseQuestions([
  { id: "q1", label: "Hur ofta?", type: "longtext", tests: "Segment" },
  { id: "q2", label: "Mer?", type: "longtext" },
]);

describe("checkDirect", () => {
  it("needs who was interviewed", () => {
    expect(checkDirect(QS, { label: " ", mode: "PHONE", answers: { q1: "x" } })).toEqual({ ok: false, error: "label" });
  });
  it("needs something said or judged", () => {
    expect(checkDirect(QS, { label: "B", mode: "PHONE", answers: { q1: " " } })).toEqual({ ok: false, error: "empty" });
  });
  it("keeps verdicts only on questions that test something, and known modes", () => {
    expect(checkDirect(QS, { label: "Birgitta, 81", mode: "nope", answers: { q2: " ja ", q9: "x" }, verdicts: { q1: "REFUTED", q2: "CONFIRMED" } })).toEqual({
      ok: true,
      label: "Birgitta, 81",
      mode: "ON_SITE",
      answers: { q2: "ja" },
      verdicts: { q1: "REFUTED" },
    });
  });
});

describe("sources and verdicts", () => {
  it("reads the invitation marker", () => {
    expect(sourceFromVia("mejl")).toBe("EMAIL");
    expect(sourceFromVia(undefined)).toBe("LINK");
  });
  it("drops unknown verdicts", () => {
    expect(readVerdicts({ a: "CONFIRMED", b: "X" })).toEqual({ a: "CONFIRMED" });
    expect(readVerdicts(null)).toEqual({});
  });
});

describe("groupByQuestion", () => {
  it("puts tested questions first and lists answers and verdicts", () => {
    const d = new Date(0);
    const g = groupByQuestion(QS, [
      { id: "r1", source: "LINK", label: null, createdAt: d, answers: { q2: "hej" }, verdicts: {} },
      { id: "r2", source: "DIRECT", label: "B", createdAt: d, answers: { q1: "sällan" }, verdicts: { q1: "CONFIRMED" } },
    ]);
    expect(g.map((x) => x.question.id)).toEqual(["q1", "q2"]);
    expect(g[0].answers).toEqual([{ rowId: "r2", source: "DIRECT", label: "B", createdAt: d, text: "sällan", verdict: "CONFIRMED" }]);
    expect(g[0].verdictCounts).toEqual([{ verdict: "CONFIRMED", count: 1 }]);
    expect(g[1].answers.map((a) => a.rowId)).toEqual(["r1"]);
  });
});

describe("invites", () => {
  it("parses, dedupes and lists invalid", () => {
    expect(parseInviteEmails("A@x.se\na@x.se, nej; b@y.org")).toEqual({ valid: ["a@x.se", "b@y.org"], invalid: ["nej"] });
  });
  it("caps per send and per day", () => {
    expect(invitesAllowed(100, 0)).toBe(INVITES_PER_SEND);
    expect(invitesAllowed(5, INVITES_PER_DAY - 2)).toBe(2);
    expect(invitesAllowed(5, INVITES_PER_DAY + 3)).toBe(0);
  });
});
