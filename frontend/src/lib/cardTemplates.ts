// Mallar för kort (#479, förslag 5): a new card can start from a template
// that fills in its title, description, category and subtasks. Plain data —
// importable from the card modal and from createCard. The texts live in
// messages (CardTemplates.<key>), so a template reads right in sv and en;
// what the person saves is ordinary card text they can change.
//
// steps: the phase steps (INITIATIVE_CHECKLIST_ITEMS keys) this kind of work
// belongs to. The card is tied to the one in the project's current phase, if
// there is one; otherwise it just gets the phase, like any new card.

import type { CardPhase } from "@/lib/phaseWork";
import { getChecklistForPhase } from "@/lib/projectPhase";

export type CardTemplate = {
  key: string;
  category: string;
  steps: Partial<Record<CardPhase, string>>;
};

export const CARD_TEMPLATES: CardTemplate[] = [
  { key: "interview", category: "strategi", steps: { IDEA: "target_audience_interviews", PILOT: "mvp_tested" } },
  { key: "grant", category: "ekonomi", steps: { ESTABLISH: "stable_operations_funding", SCALE: "expansion_capital_secured" } },
  { key: "event", category: "community", steps: { ESTABLISH: "supporter_base_built", IMPACT: "results_celebrated" } },
  { key: "recruit", category: "community", steps: { ESTABLISH: "supporter_base_built" } },
];

export function findCardTemplate(key: string | null | undefined): CardTemplate | null {
  return CARD_TEMPLATES.find((t) => t.key === key) ?? null;
}

// The step a template's card gets in a project that is in `phase`, or null
// when none of the template's steps belongs to that phase.
export function templateStepFor(template: CardTemplate, phase: CardPhase): string | null {
  const step = template.steps[phase];
  return step && getChecklistForPhase(phase).some((i) => i.key === step) ? step : null;
}
