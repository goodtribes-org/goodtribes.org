import { GUIDE_CANVAS_FIELD, MAX_ANSWER_LENGTH, type GuideArea } from "@/lib/dreamGuide";
import { MAX_STORY_TEXT } from "@/lib/storyRules";

// The questions right after a project is made (#984): Drömguiden's own four,
// one at a time, in the order Niklas saw them. Pure rules: what is open, what
// has a draft to look at first, what a person already said.

export const START_AREAS = ["people", "problem", "idea", "why_you"] as const satisfies readonly GuideArea[];
export type StartArea = (typeof START_AREAS)[number];
export const isStartArea = (v: unknown): v is StartArea => typeof v === "string" && (START_AREAS as readonly string[]).includes(v);

/** Where an answer is kept: the guide's own canvas box. "Varför du" has none: it's a part of the project's story. */
export const startField = (area: Exclude<StartArea, "why_you">) => GUIDE_CANVAS_FIELD[area];
export const maxStartAnswer = (area: StartArea) => (area === "why_you" ? MAX_STORY_TEXT : MAX_ANSWER_LENGTH);

export type StartQuestion =
  | { area: StartArea; state: "answered"; text: string }
  | { area: StartArea; state: "draft"; text: string }
  | { area: StartArea; state: "open" };

/**
 * `told`: the person's answer in Drömguiden. `text`/`provenance`: the canvas
 * box now. Text without provenance was written by a person (the same rule as
 * canAiWrite), so only an unconfirmed draft is ever offered for replacement.
 */
export function startQuestion(
  area: StartArea,
  told: string | null | undefined,
  text: string | null | undefined,
  provenance?: { author: string; status: string; confirmedByFounder?: boolean } | null,
): StartQuestion {
  const said = told?.trim();
  if (said) return { area, state: "answered", text: said };
  const now = text?.trim();
  if (!now) return { area, state: "open" };
  const draft = provenance?.author === "AI" && provenance.status !== "VET" && !provenance.confirmedByFounder;
  return { area, state: draft ? "draft" : "answered", text: now };
}
