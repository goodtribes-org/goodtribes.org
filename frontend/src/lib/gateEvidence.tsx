import { createElement } from "react";
import GateEvidence, { type EvidenceRow } from "@/components/GateEvidence";
import { interviewAnswers } from "@/lib/interviews";
import { groupByQuestion } from "@/lib/interviewFormRules";
import type { SynthesisContent } from "@/lib/ideaInsights";

// Bevis vid Drömgrinden (målbilden, steg B, #689): which assumptions the
// interviews tested and how they came out, the interview summary's verdicts,
// and the assumptions nobody has tested yet. Shown, never required.

type Tt = (key: string, values?: Record<string, string | number>) => string;

type VerdictCount = { verdict: "CONFIRMED" | "REFUTED" | "UNCLEAR"; count: number };

/** How a tested assumption came out, as a tone for the row. Pure. */
export function verdictTone(counts: VerdictCount[]): EvidenceRow["tone"] {
  const n = (v: VerdictCount["verdict"]) => counts.find((c) => c.verdict === v)?.count ?? 0;
  const yes = n("CONFIRMED");
  const no = n("REFUTED");
  if (yes === 0 && no === 0) return "open";
  if (no > yes) return "bad";
  if (yes > no) return "good";
  return "open";
}

/** The untested assumptions: canvas fields still assumed that no summary verdict covers. Pure. */
export function untestedAssumptions(assumptions: { key: string }[], synthesis: SynthesisContent | null): string[] {
  const covered = new Set((synthesis?.verdicts ?? []).map((v) => v.field));
  return assumptions.map((a) => a.key).filter((k) => !covered.has(k));
}

export async function ideaGateEvidence(
  projectId: string,
  synthesis: SynthesisContent | null,
  assumptions: { key: string; text: string }[],
  fieldLabels: Record<string, string>,
  t: Tt,
) {
  const { questions, rows } = await interviewAnswers(projectId);
  const tested = groupByQuestion(questions, rows).filter((g) => g.question.tests);
  const evidence: EvidenceRow[] = [];

  for (const g of tested) {
    const counts = g.verdictCounts as VerdictCount[];
    const parts = counts.map((c) => t(`evidenceVerdict_${c.verdict}`, { count: c.count }));
    parts.push(t("evidenceAnswers", { count: g.answers.length }));
    evidence.push({ key: g.question.id, title: t("evidenceTests", { assumption: g.question.tests ?? "" }), detail: parts.join(" · "), tone: verdictTone(counts) });
  }

  for (const v of synthesis?.verdicts ?? []) {
    evidence.push({
      key: `syn-${v.field}`,
      title: t("evidenceSummary", { field: fieldLabels[v.field] ?? v.field }),
      detail: `${t(`evidenceSummary_${v.verdict}`)}${v.reason ? ` — ${v.reason}` : ""}`,
      tone: v.verdict === "confirmed" ? "good" : v.verdict === "refuted" ? "bad" : "open",
    });
  }

  const untested = untestedAssumptions(assumptions, synthesis);
  const footer = untested.length
    ? t("evidenceUntested", { count: untested.length, fields: untested.slice(0, 5).map((k) => fieldLabels[k] ?? k).join(", ") + (untested.length > 5 ? " …" : "") })
    : undefined;

  return createElement(GateEvidence, {
    heading: t("evidenceHeading"),
    intro: t("evidenceIntro"),
    empty: t("evidenceEmpty"),
    rows: evidence,
    footer,
  });
}
