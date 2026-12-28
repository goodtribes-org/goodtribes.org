import en from "../../messages/en.json";
import sv from "../../messages/sv.json";
import { QUESTIONS, dates, next } from "@/lib/testJourneyRules";

test("goes through every question once and then ends", () => {
  const seen = ["0_0"];
  let at = next({ task: 0, question: 0 });
  while (at) { seen.push(`${at.task}_${at.question}`); at = next(at); }
  expect(seen).toEqual(QUESTIONS.flatMap((n, t) => Array.from({ length: n }, (_, q) => `${t}_${q}`)));
  for (const m of [sv, en]) expect(Object.keys(m.TestJourney.ask).sort()).toEqual([...seen].sort());
});

test("the link lasts the whole day in Sweden and everything goes eleven days later", () => {
  const now = new Date("2026-12-28T12:00:00Z");
  const d = dates("2027-01-20", now)!;
  expect(d.openUntil.toISOString()).toBe("2027-01-20T22:59:59.000Z");
  expect(d.deleteAt.toISOString().slice(0, 10)).toBe("2027-01-31");
  for (const bad of ["2026-12-27", "2027-12-01", "", "20 januari", "2027-13-40"]) expect(dates(bad, now)).toBeNull();
});
