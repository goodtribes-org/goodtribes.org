// What the Ekonomi room says about fundraisers and applications (#1073). Pure and tested.

const DAY = 24 * 60 * 60 * 1000;

/** The last day itself still counts: the deadline is stored as that day's midnight. */
export function campaignOver(c: { status: string; deadline: Date | null }, now: Date): "closed" | "late" | null {
  if (c.status === "closed") return "closed";
  return c.deadline && now.getTime() >= c.deadline.getTime() + DAY ? "late" : null;
}

const WRITING = new Set(["draft", "ai_drafted", "changes_requested", "in_review", "approved", "ready_for_review"]);

/** How far an application has come, for someone outside the team. null: not shown to them at all. */
export function applicationOutside(status: string): "writing" | "submitted" | "awarded" | "rejected" | null {
  if (WRITING.has(status)) return "writing";
  return status === "submitted" || status === "awarded" || status === "rejected" ? status : null;
}

/** The shares of a proposed split, counted exactly as they are when it is carried out. */
export function profitShares(p: { auditedProfitSek: number; proposedOperationsPct: number; proposedImpactFundPct: number }) {
  const operations = Math.round((p.auditedProfitSek * p.proposedOperationsPct) / 100);
  const fund = Math.round((p.auditedProfitSek * p.proposedImpactFundPct) / 100);
  return { operations, fund, people: p.auditedProfitSek - operations - fund };
}
