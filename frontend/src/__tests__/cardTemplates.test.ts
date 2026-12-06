import sv from "../../messages/sv.json";
import en from "../../messages/en.json";
import { CARD_TEMPLATES, findCardTemplate, templateStepFor } from "../lib/cardTemplates";
import { getChecklistForPhase } from "../lib/projectPhase";
import { isValidCategory } from "../lib/kanbanCategories";
import type { CardPhase } from "../lib/phaseWork";

describe("card templates (#479)", () => {
  it("only names real categories and steps of the phase they're listed under", () => {
    for (const tpl of CARD_TEMPLATES) {
      expect(isValidCategory(tpl.category)).toBe(true);
      for (const [phase, step] of Object.entries(tpl.steps)) {
        expect(getChecklistForPhase(phase as CardPhase).map((i) => i.key)).toContain(step);
      }
    }
  });

  it("ties a card to the template's step in the current phase, and to none otherwise", () => {
    const interview = findCardTemplate("interview")!;
    expect(templateStepFor(interview, "IDEA")).toBe("target_audience_interviews");
    expect(templateStepFor(interview, "SCALE")).toBeNull();
    expect(findCardTemplate("nope")).toBeNull();
    expect(findCardTemplate(undefined)).toBeNull();
  });

  it("has a name, title, description and subtasks in both languages", () => {
    for (const messages of [sv, en] as Record<string, Record<string, unknown>>[]) {
      const ns = messages.CardTemplates as Record<string, { name: string; title: string; description: string; subtasks: string[] }>;
      for (const tpl of CARD_TEMPLATES) {
        const m = ns[tpl.key];
        expect(m.name && m.title && m.description).toBeTruthy();
        expect(Array.isArray(m.subtasks) && m.subtasks.length).toBeGreaterThan(2);
      }
      expect(ns.heading).toBeTruthy();
    }
    expect(sv.CardTemplates.grant.subtasks.length).toBe(en.CardTemplates.grant.subtasks.length);
  });
});
