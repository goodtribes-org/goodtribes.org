import { readFileSync } from "fs";
import { type JourneyEvent, QUESTIONS, isEventKey, journey } from "@/lib/myJourneyRules";

const at = (d: number) => new Date(2026, 10, d);
const event = (o: Partial<JourneyEvent>): JourneyEvent => ({ key: "card:1", kind: "card", title: "Laga", project: { slug: "p", title: "P" }, at: at(3), open: true, ...o });

test("two questions per value, with words in both languages", () => {
  for (const v of ["do", "live", "feel", "dream"]) expect(QUESTIONS.filter((q) => q.v === v)).toHaveLength(2);
  for (const l of ["sv", "en"]) expect(Object.keys(JSON.parse(readFileSync(`messages/${l}.json`, "utf8")).MyJourney.questions).sort()).toEqual(QUESTIONS.map((q) => q.id).sort());
});

test("nothing is shown unless the person chose it, and never from a private project", () => {
  const note = (key: string, shown: boolean, text: string | null = null) => ({ key, shown, text, createdAt: at(5) });
  const list = journey(
    [event({}), event({ key: "card:2", open: false, at: at(4) }), event({ key: "card:3", at: at(1) })],
    [note("card:2", true, "Hemligt"), note("card:3", true), note("q:arg", false, "Svinn"), note("q:borttagen", true, "x"), note("card:9", true, "finns inte")],
  );
  expect(list.map((e) => [e.key, e.shown, e.locked])).toEqual([["q:arg", false, false], ["card:2", false, true], ["card:1", false, false], ["card:3", true, false]]);
});

test("only known kinds of events", () => {
  expect(isEventKey("card:abc-1")).toBe(true);
  for (const k of ["q:arg", "user:1", "card:", "card:a b"]) expect(isEventKey(k)).toBe(false);
});
