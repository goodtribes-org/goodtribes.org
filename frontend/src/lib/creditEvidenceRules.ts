// Underlag för en ansökan om AI-krediter (#538, epic #515), as pure rules.

export const EVIDENCE_DAYS = 30;

/** The people who did something lately: card doers and posters, agents left out. */
export function activePeople(doers: (string | null)[], posters: string[], agents: Set<string>): number {
  return new Set([...doers, ...posters].filter((id): id is string => !!id && !agents.has(id))).size;
}
