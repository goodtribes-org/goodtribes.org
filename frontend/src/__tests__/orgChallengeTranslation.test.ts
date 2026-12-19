import { resolveChallengeContent, resolveOrgContent } from "@/lib/contentTranslation";

const challenge = { title: "Vad är din dröm?", description: "<p>Svensk bakgrund</p>", supportText: null };
const en = [{ locale: "en", title: "What's your dream?", description: null, supportText: null }];

test("engelsk sida visar översatt rubrik med lang=en och faller tillbaka fält för fält", () => {
  const r = resolveChallengeContent(challenge, en, "en");
  expect(r.title).toEqual({ value: "What's your dream?", lang: "en" });
  expect(r.description).toEqual({ value: "<p>Svensk bakgrund</p>", lang: "sv" });
  expect(r.supportText).toEqual({ value: null, lang: "sv" });
});

test("svensk sida visar alltid originalet, och utan översättning visas svenskan med lang=sv", () => {
  expect(resolveChallengeContent(challenge, en, "sv").title).toEqual({ value: "Vad är din dröm?", lang: "sv" });
  expect(resolveChallengeContent(challenge, [], "en").title).toEqual({ value: "Vad är din dröm?", lang: "sv" });
});

test("organisationens berättelse på engelska, och en tom översättning räknas som saknad", () => {
  const org = { description: "Svensk berättelse" };
  expect(resolveOrgContent(org, [{ locale: "en", description: "English story" }], "en").description).toEqual({ value: "English story", lang: "en" });
  expect(resolveOrgContent(org, [{ locale: "en", description: "" }], "en").description).toEqual({ value: "Svensk berättelse", lang: "sv" });
  expect(resolveOrgContent(org, false, "en").description.lang).toBe("sv");
});
