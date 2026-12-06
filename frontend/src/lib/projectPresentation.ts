import { htmlToPreviewText } from "@/lib/renderBody";

// "Visa som presentation" (#467, Notion's present mode): a project's own,
// already public content as full-screen slides. Nothing is written or
// invented here — a slide whose content is empty is simply left out.
// buildSlides is pure so it can be tested without a database.

export type Slide = {
  key: string;
  kicker: string;
  title: string;
  body?: string;
  // Steps read left to right (the impact model's chain).
  steps?: { label: string; text: string }[];
  // Figures shown as reported, never summed (see lib/impactReports.ts).
  figures?: { value: string; text: string; note?: string }[];
  list?: string[];
};

export type PresentationInput = {
  title: string;
  summary: string | null;
  description: string | null;
  // "Fas: Etablera", already translated.
  phaseKicker: string;
  canvas: Partial<Record<"purpose" | "problem" | "jobsToBeDone" | "customerSegments" | "solution" | "uniqueValueProposition" | "impact", string | null>> | null;
  impactModel: Partial<Record<"issue" | "participants" | "activities" | "shortTermOutcomes" | "mediumTermOutcomes" | "longTermOutcomes", string | null>> | null;
  delivered: { value: string; text: string; cumulative: boolean }[];
  skills: string[];
  firstTasks: string[];
  url: string;
};

export type PresentationLabels = {
  why: string;
  whoFor: string;
  solution: string;
  impactModel: string;
  impactChain: { issue: string; activities: string; shortTerm: string; longTerm: string; impact: string };
  verified: string;
  verifiedTitle: string;
  cumulative: string;
  join: string;
  joinTitle: string;
  skills: string;
  firstTasks: string;
};

const MAX_BODY = 320;

// Plain text, trimmed to something that fits on a slide.
export function slideText(raw: string | null | undefined, max = MAX_BODY): string | null {
  if (!raw) return null;
  const text = htmlToPreviewText(raw).trim();
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function buildSlides(p: PresentationInput, l: PresentationLabels): Slide[] {
  const slides: Slide[] = [];
  const c = p.canvas ?? {};
  const m = p.impactModel ?? {};

  slides.push({
    key: "title",
    kicker: p.phaseKicker,
    title: p.title,
    body: slideText(p.summary) ?? slideText(p.description) ?? undefined,
  });

  const why = slideText(c.purpose) ?? slideText(c.problem);
  const whoFor = slideText(c.customerSegments, 200);
  if (why || whoFor) {
    slides.push({ key: "why", kicker: l.why, title: why ?? whoFor!, body: why && whoFor ? `${l.whoFor}: ${whoFor}` : undefined });
  }

  const solution = slideText(c.uniqueValueProposition, 200) ?? slideText(c.solution, 200);
  if (solution) {
    const detail = c.uniqueValueProposition ? slideText(c.solution) : null;
    slides.push({ key: "solution", kicker: l.solution, title: solution, body: detail ?? undefined });
  }

  const chain = [
    { label: l.impactChain.issue, text: slideText(m.issue, 160) },
    { label: l.impactChain.activities, text: slideText(m.activities, 160) },
    { label: l.impactChain.shortTerm, text: slideText(m.shortTermOutcomes, 160) },
    { label: l.impactChain.longTerm, text: slideText(m.longTermOutcomes, 160) },
    { label: l.impactChain.impact, text: slideText(c.impact, 160) },
  ].filter((s): s is { label: string; text: string } => !!s.text);
  if (chain.length >= 2) {
    slides.push({ key: "impactModel", kicker: l.impactModel, title: p.title, steps: chain });
  }

  if (p.delivered.length > 0) {
    slides.push({
      key: "verified",
      kicker: l.verified,
      title: l.verifiedTitle,
      figures: p.delivered.slice(0, 4).map((d) => ({ value: d.value, text: d.text, note: d.cumulative ? l.cumulative : undefined })),
    });
  }

  const list = [
    ...(p.skills.length > 0 ? [`${l.skills}: ${p.skills.slice(0, 6).join(", ")}`] : []),
    ...p.firstTasks.slice(0, 3).map((t) => `${l.firstTasks}: ${t}`),
  ];
  slides.push({ key: "join", kicker: l.join, title: l.joinTitle, list: list.length > 0 ? list : undefined, body: p.url });

  return slides;
}
