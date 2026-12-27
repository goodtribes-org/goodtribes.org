import { FIRST_TASK_TIMES } from "@/lib/firstTasks";

type Task = { id: string; time: (typeof FIRST_TASK_TIMES)[number] | null; project: { slug: string } };

/** The start page's few tasks: the shortest from each project first, so one
 *  project can't fill the list while another waits (#1018), then the shortest
 *  of the rest. Shown shortest first. */
export function pickTasks<T extends Task>(found: T[], take: number): T[] {
  const rank = (t: T) => (t.time ? FIRST_TASK_TIMES.indexOf(t.time) : FIRST_TASK_TIMES.length);
  const all = [...new Map(found.map((t) => [t.id, t])).values()].sort((a, b) => rank(a) - rank(b));
  const seen = new Set<string>();
  const firsts = all.filter((t) => !seen.has(t.project.slug) && seen.add(t.project.slug));
  return [...firsts, ...all.filter((t) => !firsts.includes(t))].slice(0, take).sort((a, b) => rank(a) - rank(b));
}
