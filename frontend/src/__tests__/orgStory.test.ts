import { splitOrgStory } from "@/lib/orgStory";

describe("splitOrgStory", () => {
  it("handles an organisation without a description", () => {
    expect(splitOrgStory(null)).toEqual({ intro: null, story: [] });
    expect(splitOrgStory("  \n ")).toEqual({ intro: null, story: [] });
  });
  it("uses a short first paragraph as the intro without repeating it", () => {
    expect(splitOrgStory("Vi lagar datorer.\n\nDet började 2004.")).toEqual({ intro: "Vi lagar datorer.", story: ["Det började 2004."] });
  });
  it("uses the first sentence of a long paragraph and keeps the whole story", () => {
    const text = `Vi lagar datorer. ${"Sedan ger vi dem vidare till familjer. ".repeat(8).trim()}`;
    expect(splitOrgStory(text)).toEqual({ intro: "Vi lagar datorer.", story: [text] });
  });
  it("breaks up one very long block without losing any text", () => {
    const text = "Vi möts på torsdagar och lagar datorer ihop. ".repeat(20).trim();
    const { story } = splitOrgStory(text);
    expect(story.length).toBeGreaterThan(1);
    expect(story.join(" ")).toBe(text);
  });
  it("reads stored HTML as text", () => {
    expect(splitOrgStory("<p>Kort &amp; gott.</p><p>Mer.</p>")).toEqual({ intro: "Kort & gott.", story: ["Mer."] });
  });
});
