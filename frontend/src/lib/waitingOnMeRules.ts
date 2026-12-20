// Väntar på mig (#776, Blueprint "Mitt GT" and "Vad betyder Väntar på mig?",
// P1-1 decided 2026-12-19): what needs this person's stand, across projects.
// Two groups: "Behöver ditt beslut" and "Förfrågan till dig" (voluntary,
// never shown as neglected). One number: unique, current items. Pure, so
// the count and order can be tested without a database.

export type WaitingKind = "review" | "help" | "awaiting" | "answered" | "offer" | "join" | "proposals" | "poll" | "objection" | "invite";
export type WaitingGroup = "decide" | "request";

export type WaitingRow = {
  /** Unique per item: the same review counts once however it reached you. */
  key: string;
  kind: WaitingKind;
  title: string;
  project: string;
  href: string;
  /** Several items in one row (ändringsförslag per project). */
  count?: number;
  at: Date;
};

export const GROUP_OF: Record<WaitingKind, WaitingGroup> = {
  review: "decide",
  // A card someone marked "Behöver hjälp" (steg 14b): its leads (#840).
  help: "decide",
  // A card waiting for a decision (#845): its leads while there is no
  // answer, then the one who asked, once an answer is linked.
  awaiting: "decide",
  answered: "decide",
  offer: "decide",
  join: "decide",
  proposals: "decide",
  poll: "decide",
  objection: "decide",
  invite: "request",
};

// Others are held up by these, so they come first; then the oldest.
const KIND_ORDER: WaitingKind[] = ["objection", "help", "awaiting", "answered", "review", "offer", "join", "poll", "proposals", "invite"];

/** counts: the real number per kind when more exist than the rows fetched. */
export function buildWaiting(rows: WaitingRow[], counts: Partial<Record<WaitingKind, number>> = {}): {
  decide: WaitingRow[];
  request: WaitingRow[];
  total: number;
  byKind: Partial<Record<WaitingKind, number>>;
} {
  const unique = [...new Map(rows.map((r) => [r.key, r])).values()];
  const sorted = unique.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.at.getTime() - b.at.getTime());
  const byKind: Partial<Record<WaitingKind, number>> = {};
  let total = 0;
  for (const r of sorted) {
    const n = r.count ?? 1;
    byKind[r.kind] = (byKind[r.kind] ?? 0) + n;
  }
  for (const [k, n] of Object.entries(counts) as [WaitingKind, number][]) {
    if (n > (byKind[k] ?? 0)) byKind[k] = n;
  }
  for (const n of Object.values(byKind)) total += n ?? 0;
  return {
    decide: sorted.filter((r) => GROUP_OF[r.kind] === "decide"),
    request: sorted.filter((r) => GROUP_OF[r.kind] === "request"),
    total,
    byKind,
  };
}
