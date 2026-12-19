import { skillName } from "@/lib/skillNames";

test("en översatt kompetens får sitt engelska namn på engelska sidor", () => {
  expect(skillName("Testare", "en")).toBe("Testers");
  expect(skillName("Översättare", "en")).toBe("Translators");
});

test("svenska sidor och kompetenser utan översättning visar det lagrade namnet", () => {
  expect(skillName("Testare", "sv")).toBe("Testare");
  expect(skillName("Snickare", "en")).toBe("Snickare");
});
