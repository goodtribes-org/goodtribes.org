// Hem's one main recommendation (#768, Blueprint "Hem" → Nästa steg): rule
// based, in Blueprint's order, from what the person may already do here.
// No "critical" tier yet: nothing in the data is a binding external commitment.
//   1. Others wait for my answer: first what blocks their work (cards to
//      approve, decisions), then an offer of help, then a join request
//      (Codex review 19 Dec: a blocking answer before an offer that can wait).
//   2. My card due within three days, or overdue.
//   3. The Resan step I'm on.
//   4. The phase's decision point, once every step is done.

export type WaitingItem = { key: string; label: string; href: string };
export type DecisionItem = { id: string; kind: "poll" | "decision" | "review" | "gate"; title: string; href: string };
export type DueCard = { id: string; title: string; href: string; due: string; overdue: boolean };
export type StepItem = { key: string; label: string; href: string };

export type Recommendation = {
  /** Which row it is, so the list below can leave it out. */
  source: { kind: "waiting"; key: string } | { kind: "decision"; id: string } | { kind: "card"; id: string } | { kind: "step"; key: string };
  title: string;
  href: string;
  reason: "waitingOnYou" | "dueSoon" | "overdue" | "nextStep" | "gate" | "firstTask" | "yours";
  due?: string;
};

export function mainRecommendation(p: {
  waiting: WaitingItem[];
  decisions: DecisionItem[];
  dueCard: DueCard | null;
  step: StepItem | null;
}): Recommendation | null {
  const answer = p.decisions.find((d) => d.kind !== "gate");
  if (answer) return { source: { kind: "decision", id: answer.id }, title: answer.title, href: answer.href, reason: "waitingOnYou" };
  const offer = p.waiting.find((w) => w.key === "offers");
  if (offer) return { source: { kind: "waiting", key: offer.key }, title: offer.label, href: offer.href, reason: "waitingOnYou" };
  const join = p.waiting.find((w) => w.key === "join");
  if (join) return { source: { kind: "waiting", key: join.key }, title: join.label, href: join.href, reason: "waitingOnYou" };
  if (p.dueCard) return { source: { kind: "card", id: p.dueCard.id }, title: p.dueCard.title, href: p.dueCard.href, reason: p.dueCard.overdue ? "overdue" : "dueSoon", due: p.dueCard.due };
  if (p.step) return { source: { kind: "step", key: p.step.key }, title: p.step.label, href: p.step.href, reason: "nextStep" };
  const gate = p.decisions.find((d) => d.kind === "gate");
  if (gate) return { source: { kind: "decision", id: gate.id }, title: gate.title, href: gate.href, reason: "gate" };
  return null;
}
