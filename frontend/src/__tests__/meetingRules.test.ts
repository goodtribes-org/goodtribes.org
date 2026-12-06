import { coerceMeetingSuggestions, normalizeText, parseMeetingDate, quoteIsInNotes, validCardCategory } from "../lib/meetingRules";

const notes = `Möte om piloten 6/12.
Vi bestämde att piloten startar i Malmö i mars.
Anna bokar lokal till första träffen.
Kanske en hemsida? Ingen bestämde något.`;

describe("quoteIsInNotes", () => {
  it("finds a quote regardless of case, spacing and quote marks", () => {
    expect(quoteIsInNotes("vi bestämde att piloten  startar i Malmö", notes)).toBe(true);
    expect(quoteIsInNotes("…Anna bokar lokal…", notes)).toBe(true);
  });
  it("rejects invented or too short quotes", () => {
    expect(quoteIsInNotes("Vi bestämde att piloten startar i Göteborg", notes)).toBe(false);
    expect(quoteIsInNotes("Vi", notes)).toBe(false);
    expect(quoteIsInNotes("", notes)).toBe(false);
  });
  it("normalizes typographic quotes and dashes", () => {
    expect(normalizeText("“Hej” – ‘du’")).toBe('"hej" - \'du\'');
  });
});

describe("coerceMeetingSuggestions", () => {
  const raw = {
    decisions: [
      { title: "Piloten startar i Malmö i mars", detail: "", quote: "piloten startar i Malmö i mars" },
      { title: "Vi gör en hemsida", quote: "Vi bestämde att vi gör en hemsida" },
      { title: "piloten startar i malmö i mars", quote: "piloten startar i Malmö i mars" },
    ],
    cards: [
      { title: "Boka lokal", category: "administration", detail: "Anna", quote: "Anna bokar lokal" },
      { title: "Skriv protokoll", category: "nonsense", quote: "Möte om piloten" },
      { title: "Redan finns", category: "design", quote: "Möte om piloten" },
      { title: "", category: "design", quote: "Möte om piloten" },
    ],
  };
  const out = coerceMeetingSuggestions(raw, notes, { decisions: [], cards: ["redan  finns"] });

  it("keeps grounded suggestions only, once each", () => {
    expect(out.map((s) => `${s.kind}:${s.title}`)).toEqual(["DECISION:Piloten startar i Malmö i mars", "CARD:Boka lokal", "CARD:Skriv protokoll"]);
  });
  it("defaults unknown card categories and keeps decisions without one", () => {
    expect(out[0].category).toBeNull();
    expect(out[0].detail).toBeNull();
    expect(out[1].category).toBe("administration");
    expect(out[2].category).toBe("strategi");
  });
  it("skips what the project already decided", () => {
    const again = coerceMeetingSuggestions(raw, notes, { decisions: ["Piloten startar i Malmö i mars"], cards: [] });
    expect(again.some((s) => s.kind === "DECISION")).toBe(false);
  });
  it("survives garbage", () => {
    expect(coerceMeetingSuggestions(null, notes, { decisions: [], cards: [] })).toEqual([]);
    expect(coerceMeetingSuggestions({ decisions: "x", cards: [null, 3] }, notes, { decisions: [], cards: [] })).toEqual([]);
  });
});

describe("small helpers", () => {
  it("parses plain dates only", () => {
    expect(parseMeetingDate("2026-12-06")?.toISOString()).toBe("2026-12-06T00:00:00.000Z");
    expect(parseMeetingDate("6 dec")).toBeNull();
    expect(parseMeetingDate(20261206)).toBeNull();
  });
  it("knows the board's categories", () => {
    expect(validCardCategory("teknik")).toBe("teknik");
    expect(validCardCategory("Teknik")).toBeNull();
  });
});
