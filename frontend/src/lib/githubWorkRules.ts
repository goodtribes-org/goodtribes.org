import { PRIORITY_TOKEN_VALUES } from "@/lib/priorityTokens";

// GitHub-arbetet räknas och ger tokens (#927). Pure rules, no database.
//
// What counts: a completed issue, and a merged PR that belongs to no issue.
// A PR that closes an issue is the same work, so it never counts twice, and a
// bot's PR (dependency bumps) is nobody's work.
//
// What it pays (Niklas, 2026-12-22): the same as a card with normal priority.
// Work written with AI is split evenly between the people and the stewardship
// account (Stiftelsen GoodTribes, no vote).

export const GITHUB_WORK_TOKENS = PRIORITY_TOKEN_VALUES.normal;

export type RawActor = { __typename?: string; login: string } | null;
export type RawText = { body?: string | null; commits?: { nodes: { commit: { message: string } }[] } };

export type RawIssue = {
  number: number;
  title: string;
  url: string;
  state: string;
  stateReason: string | null;
  closedAt: string | null;
  updatedAt: string;
  assignees: { nodes: { login: string }[] };
  closedByPullRequestsReferences: { nodes: ({ merged: boolean; author: RawActor } & RawText)[] };
};

export type RawPull = {
  number: number;
  title: string;
  url: string;
  mergedAt: string | null;
  updatedAt: string;
  author: RawActor;
  closingIssuesReferences: { totalCount: number };
} & RawText;

export type FinishedWork = {
  kind: "ISSUE" | "PULL_REQUEST";
  number: number;
  title: string;
  url: string;
  workers: string[];
  aiAssisted: boolean;
  finishedAt: Date;
};

const AI_TRAILER = /^\s*co-authored-by:.*\b(claude|anthropic|codex|openai|chatgpt|copilot|gemini)\b/im;
const AI_BODY = /generated with \[?(claude code|codex)/i;

/** The PR says itself that it was written with AI (commit trailer or body). */
export function isAiAssisted(pr: RawText): boolean {
  return AI_BODY.test(pr.body ?? "") || (pr.commits?.nodes ?? []).some((n) => AI_TRAILER.test(n.commit.message));
}

const isPerson = (a: RawActor): a is { login: string } => !!a && a.__typename !== "Bot";
const unique = (xs: string[]) => [...new Set(xs)].sort();

/** A completed issue as work, or null when it isn't (open, not planned). */
export function issueAsWork(i: RawIssue): FinishedWork | null {
  if (i.state !== "CLOSED" || i.stateReason !== "COMPLETED" || !i.closedAt) return null;
  const prs = i.closedByPullRequestsReferences.nodes.filter((p) => p.merged);
  const authors = unique(prs.map((p) => p.author).filter(isPerson).map((a) => a.login));
  return {
    kind: "ISSUE",
    number: i.number,
    title: i.title,
    url: i.url,
    workers: authors.length ? authors : unique(i.assignees.nodes.map((a) => a.login)),
    aiAssisted: prs.some(isAiAssisted),
    finishedAt: new Date(i.closedAt),
  };
}

/** A merged PR as work of its own, or null (not merged, a bot's, or an issue's). */
export function pullAsWork(p: RawPull): FinishedWork | null {
  if (!p.mergedAt || !isPerson(p.author) || p.closingIssuesReferences.totalCount > 0) return null;
  return { kind: "PULL_REQUEST", number: p.number, title: p.title, url: p.url, workers: [p.author.login], aiAssisted: isAiAssisted(p), finishedAt: new Date(p.mergedAt) };
}

export function parsePayees(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === "string" && !!e[1]));
}

export type WorkPayout = { userId: string | null; tokens: number };

/**
 * Who a piece of work pays; userId null is the stewardship account. Null when
 * someone who did it isn't connected to a member yet: it then waits whole,
 * rather than being paid in parts.
 */
export function workPayouts(work: { workers: string[]; aiAssisted: boolean }, payees: Record<string, string>): WorkPayout[] | null {
  if (work.workers.length === 0) return null;
  const people = work.workers.map((w) => payees[w]);
  if (people.some((p) => !p)) return null;
  const pool = work.aiAssisted ? GITHUB_WORK_TOKENS / 2 : GITHUB_WORK_TOKENS;
  const share = new Map<string, number>();
  for (const p of people) share.set(p, (share.get(p) ?? 0) + pool / people.length);
  return [...[...share].map(([userId, tokens]) => ({ userId, tokens })), ...(work.aiAssisted ? [{ userId: null, tokens: GITHUB_WORK_TOKENS - pool }] : [])];
}

const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
export function parseRepo(raw: unknown): string | null {
  const s = typeof raw === "string" ? raw.trim().replace(/^https?:\/\/(www\.)?github\.com\//i, "").replace(/(\.git)?\/*$/, "") : "";
  return REPO.test(s) ? s : null;
}
