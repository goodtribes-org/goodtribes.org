// The dots between the phases on Kartan (#988): one dot is one task, lit when
// the task is done (Niklas, 2026-12-26). Pure, tested in phaseDots.test.ts.

export type Dot = "done" | "going" | "open";
type Task = { done: boolean; column: string };

/**
 * The phase's dots, the lit ones first so the path fills from the left.
 * A phase without tasks shows its steps instead. With more tasks than there
 * is room for, a dot stands for several: the first lights with the first
 * finished task, and all are lit only when every task is done.
 */
export function phaseDots(tasks: Task[], steps: { done: boolean }[], room: number): { dots: Dot[]; shared: boolean } {
  const all: Dot[] = tasks.length
    ? tasks.map((t) => (t.done ? "done" : t.column === "DOING" || t.column === "REVIEW" ? "going" : "open"))
    : steps.map((s) => (s.done ? "done" : "open"));
  const max = Math.max(3, Math.floor(room));
  const count = (d: Dot) => all.filter((x) => x === d).length;
  const total = all.length;
  const row = (done: number, going: number, size: number): Dot[] => Array.from({ length: size }, (_, i) => (i < done ? "done" : i < done + going ? "going" : "open"));
  if (total <= max) return { dots: row(count("done"), count("going"), total), shared: false };
  const share = (n: number) => (n === 0 ? 0 : Math.max(1, Math.floor((n / total) * max)));
  const done = count("done") === total ? max : Math.min(max - 1, share(count("done")));
  return { dots: row(done, Math.min(max - done, share(count("going"))), max), shared: true };
}
