// Kostnadsvakten (#734): the rules, pure — no I/O, tested in
// __tests__/costWatchRules.test.ts. The running part is lib/aiCostWatch.ts.
//
// Our AiCall log works out every call's cost itself, from list prices. The
// watch asks the providers what they really charged and compares, once a day:
// Anthropic's cost report (the Claude API money, $140 a month) and Azure's
// Cost Management (Microsoft's nonprofit credit, on a billing account with
// Niklas's own card and no spending limit). A difference between the two is
// exactly what would reach the card, so the watch tells the site admins.
// On danger it also acts by itself (#736): it switches on the background brake
// (Claude) or the Azure stop (Azure). It only ever switches a stop ON, never
// off; a site admin does that at /site-admin/feature-flags. No AI calls:
// rules and numbers only.

export type CostProvider = "anthropic" | "azure";
export const COST_PROVIDERS: readonly CostProvider[] = ["anthropic", "azure"];

// More than this share between the provider's figure and ours is a difference.
export const DIFF_SHARE = 0.15;
// Days below this (either side) are too small to compare: 50 cents.
export const MIN_COMPARABLE_MICRO_USD = 500_000;
// Cost the provider shows on a day we logged nothing for: anything above 10 cents.
export const UNLOGGED_MIN_MICRO_USD = 100_000;

export type DayStatus = "ok" | "differs" | "unlogged" | "small" | "no_data" | "currency";

export type DayCost = {
  day: string; // YYYY-MM-DD, UTC
  // What the provider charged, in USD micro-dollars. Null when it had no figure
  // for the day (not ready yet) or its currency can't be converted.
  actualMicroUsd: number | null;
  loggedMicroUsd: number;
  // The provider's own figure when it isn't in USD (Azure may bill in SEK).
  foreign?: { amount: number; currency: string } | null;
};

export type DayCheck = DayCost & { status: DayStatus; diffPct: number | null };

/** How one day's provider figure compares with our log. */
export function compareDay(d: DayCost): DayCheck {
  if (d.actualMicroUsd === null) {
    // A foreign-currency cost on a day we logged nothing is still cost we
    // don't know about.
    if (d.foreign && d.foreign.amount > 0 && d.loggedMicroUsd === 0) return { ...d, status: "unlogged", diffPct: null };
    return { ...d, status: d.foreign ? "currency" : "no_data", diffPct: null };
  }
  const actual = d.actualMicroUsd;
  const logged = d.loggedMicroUsd;
  if (logged === 0) {
    return { ...d, status: actual > UNLOGGED_MIN_MICRO_USD ? "unlogged" : "small", diffPct: null };
  }
  const diffPct = Math.round(((actual - logged) / logged) * 100);
  if (Math.max(actual, logged) < MIN_COMPARABLE_MICRO_USD) return { ...d, status: "small", diffPct };
  return { ...d, status: Math.abs(actual - logged) > logged * DIFF_SHARE ? "differs" : "ok", diffPct };
}

/** Days in the UTC month `now` is in. */
export function daysInMonth(now: Date): number {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
}

/**
 * The period's spend at its end, if it goes on as it has. From our own log so
 * far (the providers lag a day), raised — never lowered — by how much more the
 * provider has charged than we logged on the days both have figures for, so a
 * log that runs low doesn't make the forecast run low too. The period is the
 * calendar month unless one is given: Claude's cap counts per credit period
 * (#738, lib/aiSitePeriod.ts).
 */
export function forecastMonthEnd(input: {
  now: Date;
  loggedMonthMicroUsd: number;
  checks: DayCheck[];
  period?: { start: Date; end: Date };
}): { forecastMicroUsd: number; factor: number } {
  const { now } = input;
  const start = input.period?.start.getTime() ?? Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const end = input.period?.end.getTime() ?? Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  const elapsedDays = Math.max((now.getTime() - start) / 86_400_000, 1);
  const totalDays = (end - start) / 86_400_000;
  // Whole UTC days that begin inside the period (a day the period starts in
  // the middle of is left out of the comparison, not the spend).
  const firstDay = new Date(Math.ceil(start / 86_400_000) * 86_400_000).toISOString().slice(0, 10);
  const endDay = new Date(end).toISOString().slice(0, 10);
  let actual = 0;
  let logged = 0;
  for (const c of input.checks) {
    if (c.day < firstDay || c.day >= endDay || c.actualMicroUsd === null) continue;
    actual += c.actualMicroUsd;
    logged += c.loggedMicroUsd;
  }
  const factor = logged > 0 ? Math.max(1, actual / logged) : 1;
  // Cost the provider shows that we never logged is added as it stands.
  const unloggedExtra = logged === 0 ? actual : 0;
  const projected = ((input.loggedMonthMicroUsd * factor + unloggedExtra) / elapsedDays) * totalDays;
  return { forecastMicroUsd: Math.round(projected), factor: Math.round(factor * 100) / 100 };
}

export type CostAlertKind = "forecast_over_cap" | "differs" | "unlogged" | "fetch_failed";

export type CostAlert = {
  kind: CostAlertKind;
  provider: CostProvider;
  day?: string;
  // Danger: worth an action now, not just a look.
  danger: boolean;
  // Stable across runs, so the same alert isn't sent twice.
  key: string;
  text: string;
};

export type CostWatchActionKey = "background-brake" | "azure-off";
export type SuggestedAction = { key: CostWatchActionKey; text: string };

// The flag each action switches ON. Both are stops: on = stop, no row = off.
export const COST_WATCH_ACTION_FLAG = {
  "background-brake": "ai-background-stop",
  "azure-off": "ai-azure-stop",
} as const satisfies Record<CostWatchActionKey, string>;

export type ProviderSetup = { configured: true } | { configured: false; missing: string[] };

export type ProviderInput = {
  provider: CostProvider;
  // The cap's period, when it isn't the calendar month (Claude's credit, #738).
  period?: { start: Date; end: Date };
  setup: ProviderSetup;
  // Set when the provider was asked and didn't answer.
  fetchError?: string | null;
  checks: DayCheck[];
  loggedMonthMicroUsd: number;
  capMicroUsd: number | null;
};

export type ProviderResult = ProviderInput & { forecastMicroUsd: number; factor: number; overCap: boolean };

export type CostWatchResult = {
  ranAt: string;
  providers: ProviderResult[];
  alerts: CostAlert[];
  // What the watch is to do: each switches a stop on (it isn't on yet).
  suggestions: SuggestedAction[];
  // What it did (#736). Missing on runs from before the watch acted itself.
  actionsTaken?: CostWatchActionKey[];
  // Actions it tried but couldn't do; a person has to.
  actionsFailed?: CostWatchActionKey[];
};

const NAME: Record<CostProvider, string> = { anthropic: "Claude API", azure: "Azure" };

export const usd = (micro: number) => `${(micro / 1_000_000).toFixed(2)} USD`;

/** The whole assessment: forecasts, alerts and what to suggest. */
export function assessCostWatch(input: { now: Date; providers: ProviderInput[]; brakeOn: boolean; azureStopped?: boolean }): CostWatchResult {
  const month = input.now.toISOString().slice(0, 7);
  const alerts: CostAlert[] = [];
  const providers: ProviderResult[] = input.providers.map((p) => {
    const { forecastMicroUsd, factor } = forecastMonthEnd({ now: input.now, loggedMonthMicroUsd: p.loggedMonthMicroUsd, checks: p.checks, period: p.period });
    const overCap = p.capMicroUsd !== null && forecastMicroUsd > p.capMicroUsd;
    const name = NAME[p.provider];
    if (p.setup.configured && p.fetchError) {
      alerts.push({ kind: "fetch_failed", provider: p.provider, danger: false, key: `${p.provider}:fetch:${input.now.toISOString().slice(0, 10)}`, text: `${name}: kunde inte hämta leverantörens kostnad (${p.fetchError}).` });
    }
    if (overCap && p.capMicroUsd !== null) {
      alerts.push({
        kind: "forecast_over_cap",
        provider: p.provider,
        danger: true,
        key: `${p.provider}:forecast:${month}`,
        text: `${name}: prognosen för månaden är ${usd(forecastMicroUsd)}, över taket ${usd(p.capMicroUsd)}.`,
      });
    }
    for (const c of p.checks) {
      if (c.status === "unlogged") {
        const amount = c.actualMicroUsd !== null ? usd(c.actualMicroUsd) : `${c.foreign?.amount.toFixed(2)} ${c.foreign?.currency}`;
        alerts.push({ kind: "unlogged", provider: p.provider, day: c.day, danger: true, key: `${p.provider}:unlogged:${c.day}`, text: `${name} ${c.day}: leverantören visar ${amount} som vi inte har loggat.` });
      } else if (c.status === "differs" && c.actualMicroUsd !== null) {
        // Only a provider figure above ours costs money we didn't count; one
        // below ours is still worth a look, but not a danger.
        const higher = c.actualMicroUsd > c.loggedMicroUsd;
        alerts.push({
          kind: "differs",
          provider: p.provider,
          day: c.day,
          danger: higher && p.provider === "azure",
          key: `${p.provider}:differs:${c.day}`,
          text: `${name} ${c.day}: leverantören ${usd(c.actualMicroUsd)}, vår logg ${usd(c.loggedMicroUsd)} (${c.diffPct! > 0 ? "+" : ""}${c.diffPct} %).`,
        });
      }
    }
    return { ...p, forecastMicroUsd, factor, overCap };
  });

  const suggestions: SuggestedAction[] = [];
  const danger = (provider: CostProvider) => alerts.some((a) => a.provider === provider && a.danger);
  if (danger("azure") && !input.azureStopped) {
    suggestions.push({
      key: "azure-off",
      text: "Stoppa Azure (flaggan ai-azure-stop): alla anrop går till Claude. Kostnad i Azure som inte kommer från våra anrop stoppas inte av flaggan; ta då bort driftsättningen (docs/azure/stop-deployment.ps1).",
    });
  }
  if (danger("anthropic") && !input.brakeOn) {
    suggestions.push({
      key: "background-brake",
      text: "Nödbromsen för bakgrunds-AI (flaggan ai-background-stop): bakgrundsjobben och agenterna stannar, det människor själva trycker på fungerar.",
    });
  }
  return { ranAt: input.now.toISOString(), providers, alerts, suggestions };
}

/** Alerts not already sent: those whose key the previous run didn't have. */
export function newAlerts(alerts: CostAlert[], sentKeys: ReadonlySet<string>): CostAlert[] {
  return alerts.filter((a) => !sentKeys.has(a.key));
}

/**
 * The flags the watch switches on, from its suggestions. Only ever ON: the
 * watch never lifts a stop, a site admin does.
 */
export function flagsToSwitchOn(suggestions: SuggestedAction[]): { key: CostWatchActionKey; flag: (typeof COST_WATCH_ACTION_FLAG)[CostWatchActionKey]; state: "ON" }[] {
  return suggestions.map((s) => ({ key: s.key, flag: COST_WATCH_ACTION_FLAG[s.key], state: "ON" as const }));
}

const UNDO = "Slå av den under /site-admin/feature-flags när kostnaden är förstådd.";

/** The notification to the site admins, or null when there's nothing new or done. */
export function alertNotification(
  fresh: CostAlert[],
  suggestions: SuggestedAction[],
  done: { taken: CostWatchActionKey[]; failed: CostWatchActionKey[] } = { taken: [], failed: [] },
): { title: string; body: string } | null {
  if (!fresh.length && !done.taken.length && !done.failed.length) return null;
  const danger = fresh.some((a) => a.danger) || done.taken.length > 0 || done.failed.length > 0;
  const title = done.taken.length
    ? "Analytikern har stoppat AI-kostnad"
    : danger
      ? "Analytikern: AI-kostnaden behöver en titt nu"
      : "Analytikern: AI-kostnaden avviker";
  const lines = fresh.map((a) => `• ${a.text}`);
  const text = (k: CostWatchActionKey) => suggestions.find((s) => s.key === k)?.text ?? COST_WATCH_ACTION_FLAG[k];
  if (done.taken.length) {
    lines.push("", "Vakten har slagit på:", ...done.taken.map((k) => `• ${text(k)}`), UNDO);
  }
  if (done.failed.length) {
    lines.push("", "Vakten kunde inte slå på detta, gör det själv under /site-admin/feature-flags:", ...done.failed.map((k) => `• ${text(k)}`));
  }
  return { title, body: lines.join("\n") };
}

// ─── The providers' answers ─────────────────────────────────────────────────

const dayOf = (iso: string) => iso.slice(0, 10);

/**
 * Anthropic's cost report (GET /v1/organizations/cost_report): buckets with
 * results whose `amount` is a decimal string in cents, currency USD. Returns
 * micro-dollars per UTC day. Only days that have a bucket are present.
 */
export function parseAnthropicCostReport(pages: unknown[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const page of pages) {
    const data = (page as { data?: unknown })?.data;
    if (!Array.isArray(data)) throw new Error("cost report without data");
    for (const bucket of data as { starting_at?: string; results?: { amount?: string; currency?: string }[] }[]) {
      if (typeof bucket.starting_at !== "string") continue;
      const day = dayOf(bucket.starting_at);
      let micro = out.get(day) ?? 0;
      for (const r of bucket.results ?? []) {
        if (r.currency && r.currency !== "USD") throw new Error(`cost report in ${r.currency}`);
        const cents = Number(r.amount);
        if (Number.isFinite(cents)) micro += cents * 10_000;
      }
      out.set(day, Math.round(micro));
    }
  }
  return out;
}

/**
 * Azure Cost Management's Query Usage answer: properties.columns name the
 * positions in each of properties.rows. Daily rows carry UsageDate as a number
 * (20261214), the cost (PreTaxCost or Cost) and Currency. Sums per day, per
 * currency.
 */
export function parseAzureQuery(pages: unknown[]): Map<string, { amount: number; currency: string }> {
  const out = new Map<string, { amount: number; currency: string }>();
  for (const page of pages) {
    const props = (page as { properties?: { columns?: { name: string }[]; rows?: unknown[][] } })?.properties;
    if (!props || !Array.isArray(props.columns) || !Array.isArray(props.rows)) throw new Error("query answer without columns/rows");
    const col = (names: string[]) => props.columns!.findIndex((c) => names.some((n) => n.toLowerCase() === c.name.toLowerCase()));
    const iCost = col(["PreTaxCost", "Cost", "CostUSD", "totalCost"]);
    const iDate = col(["UsageDate"]);
    const iCur = col(["Currency"]);
    if (iCost < 0 || iDate < 0) throw new Error("query answer without cost or UsageDate column");
    for (const row of props.rows) {
      const raw = String(row[iDate]);
      if (!/^\d{8}$/.test(raw)) continue;
      const day = `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
      const amount = Number(row[iCost]) || 0;
      const currency = iCur >= 0 ? String(row[iCur]) : "USD";
      const prev = out.get(day);
      if (prev && prev.currency !== currency) throw new Error(`mixed currencies on ${day}`);
      out.set(day, { amount: (prev?.amount ?? 0) + amount, currency });
    }
  }
  return out;
}

/** Days from `from` up to, not including, `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t < Date.parse(`${to}T00:00:00Z`); t += 86_400_000) days.push(new Date(t).toISOString().slice(0, 10));
  return days;
}

/**
 * The window the watch checks: the UTC month so far and at least the last
 * seven days (so the first days of a month still see the end of the last),
 * up to and including yesterday. Today is never complete at the provider.
 */
export function watchWindow(now: Date): { from: string; to: string } {
  const today = now.toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;
  const weekAgo = new Date(Date.parse(`${today}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10);
  return { from: weekAgo < monthStart ? weekAgo : monthStart, to: today };
}

/** Builds the day checks for a window from the provider's and our figures. */
export function buildChecks(input: {
  days: string[];
  actual: Map<string, number> | Map<string, { amount: number; currency: string }> | null;
  logged: Map<string, number>;
  usdPerUnit?: number | null;
}): DayCheck[] {
  return input.days.map((day) => {
    const loggedMicroUsd = input.logged.get(day) ?? 0;
    const a = input.actual?.get(day);
    if (a === undefined) return compareDay({ day, actualMicroUsd: null, loggedMicroUsd });
    if (typeof a === "number") return compareDay({ day, actualMicroUsd: a, loggedMicroUsd });
    if (a.currency === "USD") return compareDay({ day, actualMicroUsd: Math.round(a.amount * 1_000_000), loggedMicroUsd });
    if (input.usdPerUnit) return compareDay({ day, actualMicroUsd: Math.round(a.amount * input.usdPerUnit * 1_000_000), loggedMicroUsd, foreign: a });
    return compareDay({ day, actualMicroUsd: null, loggedMicroUsd, foreign: a });
  });
}
