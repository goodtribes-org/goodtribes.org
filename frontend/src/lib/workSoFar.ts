// "Arbetet hittills" on the project page and Stöd: one count for both, so
// they never disagree. Work mirrored from GitHub is the project's work too and
// counts as done or in progress. It can't be taken here (GitHub owns those
// cards), so it never counts as free.

type WorkRow = { column: string; assigneeId: string | null; source: string | null; count?: number };

export function workSoFar(rows: readonly WorkRow[], extraDone = 0): { done: number; doing: number; free: number } {
  const sum = (f: (r: WorkRow) => boolean) => rows.reduce((n, r) => (f(r) ? n + (r.count ?? 1) : n), 0);
  return {
    // extraDone: finished GitHub work that isn't a card here (#927).
    done: sum((r) => r.column === "DONE") + extraDone,
    doing: sum((r) => r.column === "DOING" || r.column === "REVIEW"),
    free: sum((r) => r.column === "TODO" && !r.assigneeId && r.source !== "github"),
  };
}
