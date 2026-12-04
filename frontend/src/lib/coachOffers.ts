import type { CoachDeedKind, CoachLevel } from "@prisma/client";

// Coachens erbjudanden på Arbetsytan (#435 del 3). Which offers the coach box
// shows is decided by rules over the project's own data, with no model call:
// the model is only asked when someone presses an offer
// (lib/coachOfferRun.ts). How many it shows follows the person's coach level,
// like everything else the coach brings up on its own: Lugn and Av show none,
// Direkt the first two, Påstridig all of them.

export type OfferKind = CoachDeedKind;

export type Offer = {
  kind: OfferKind;
  /** What the offer is about: a step's or a decision's name. */
  subject: string;
  /** The step it belongs to, if any (for the AI mode check and the document's title). */
  stepKey?: string;
  /** The person writes who and what first (an email). */
  needsInput?: boolean;
  /** Something only a person can do; the coach only prepares it. */
  human?: boolean;
  /** For the schedule: how many decisions would get a date. */
  count?: number;
};

export type OfferInput = {
  level: CoachLevel;
  /** Writing offers need AI available for this project and its step. */
  canWrite: boolean;
  solo: boolean;
  currentStep: { key: string; label: string } | null;
  /** The next decision ahead (not one to take now). */
  nextDecision: string | null;
  /** Decisions still to take that have no date, and whether any date exists. */
  undatedDecisions: number;
  hasDates: boolean;
  /** Offers already done (and not undone) or put aside, by kind:subject. */
  skip: Set<string>;
};

export const offerId = (o: Pick<Offer, "kind" | "subject">) => `${o.kind}:${o.subject}`;

export function shownOfferCount(level: CoachLevel): number {
  return level === "PUSHY" ? Infinity : level === "DIRECT" ? 2 : 0;
}

export function pickOffers(input: OfferInput): Offer[] {
  const all: Offer[] = [];
  const step = input.currentStep;
  if (input.canWrite && step) all.push({ kind: "STEP_DRAFT", subject: step.label, stepKey: step.key });
  if (input.canWrite && step) all.push({ kind: "EMAIL", subject: step.label, stepKey: step.key, needsInput: true, human: true });
  if (input.canWrite && input.solo) all.push({ kind: "CALL_FOR_HELP", subject: step?.label ?? "", stepKey: step?.key });
  // The schedule is proposed by rules (lib/decisionDates.ts): no model call, so it doesn't need AI.
  if (input.undatedDecisions > 0 && !input.hasDates) all.push({ kind: "SCHEDULE", subject: "", count: input.undatedDecisions });
  if (input.canWrite && input.nextDecision) all.push({ kind: "DECISION_BRIEF", subject: input.nextDecision });
  return all.filter((o) => !input.skip.has(offerId(o))).slice(0, shownOfferCount(input.level));
}

/** Plain text for a document, safe to put in a wiki page. */
export function escapeText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export type DocSection = { heading: string; paragraphs: string[]; assumption: boolean };

/**
 * The coach's document as HTML: every value escaped, guessed sections
 * marked "Antagande" (the same honesty as Du sa / Antagande elsewhere), and
 * a closing line saying who asked for it and that nothing has been sent.
 */
export function documentHtml(sections: DocSection[], labels: { assumption: string; footer: string }): string {
  const body = sections
    .filter((s) => s.heading.trim() || s.paragraphs.some((p) => p.trim()))
    .map((s) => {
      const heading = s.heading.trim() ? `<h2>${escapeText(s.heading.trim())}${s.assumption ? ` <em>(${escapeText(labels.assumption)})</em>` : ""}</h2>` : "";
      return heading + s.paragraphs.filter((p) => p.trim()).map((p) => `<p>${escapeText(p.trim()).replace(/\n/g, "<br>")}</p>`).join("");
    });
  return [...body, `<p><em>${escapeText(labels.footer)}</em></p>`].join("\n");
}

/** Read the model's sections, keeping only well-formed ones. */
export function parseSections(raw: unknown, max = 12): DocSection[] {
  const list = (raw as { sections?: unknown } | null)?.sections;
  if (!Array.isArray(list)) return [];
  return list
    .map((s) => {
      const o = s as { heading?: unknown; paragraphs?: unknown; assumption?: unknown };
      const paragraphs = Array.isArray(o.paragraphs) ? o.paragraphs.filter((p): p is string => typeof p === "string").map((p) => p.slice(0, 4000)) : [];
      return { heading: typeof o.heading === "string" ? o.heading.slice(0, 200) : "", paragraphs: paragraphs.slice(0, 20), assumption: o.assumption === true };
    })
    .filter((s) => s.heading.trim() || s.paragraphs.length)
    .slice(0, max);
}
