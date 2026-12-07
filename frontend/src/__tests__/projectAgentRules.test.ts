import {
  coerceNextCards,
  coerceSummary,
  isProjectStill,
  nextCardsDue,
  stuckCards,
  summaryDue,
  MAX_STUCK_CARD_SUGGESTIONS,
} from "../lib/projectAgentRules";

// Bakgrundsagenterna (steg 14b, #526): when the agents speak up.

const now = new Date("2026-12-07T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000);

describe("background agents' rules", () => {
  it("a project is still after two weeks without activity", () => {
    expect(isProjectStill(daysAgo(15), daysAgo(100), now)).toBe(true);
    expect(isProjectStill(daysAgo(3), daysAgo(100), now)).toBe(false);
    // Never any activity: counted from when it was created.
    expect(isProjectStill(null, daysAgo(2), now)).toBe(false);
    expect(isProjectStill(null, daysAgo(20), now)).toBe(true);
  });

  it("stuck cards: in progress, untouched two weeks, not marked, not suggested since they last changed", () => {
    const cards = [
      { id: "old", column: "DOING", updatedAt: daysAgo(30), needsHelpAt: null },
      { id: "fresh", column: "DOING", updatedAt: daysAgo(2), needsHelpAt: null },
      { id: "todo", column: "TODO", updatedAt: daysAgo(30), needsHelpAt: null },
      { id: "marked", column: "DOING", updatedAt: daysAgo(30), needsHelpAt: daysAgo(1) },
      { id: "removed", column: "DOING", updatedAt: daysAgo(20), needsHelpAt: null },
      { id: "changed", column: "DOING", updatedAt: daysAgo(15), needsHelpAt: null },
    ];
    const suggested = new Map([["removed", daysAgo(10)], ["changed", daysAgo(25)]]);
    expect(stuckCards(cards, suggested, 0, now)).toEqual(["old", "changed"]);
  });

  it("never more than three open stuck-card suggestions", () => {
    const cards = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, column: "DOING", updatedAt: daysAgo(20 + i), needsHelpAt: null }));
    expect(stuckCards(cards, new Map(), 0, now)).toHaveLength(MAX_STUCK_CARD_SUGGESTIONS);
    expect(stuckCards(cards, new Map(), 2, now)).toHaveLength(1);
    expect(stuckCards(cards, new Map(), 3, now)).toEqual([]);
  });

  it("a summary needs enough new posts and some days since the last", () => {
    expect(summaryDue(14, null, now)).toBe(false);
    expect(summaryDue(15, null, now)).toBe(true);
    expect(summaryDue(40, daysAgo(1), now)).toBe(false);
    expect(summaryDue(40, daysAgo(4), now)).toBe(true);
  });

  it("card suggestions only when the phase has no open work and steps are left", () => {
    expect(nextCardsDue(0, 2, null, now)).toBe(true);
    expect(nextCardsDue(1, 2, null, now)).toBe(false);
    expect(nextCardsDue(0, 0, null, now)).toBe(false);
    expect(nextCardsDue(0, 2, daysAgo(3), now)).toBe(false);
    expect(nextCardsDue(0, 2, daysAgo(8), now)).toBe(true);
  });

  it("a summary keeps only points that quote the posts word for word", () => {
    const posts = "#allmänt Anna: Vi borde testa piloten i Malmö först\n#allmänt Ola: Jag kan ringa skolan på måndag";
    const points = coerceSummary(
      {
        points: [
          { text: "Anna föreslår Malmö för piloten.", quote: "testa piloten i Malmö först" },
          { text: "Teamet har beslutat om budget.", quote: "budgeten är beslutad" },
          { text: "Utan citat", quote: "" },
        ],
      },
      posts,
    );
    expect(points.map((p) => p.text)).toEqual(["Anna föreslår Malmö för piloten."]);
    expect(coerceSummary(null, posts)).toEqual([]);
  });

  it("card suggestions keep only open steps, nothing already on the board, at most three", () => {
    const cards = coerceNextCards(
      {
        cards: [
          { title: "Boka tre intervjuer", stepKey: "target_audience_interviews", detail: "Med lärare.", category: "community" },
          { title: "Skriv om projektet", stepKey: "dream_defined" },
          { title: "Gör en omvärldsbevakning", stepKey: "market_scan_partners" },
          { title: "boka tre intervjuer", stepKey: "target_audience_interviews" },
          { title: "Kontakta partner", stepKey: "market_scan_partners", category: "påhittad" },
          { title: "Ännu en", stepKey: "market_scan_partners" },
        ],
      },
      ["target_audience_interviews", "market_scan_partners"],
      ["Gör en omvärldsbevakning"],
    );
    expect(cards).toEqual([
      // The agent's category is kept; an unknown or missing one becomes "strategi" (#533).
      { title: "Boka tre intervjuer", stepKey: "target_audience_interviews", detail: "Med lärare.", category: "community" },
      { title: "Kontakta partner", stepKey: "market_scan_partners", detail: null, category: "strategi" },
      { title: "Ännu en", stepKey: "market_scan_partners", detail: null, category: "strategi" },
    ]);
  });
});
