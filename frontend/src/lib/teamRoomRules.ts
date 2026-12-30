// Teamet in one place (#1073). Pure and tested.

const ORDER: Record<string, number> = { FOUNDER: 0, ADMIN: 1, MEMBER: 2 };

/** Founders first, then the leads, then everyone in the order they came. Followers aren't in the team. */
export function teamOrder<M extends { role: string; joinedAt: Date }>(members: M[]): M[] {
  return members.filter((m) => m.role !== "FOLLOWER").sort((a, b) => (ORDER[a.role] ?? 3) - (ORDER[b.role] ?? 3) || a.joinedAt.getTime() - b.joinedAt.getTime());
}

/** Who has worked here but isn't in the team now: tokens or finished tasks, never an agent. */
export function earlierIds(worked: Iterable<string>, team: Set<string>, agents: Set<string>): string[] {
  return [...new Set(worked)].filter((id) => !team.has(id) && !agents.has(id));
}

export type Holding = { userId: string; tokens: number; pct: number | null };

/** Everyone with Tribe Tokens, most first. The agents' hold no vote, so they are last and in nobody's percent. */
export function holdings(sums: { userId: string; tokens: number }[], agents: Set<string>): Holding[] {
  const some = sums.filter((s) => s.tokens > 0);
  const total = some.filter((s) => !agents.has(s.userId)).reduce((n, s) => n + s.tokens, 0);
  return some
    .map((s) => ({ ...s, pct: agents.has(s.userId) ? null : (s.tokens / total) * 100 }))
    .sort((a, b) => Number(a.pct === null) - Number(b.pct === null) || b.tokens - a.tokens || a.userId.localeCompare(b.userId));
}
