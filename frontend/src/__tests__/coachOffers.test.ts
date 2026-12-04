import { documentHtml, offerId, parseSections, pickOffers, type OfferInput } from "@/lib/coachOffers";

const base: OfferInput = {
  level: "PUSHY",
  canWrite: true,
  solo: false,
  currentStep: { key: "target_audience_interviews", label: "Målgruppsintervjuer" },
  nextDecision: "Vidare till Uppstart?",
  undatedDecisions: 2,
  hasDates: false,
  skip: new Set(),
};

describe("pickOffers", () => {
  it("shows every offer when pushy, in a fixed order", () => {
    expect(pickOffers(base).map((o) => o.kind)).toEqual(["STEP_DRAFT", "EMAIL", "SCHEDULE", "DECISION_BRIEF"]);
  });

  it("shows two when direct and none when calm or off", () => {
    expect(pickOffers({ ...base, level: "DIRECT" })).toHaveLength(2);
    expect(pickOffers({ ...base, level: "CALM" })).toEqual([]);
    expect(pickOffers({ ...base, level: "OFF" })).toEqual([]);
  });

  it("offers a call for help only to someone alone in the project", () => {
    expect(pickOffers(base).some((o) => o.kind === "CALL_FOR_HELP")).toBe(false);
    expect(pickOffers({ ...base, solo: true }).some((o) => o.kind === "CALL_FOR_HELP")).toBe(true);
  });

  it("offers only the schedule, which needs no model, when writing isn't allowed", () => {
    expect(pickOffers({ ...base, canWrite: false }).map((o) => o.kind)).toEqual(["SCHEDULE"]);
    expect(pickOffers({ ...base, canWrite: false, hasDates: true })).toEqual([]);
  });

  it("leaves out offers already done or put aside", () => {
    const skip = new Set([offerId({ kind: "STEP_DRAFT", subject: "Målgruppsintervjuer" }), offerId({ kind: "SCHEDULE", subject: "" })]);
    expect(pickOffers({ ...base, skip }).map((o) => o.kind)).toEqual(["EMAIL", "DECISION_BRIEF"]);
  });
});

describe("documentHtml", () => {
  it("escapes everything and marks assumptions", () => {
    const html = documentHtml(
      [
        { heading: "Mål <b>", paragraphs: ["Rad 1\nrad 2", " "], assumption: false },
        { heading: "Målgrupp", paragraphs: ["<script>x</script>"], assumption: true },
        { heading: " ", paragraphs: [], assumption: false },
      ],
      { assumption: "Antagande", footer: "Av coachen" },
    );
    expect(html).toContain("<h2>Mål &lt;b&gt;</h2><p>Rad 1<br>rad 2</p>");
    expect(html).toContain("<h2>Målgrupp <em>(Antagande)</em></h2><p>&lt;script&gt;x&lt;/script&gt;</p>");
    expect(html).not.toContain("<script>");
    expect(html.endsWith("<p><em>Av coachen</em></p>")).toBe(true);
  });
});

describe("parseSections", () => {
  it("keeps only well-formed sections", () => {
    expect(parseSections({ sections: [{ heading: "A", paragraphs: ["x", 3], assumption: true }, { heading: 4 }, "nope"] })).toEqual([
      { heading: "A", paragraphs: ["x"], assumption: true },
    ]);
    expect(parseSections(null)).toEqual([]);
  });
});
