import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { createNotification } from "@/lib/notify";
import { aiSiteMonthlyBudgetMicroUsd, getAiSiteSpend } from "@/lib/anthropic";
import { AZURE_PROVIDER, isAzureStopped, resetAzureStopCache } from "@/lib/aiAzure";
import { isBackgroundPaused, resetBackgroundBrakeCache } from "@/lib/aiJobs";
import { getAgentUser } from "@/lib/aiAgents";
import { setFeatureFlagState } from "@/lib/featureFlags";
import { AZURE_DEFAULTS, azureMonthStart } from "@/lib/aiAzureRules";
import { currentSitePeriod } from "@/lib/aiSitePeriod";
import {
  alertNotification,
  assessCostWatch,
  buildChecks,
  daysBetween,
  flagsToSwitchOn,
  newAlerts,
  parseAnthropicCostReport,
  parseAzureQuery,
  watchWindow,
  type CostProvider,
  type CostWatchActionKey,
  type CostWatchResult,
  type ProviderInput,
  type ProviderSetup,
} from "@/lib/costWatchRules";

// Kostnadsvakten (#734), run once a day by /api/cron/ai-cost-watch as the
// Analytikern agent. Asks Anthropic and Azure what they really charged,
// compares with the AiCall log, forecasts the month and tells the site admins
// when something is off. The rules are in lib/costWatchRules.ts. No AI calls,
// so it costs no credits. On danger it switches a stop ON itself (#736): the
// background brake for Claude, ai-azure-stop for Azure, as Analytikern. It
// never switches one off and changes nothing else but its own row and the
// notifications. It never throws — a provider that isn't set up shows as
// "inte uppsatt".
//
// Secrets (goodtribes-secret, all optional; see docs/azure/README.md):
//   ANTHROPIC_ADMIN_API_KEY      sk-ant-admin… (Admin API, read the cost report)
//   AZURE_COST_TENANT_ID         the directory (Stiftelsen GoodTribes)
//   AZURE_COST_CLIENT_ID         a service principal with only the role
//   AZURE_COST_CLIENT_SECRET       Cost Management Reader on the subscription
//   AZURE_COST_SUBSCRIPTION_ID
//   AZURE_COST_USD_RATE          USD per unit, only if Azure bills in another currency
//   AZURE_COST_API_VERSION       default 2025-03-01

const FETCH_TIMEOUT_MS = 30_000;
const MAX_PAGES = 10;
const ANTHROPIC_VERSION = "2026-10-21";
const AZURE_API_VERSION_DEFAULT = "2025-03-01";

const missing = (env: Record<string, string | undefined>, keys: string[]): ProviderSetup => {
  const m = keys.filter((k) => !env[k]?.trim());
  return m.length ? { configured: false, missing: m } : { configured: true };
};

export function costWatchSetup(env: Record<string, string | undefined> = process.env): Record<CostProvider, ProviderSetup> {
  return {
    anthropic: missing(env, ["ANTHROPIC_ADMIN_API_KEY"]),
    azure: missing(env, ["AZURE_COST_TENANT_ID", "AZURE_COST_CLIENT_ID", "AZURE_COST_CLIENT_SECRET", "AZURE_COST_SUBSCRIPTION_ID"]),
  };
}

// ─── The providers ──────────────────────────────────────────────────────────

async function getJson(url: string, init: RequestInit): Promise<unknown> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) {
    // The status only: an error body might echo request details.
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

/** Anthropic's cost report for [from, to) (YYYY-MM-DD), micro-dollars per UTC day. */
async function fetchAnthropic(from: string, to: string): Promise<Map<string, number>> {
  const key = process.env.ANTHROPIC_ADMIN_API_KEY!.trim();
  const pages: unknown[] = [];
  let page: string | null = null;
  for (let i = 0; i < MAX_PAGES; i++) {
    const q = new URLSearchParams({ starting_at: `${from}T00:00:00Z`, ending_at: `${to}T00:00:00Z`, bucket_width: "1d", limit: "31" });
    if (page) q.set("page", page);
    const body = (await getJson(`https://api.anthropic.com/v1/organizations/cost_report?${q}`, {
      headers: { "x-api-key": key, "anthropic-version": ANTHROPIC_VERSION },
    })) as { has_more?: boolean; next_page?: string | null };
    pages.push(body);
    if (!body.has_more || !body.next_page) break;
    page = body.next_page;
  }
  return parseAnthropicCostReport(pages);
}

async function azureToken(): Promise<string> {
  const form = new URLSearchParams({
    client_id: process.env.AZURE_COST_CLIENT_ID!.trim(),
    client_secret: process.env.AZURE_COST_CLIENT_SECRET!.trim(),
    scope: "https://management.azure.com/.default",
    grant_type: "client_credentials",
  });
  const tenant = encodeURIComponent(process.env.AZURE_COST_TENANT_ID!.trim());
  const body = (await getJson(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form,
  })) as { access_token?: string };
  if (!body.access_token) throw new Error("no access_token");
  return body.access_token;
}

/** Azure's daily cost for the subscription over [from, to), per day and currency. */
async function fetchAzure(from: string, to: string): Promise<Map<string, { amount: number; currency: string }>> {
  const token = await azureToken();
  const sub = encodeURIComponent(process.env.AZURE_COST_SUBSCRIPTION_ID!.trim());
  const version = process.env.AZURE_COST_API_VERSION?.trim() || AZURE_API_VERSION_DEFAULT;
  const lastDay = daysBetween(from, to).at(-1) ?? from;
  // The whole subscription, not just the AI resource: anything there that
  // the credit doesn't cover reaches the card.
  const query = JSON.stringify({
    type: "Usage",
    timeframe: "Custom",
    timePeriod: { from: `${from}T00:00:00Z`, to: `${lastDay}T23:59:59Z` },
    dataset: { granularity: "Daily", aggregation: { totalCost: { name: "PreTaxCost", function: "Sum" } } },
  });
  const init: RequestInit = { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: query };
  const pages: unknown[] = [];
  let url: string | null = `https://management.azure.com/subscriptions/${sub}/providers/Microsoft.CostManagement/query?api-version=${version}`;
  for (let i = 0; url && i < MAX_PAGES; i++) {
    const body = (await getJson(url, init)) as { properties?: { nextLink?: string | null } };
    pages.push(body);
    const next = body.properties?.nextLink;
    // Only ever follow a link back to Azure's own management endpoint.
    url = next && next.startsWith("https://management.azure.com/") ? next : null;
  }
  return parseAzureQuery(pages);
}

// ─── Our own log ────────────────────────────────────────────────────────────

/** What the AiCall log charged per UTC day and provider over [from, to). */
async function loggedByDay(from: string, to: string): Promise<Map<string, Map<string, number>>> {
  const rows = await prisma.$queryRaw<{ day: string; provider: string; total: bigint | number | null }[]>(Prisma.sql`
    SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day, provider, SUM("costMicroUsd") AS total
    FROM "AiCall"
    WHERE "createdAt" >= ${new Date(`${from}T00:00:00Z`)} AND "createdAt" < ${new Date(`${to}T00:00:00Z`)} AND outcome = 'OK'
    GROUP BY 1, 2`);
  const out = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const byDay = out.get(r.provider) ?? new Map<string, number>();
    byDay.set(r.day, Number(r.total ?? 0));
    out.set(r.provider, byDay);
  }
  return out;
}

/** Azure's month so far in the log, the same sum azureRouteFor reads. */
async function azureMonthLogged(now: Date): Promise<number> {
  const sum = await prisma.aiCall.aggregate({ where: { provider: AZURE_PROVIDER, outcome: "OK", createdAt: { gte: azureMonthStart(now) } }, _sum: { costMicroUsd: true } });
  return sum._sum.costMicroUsd ?? 0;
}

function azureMonthlyCapMicroUsd(): number {
  const n = Number(process.env.AZURE_AI_MONTHLY_BUDGET_USD);
  return Math.round((Number.isFinite(n) && n > 0 ? n : AZURE_DEFAULTS.monthlyBudgetUsd) * 1_000_000);
}

const errText = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 120);

// ─── The stops (#736) ───────────────────────────────────────────────────────

/** Switches each suggested stop ON, as Analytikern. Never off. */
async function switchStopsOn(suggestions: CostWatchResult["suggestions"]): Promise<{ taken: CostWatchActionKey[]; failed: CostWatchActionKey[] }> {
  const taken: CostWatchActionKey[] = [];
  const failed: CostWatchActionKey[] = [];
  const todo = flagsToSwitchOn(suggestions);
  if (!todo.length) return { taken, failed };
  let analystId: string | null = null;
  try {
    analystId = (await getAgentUser("analyst")).id;
  } catch (err) {
    logger.warn("ai cost watch: no analyst user, stops set without an author", { err: errText(err) });
  }
  for (const a of todo) {
    try {
      await setFeatureFlagState(a.flag, a.state, analystId);
      taken.push(a.key);
      logger.warn("ai cost watch: switched a stop on", { agentRole: "analyst", flag: a.flag });
    } catch (err) {
      failed.push(a.key);
      logger.error("ai cost watch: could not switch a stop on", { flag: a.flag, err: errText(err) });
    }
  }
  resetBackgroundBrakeCache();
  resetAzureStopCache();
  return { taken, failed };
}

// ─── The run ────────────────────────────────────────────────────────────────

/** Runs the watch once: fetch, compare, store, notify. Never throws. */
export async function runCostWatch(now = new Date()): Promise<{ ok: boolean; alerts: number; notified: number }> {
  try {
    const { from, to } = watchWindow(now);
    const days = daysBetween(from, to);
    const setup = costWatchSetup();
    resetBackgroundBrakeCache();
    resetAzureStopCache();
    const [logged, siteSpend, azureMonth, brake, azureStopped] = await Promise.all([
      loggedByDay(from, to),
      getAiSiteSpend(),
      azureMonthLogged(now),
      isBackgroundPaused(),
      isAzureStopped(),
    ]);

    const ask = async <T,>(provider: CostProvider, fetcher: () => Promise<T>): Promise<{ data: T | null; error: string | null }> => {
      if (!setup[provider].configured) return { data: null, error: null };
      try {
        return { data: await fetcher(), error: null };
      } catch (err) {
        logger.warn("ai cost watch: provider fetch failed", { provider, err: errText(err) });
        return { data: null, error: errText(err) };
      }
    };
    const [anthropic, azure] = await Promise.all([ask("anthropic", () => fetchAnthropic(from, to)), ask("azure", () => fetchAzure(from, to))]);
    const rate = Number(process.env.AZURE_COST_USD_RATE);

    const providers: ProviderInput[] = [
      {
        provider: "anthropic",
        setup: setup.anthropic,
        fetchError: anthropic.error,
        checks: buildChecks({ days, actual: anthropic.data, logged: logged.get("anthropic") ?? new Map() }),
        loggedMonthMicroUsd: siteSpend,
        capMicroUsd: aiSiteMonthlyBudgetMicroUsd(),
        period: (() => {
          const p = currentSitePeriod(now);
          return { start: p.start, end: p.end };
        })(),
      },
      {
        provider: "azure",
        setup: setup.azure,
        fetchError: azure.error,
        checks: buildChecks({ days, actual: azure.data, logged: logged.get(AZURE_PROVIDER) ?? new Map(), usdPerUnit: Number.isFinite(rate) && rate > 0 ? rate : null }),
        loggedMonthMicroUsd: azureMonth,
        capMicroUsd: azureMonthlyCapMicroUsd(),
      },
    ];
    const assessed = assessCostWatch({ now, providers, brakeOn: brake, azureStopped });
    const done = await switchStopsOn(assessed.suggestions);
    const result: CostWatchResult = { ...assessed, actionsTaken: done.taken, actionsFailed: done.failed };

    const previous = await prisma.aiCostWatchRun.findFirst({ orderBy: { ranAt: "desc" }, select: { alertKeys: true } });
    const fresh = newAlerts(result.alerts, new Set(previous?.alertKeys ?? []));
    const note = alertNotification(fresh, result.suggestions, done);
    let notified = 0;
    if (note) {
      const admins = await prisma.user.findMany({ where: { siteRole: { in: ["ADMIN", "OWNER"] }, deletedAt: null }, select: { id: true } });
      for (const a of admins) {
        await createNotification({ userId: a.id, type: "ai_cost_watch", title: note.title, body: note.body, url: "/site-admin/ai-credits#kostnadsvakt" });
      }
      notified = admins.length;
    }
    await prisma.aiCostWatchRun.create({
      data: { ranAt: now, result: result as unknown as Prisma.InputJsonValue, alertKeys: result.alerts.map((a) => a.key), notified },
    });
    logger.info("ai cost watch: ran", { agentRole: "analyst", alerts: result.alerts.length, fresh: fresh.length, notified, taken: done.taken, failed: done.failed });
    return { ok: true, alerts: result.alerts.length, notified };
  } catch (err) {
    logger.error("ai cost watch: run failed", { err: errText(err) });
    return { ok: false, alerts: 0, notified: 0 };
  }
}

/** The latest run, for the Förbrukning section; null when it has never run. */
export async function latestCostWatch(): Promise<CostWatchResult | null> {
  const row = await prisma.aiCostWatchRun.findFirst({ orderBy: { ranAt: "desc" }, select: { result: true } }).catch(() => null);
  return (row?.result as unknown as CostWatchResult) ?? null;
}
