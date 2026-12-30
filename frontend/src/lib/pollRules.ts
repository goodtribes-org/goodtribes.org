// What a vote may look like, and how a poll reads (#1073). Pure and tested.

/** Each part is a positive number for one of the poll's own options, given once. */
export function votesAreValid(votes: { optionId: string; weight: number }[], own: Set<string>): boolean {
  if (!Array.isArray(votes)) return false;
  const seen = new Set<string>();
  return votes.every((v) => {
    if (!v || !own.has(v.optionId) || seen.has(v.optionId)) return false;
    seen.add(v.optionId);
    return typeof v.weight === "number" && Number.isFinite(v.weight) && v.weight > 0;
  });
}

/** Open for votes now: a passed last day closes it for voting before anyone finishes it. */
export const takesVotes = (p: { status: string; deadline: Date | null }, now = new Date()) => p.status === "open" && (!p.deadline || now < p.deadline);

export type Tally = { id: string; label: string; description: string | null; weight: number; pct: number };

export function tally(options: { id: string; label: string; description: string | null }[], votes: { pollOptionId: string; tokenWeight: number }[]): Tally[] {
  const total = votes.reduce((n, v) => n + v.tokenWeight, 0);
  return options.map((o) => {
    const weight = votes.filter((v) => v.pollOptionId === o.id).reduce((n, v) => n + v.tokenWeight, 0);
    return { id: o.id, label: o.label, description: o.description, weight, pct: total > 0 ? Math.round((weight / total) * 100) : 0 };
  });
}

/** The option with most weight; "tie" when several share it, null when nobody voted. */
export function winner(t: Tally[]): string | "tie" | null {
  const top = Math.max(0, ...t.map((o) => o.weight));
  if (top === 0) return null;
  const first = t.filter((o) => o.weight === top);
  return first.length > 1 ? "tie" : first[0].id;
}
