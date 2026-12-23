import { areaKey, areaName, cleanTitle, isNewTopic, TITLE_MAX, topicLines, withTitle } from "@/lib/forumRules";

describe("the forum's rules (#970)", () => {
  test("a topic is called by its heading, an older post by its first words", () => {
    expect(topicLines({ title: "Vem kan bygga hyllor?", body: "<p>Vi har virke.</p>" })).toEqual({ heading: "Vem kan bygga hyllor?", rest: "Vi har virke." });
    expect(topicLines({ title: null, body: "<p>Hej alla</p>" })).toEqual({ heading: "Hej alla", rest: "" });
    const long = topicLines({ title: null, body: `Vi behöver hjälp på lördag. ${"Kom gärna med verktyg ".repeat(6)}` });
    expect(long.heading).toBe("Vi behöver hjälp på lördag.");
    expect(long.rest.startsWith("Kom gärna")).toBe(true);
    const unbroken = topicLines({ title: null, body: "ord ".repeat(60) });
    expect(unbroken.heading.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(unbroken.heading.endsWith("…")).toBe(true);
  });

  test("paragraphs don't run into each other", () => {
    expect(topicLines({ title: "x", body: "<p>Ett</p><p>Två</p>" }).rest).toBe("Ett Två");
  });

  test("a heading is plain text wherever it is shown", () => {
    expect(withTitle({ title: "<img onerror=x>", body: "" })).toBe("<p><strong>&lt;img onerror=x&gt;</strong></p>");
    expect(withTitle({ title: "Rubrik", body: "a < b" })).toBe("<p><strong>Rubrik</strong></p><p>a &lt; b</p>");
    expect(withTitle({ title: null, body: "som förut" })).toBe("som förut");
    expect(cleanTitle(`  två\n rader ${"x".repeat(200)}`).length).toBeLessThanOrEqual(TITLE_MAX);
  });

  test("the channels every project starts with have a label, others their own name", () => {
    expect([areaKey("allmänt"), areaKey("ideer"), areaKey("beslut"), areaKey("bygg-gruppen")]).toEqual(["general", "ideas", "decisions", null]);
    expect(areaName("bygg-gruppen")).toBe("Bygg gruppen");
  });

  test("new is what others have written since you last read and last opened it", () => {
    const topic = { lastAt: "2026-12-23T10:00:00.000Z", lastById: "anna" };
    expect(isNewTopic(topic, undefined, undefined, "jag")).toBe(true);
    expect(isNewTopic(topic, "2026-12-23T09:00:00.000Z", undefined, "jag")).toBe(true);
    expect(isNewTopic(topic, "2026-12-23T11:00:00.000Z", undefined, "jag")).toBe(false);
    expect(isNewTopic(topic, "2026-12-23T09:00:00.000Z", "2026-12-23T10:30:00.000Z", "jag")).toBe(false);
    expect(isNewTopic(topic, undefined, undefined, "anna")).toBe(false);
    expect(isNewTopic(topic, undefined, undefined, null)).toBe(false);
  });
});
