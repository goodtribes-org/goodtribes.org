import type { AiCallInitiator, AiCallOutcome } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { MICRO_USD_PER_CREDIT } from "@/lib/aiCredits";

// Uppföljningen av AI-förbrukningen (AI-motorns plan steg 3, #499): one
// month of the AiCall log, split per project, person in project, task, model,
// initiator and account, for /site-admin/ai-credits. The summing is a pure
// function (buildUsageReport) so it is tested without a database.
//
// The month is read whole into memory: with the site's cap that is a few
// thousand rows at most. Move the sums into SQL (groupBy) if it ever grows.

export type UsageRow = {
  projectId: string | null;
  userId: string | null;
  task: string;
  model: string | null;
  initiator: AiCallInitiator;
  chargedTo: string | null;
  costMicroUsd: number;
  outcome: AiCallOutcome;
  blockReason: string | null;
};

export type UsageGroup = { key: string; calls: number; costMicroUsd: number };
export type PersonInProject = { projectId: string; userId: string; calls: number; costMicroUsd: number };
export type Outlier = { key: string; costMicroUsd: number; timesMedian: number };

export type UsageReport = {
  calls: number;
  ok: number;
  failed: number;
  blocked: number;
  costMicroUsd: number;
  byProject: UsageGroup[];
  byPersonInProject: PersonInProject[];
  byTask: UsageGroup[];
  byModel: UsageGroup[];
  byInitiator: UsageGroup[];
  byChargedTo: UsageGroup[];
  blockedByReason: UsageGroup[];
  outlierPeople: Outlier[];
  outlierProjects: Outlier[];
};

// What counts as standing out: more than this many times the median spend.
export const OUTLIER_FACTOR = 3;
// A median of fewer spenders than this says nothing.
export const OUTLIER_MIN_GROUP = 3;

const NONE = "–";

function group(rows: UsageRow[], keyOf: (r: UsageRow) => string | null): UsageGroup[] {
  const m = new Map<string, UsageGroup>();
  for (const r of rows) {
    const key = keyOf(r) ?? NONE;
    const g = m.get(key) ?? { key, calls: 0, costMicroUsd: 0 };
    g.calls += 1;
    g.costMicroUsd += r.costMicroUsd;
    m.set(key, g);
  }
  return [...m.values()].sort((a, b) => b.costMicroUsd - a.costMicroUsd || b.calls - a.calls || a.key.localeCompare(b.key));
}

export function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// Who spends more than OUTLIER_FACTOR × the median of everyone who spent anything.
export function outliers(groups: UsageGroup[]): Outlier[] {
  const spenders = groups.filter((g) => g.key !== NONE && g.costMicroUsd > 0);
  if (spenders.length < OUTLIER_MIN_GROUP) return [];
  const med = median(spenders.map((g) => g.costMicroUsd));
  if (med <= 0) return [];
  return spenders
    .filter((g) => g.costMicroUsd > OUTLIER_FACTOR * med)
    .map((g) => ({ key: g.key, costMicroUsd: g.costMicroUsd, timesMedian: Math.round((g.costMicroUsd / med) * 10) / 10 }));
}

export function buildUsageReport(rows: UsageRow[]): UsageReport {
  const made = rows.filter((r) => r.outcome !== "BLOCKED");
  const people = new Map<string, PersonInProject>();
  for (const r of made) {
    if (!r.projectId || !r.userId) continue;
    const key = `${r.projectId}:${r.userId}`;
    const p = people.get(key) ?? { projectId: r.projectId, userId: r.userId, calls: 0, costMicroUsd: 0 };
    p.calls += 1;
    p.costMicroUsd += r.costMicroUsd;
    people.set(key, p);
  }
  const byProject = group(made, (r) => r.projectId);
  return {
    calls: made.length,
    ok: rows.filter((r) => r.outcome === "OK").length,
    failed: rows.filter((r) => r.outcome === "FAILED").length,
    blocked: rows.filter((r) => r.outcome === "BLOCKED").length,
    costMicroUsd: made.reduce((s, r) => s + r.costMicroUsd, 0),
    byProject,
    byPersonInProject: [...people.values()].sort((a, b) => b.costMicroUsd - a.costMicroUsd),
    byTask: group(made, (r) => r.task),
    byModel: group(made, (r) => r.model),
    byInitiator: group(made, (r) => r.initiator),
    byChargedTo: group(made, (r) => r.chargedTo),
    blockedByReason: group(rows.filter((r) => r.outcome === "BLOCKED"), (r) => r.blockReason),
    outlierPeople: outliers(group(made, (r) => r.userId)),
    outlierProjects: outliers(byProject),
  };
}

/** Credits with one decimal, for the admin view (100 credits = $1). */
export function formatCredits(micro: number): string {
  if (micro === 0) return "0";
  const credits = micro / MICRO_USD_PER_CREDIT;
  return credits.toLocaleString("sv-SE", { minimumFractionDigits: credits < 10 ? 1 : 0, maximumFractionDigits: credits < 10 ? 1 : 0 });
}

// "2026-12" → that month in UTC; anything else → the current month.
export function parseMonth(raw: string | undefined, now = new Date()): { key: string; from: Date; to: Date } {
  const m = /^(\d{4})-(\d{2})$/.exec(raw ?? "");
  const year = m ? Number(m[1]) : now.getUTCFullYear();
  const month = m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? Number(m[2]) - 1 : now.getUTCMonth();
  const from = new Date(Date.UTC(year, month, 1));
  const to = new Date(Date.UTC(year, month + 1, 1));
  return { key: monthKey(from), from, to };
}

export function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function shiftMonth(key: string, by: number): string {
  const { from } = parseMonth(key);
  return monthKey(new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + by, 1)));
}

export type TopCall = { id: string; createdAt: Date; projectId: string | null; userId: string | null; task: string; model: string | null; costMicroUsd: number; inputTokens: number; outputTokens: number; webSearches: number };

export async function loadAiUsageReport(from: Date, to: Date) {
  const where = { createdAt: { gte: from, lt: to } };
  const [rows, top] = await Promise.all([
    prisma.aiCall.findMany({
      where,
      select: { projectId: true, userId: true, task: true, model: true, initiator: true, chargedTo: true, costMicroUsd: true, outcome: true, blockReason: true },
    }),
    prisma.aiCall.findMany({
      where: { ...where, outcome: "OK" },
      orderBy: { costMicroUsd: "desc" },
      take: 10,
      select: { id: true, createdAt: true, projectId: true, userId: true, task: true, model: true, costMicroUsd: true, inputTokens: true, outputTokens: true, webSearches: true },
    }),
  ]);
  const report = buildUsageReport(rows);
  const projectIds = new Set<string>();
  const userIds = new Set<string>();
  for (const r of [...rows, ...top]) {
    if (r.projectId) projectIds.add(r.projectId);
    if (r.userId) userIds.add(r.userId);
  }
  const [projects, users] = await Promise.all([
    prisma.project.findMany({ where: { id: { in: [...projectIds] } }, select: { id: true, title: true, slug: true } }),
    prisma.user.findMany({ where: { id: { in: [...userIds] } }, select: { id: true, name: true, email: true } }),
  ]);
  return {
    report,
    top: top as TopCall[],
    projects: new Map(projects.map((p) => [p.id, p])),
    users: new Map(users.map((u) => [u.id, u.name ?? u.email ?? u.id])),
  };
}
