import { missingForPublish } from "../lib/fundingCalls/publish";
import { autoPublishCandidatesWhere } from "../lib/fundingCalls/autoPublish";

// Beslut 10 (#681): what a funding call needs before it is published, by an
// admin or automatically.
const now = new Date("2026-12-12T12:00:00Z").getTime();
const ready = { title: "Utlysning", summary: "Sök för X.", url: "https://example.org/u", deadline: new Date("2027-02-01T12:00:00Z"), rolling: false };

describe("publishing a funding call", () => {
  it("needs a summary, a link and a deadline in the future, or to be rolling", () => {
    expect(missingForPublish(ready, now)).toEqual([]);
    expect(missingForPublish({ ...ready, summary: "  " }, now)).toEqual(["sammanfattning"]);
    expect(missingForPublish({ ...ready, url: null }, now)).toEqual(["länk till finansiären"]);
    expect(missingForPublish({ ...ready, deadline: null }, now)).toEqual(["deadline"]);
    expect(missingForPublish({ ...ready, deadline: null, rolling: true }, now)).toEqual([]);
    expect(missingForPublish({ ...ready, deadline: new Date("2026-12-01T12:00:00Z") }, now)).toEqual(["deadline i framtiden"]);
  });

  it("only tries drafts that were never published or tried", () => {
    const where = autoPublishCandidatesWhere(new Date(now));
    expect(where).toMatchObject({ status: "DRAFT", publishedAt: null, aiSuggestedAt: null });
  });
});
