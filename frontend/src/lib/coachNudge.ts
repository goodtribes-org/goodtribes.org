import type { CoachLevel } from "@prisma/client";
import type { TodoItem, PulseStatus } from "@/lib/yourTribe";

// The coach's one sentence by the corner button (#377). Built from the
// person's own data by rules — no model call, so it costs nothing. The model
// is only asked when the person opens the coach. What may be said follows the
// level: Av says nothing, Lugn only what waits for your answer, Rak also a
// daily message and the next step, Pushig also promises that passed and
// projects standing still.

export type NudgeKind = "waiting" | "daily" | "push";
// href: where clicking the sentence leads (e.g. the decision with an objection).
// doItHref: where the person can do it themselves, without the coach (Codex
// H3, L4 read-through 19 Dec): the sentence links there and "Svara" still
// opens the coach.
export type Nudge = { id: string; kind: NudgeKind; key: string; values: Record<string, string>; href?: string; doItHref?: string };

export type NudgeInput = {
  level: CoachLevel;
  todos: TodoItem[];
  pulse: { title: string; status: PulseStatus; isLead: boolean }[];
  promises: { id: string; text: string; dueAt: Date | null }[];
  /** The coach's last message, if it is newer than the person's last one. */
  unansweredCoach: { id: string; createdAt: Date } | null;
  /** Objections to your decisions still waiting for your answer (#380). */
  objections?: { id: string; who: string | null; decision: string; project: string; href: string }[];
  now: number;
};

const DAY = 86_400_000;

/**
 * The question in the coach's message, to show where the person is (the
 * workspace's coach box): its last sentence ending in "?", or the last
 * sentence if it asks nothing. Never more than 240 characters.
 */
export function lastQuestion(body: string): string {
  const sentences = body.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  const q = [...sentences].reverse().find((s) => s.endsWith("?")) ?? sentences[sentences.length - 1] ?? "";
  return q.length > 240 ? `${q.slice(0, 239).trimEnd()}…` : q;
}

export function allowedKinds(level: CoachLevel): NudgeKind[] {
  if (level === "OFF") return [];
  if (level === "CALM") return ["waiting"];
  if (level === "DIRECT") return ["waiting", "daily"];
  return ["waiting", "push", "daily"];
}

const day = (d: Date) => d.toISOString().slice(0, 10);

export function pickNudge(input: NudgeInput): Nudge | null {
  const { level, todos, pulse, promises, unansweredCoach, now } = input;
  const kinds = allowedKinds(level);
  const candidates: Nudge[] = [];

  // Waiting for your answer: an objection to your decision, someone wants
  // to join, or the coach asked something.
  const objection = input.objections?.[0];
  if (objection) candidates.push({ id: `objection-${objection.id}`, kind: "waiting", key: "objection", values: { name: objection.who ?? "", decision: objection.decision, project: objection.project }, href: objection.href });
  const join = todos.find((t) => t.kind === "joinRequest");
  if (join && join.kind === "joinRequest") candidates.push({ id: `join-${join.id}`, kind: "waiting", key: "joinRequest", values: { name: join.name ?? "", project: join.project }, doItHref: join.href });
  if (unansweredCoach && now - unansweredCoach.createdAt.getTime() < 3 * DAY) {
    candidates.push({ id: `coach-${unansweredCoach.id}`, kind: "waiting", key: "coachWaiting", values: {} });
  }

  // Pushig: a promise whose date has passed, then a project you lead standing still.
  const late = promises.find((p) => p.dueAt && p.dueAt.getTime() < now);
  if (late) candidates.push({ id: `promise-${late.id}`, kind: "push", key: "promiseLate", values: { text: late.text } });
  const still = pulse.find((p) => p.isLead && p.status === "still");
  if (still) candidates.push({ id: `still-${still.title}`, kind: "push", key: "projectStill", values: { project: still.title } });

  // Rak: the most important thing to do — an overdue task, the next step, or a task.
  const overdue = todos.find((t) => t.kind === "task" && t.overdue);
  const next = todos.find((t) => t.kind === "nextStep");
  const task = todos.find((t) => t.kind === "task");
  if (overdue && overdue.kind === "task") candidates.push({ id: `overdue-${overdue.id}`, kind: "daily", key: "taskOverdue", values: { task: overdue.title, project: overdue.project }, doItHref: overdue.href });
  if (next && next.kind === "nextStep") candidates.push({ id: `next-${next.id}-${next.step}`, kind: "daily", key: "nextStep", values: { project: next.project, step: next.step }, doItHref: next.href });
  if (task && task.kind === "task") candidates.push({ id: `task-${task.id}`, kind: "daily", key: task.due ? "taskDue" : "task", values: { task: task.title, project: task.project, ...(task.due ? { due: day(task.due) } : {}) }, doItHref: task.href });

  for (const kind of kinds) {
    const hit = candidates.find((c) => c.kind === kind);
    if (hit) return hit;
  }
  return null;
}
