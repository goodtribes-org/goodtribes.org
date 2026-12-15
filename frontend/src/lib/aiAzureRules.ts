// The rules for when a call may go to Azure (#732). Pure: no I/O, tested in
// __tests__/aiAzure.test.ts.
//
// Azure's Microsoft-billed models (GPT, Mistral …) are paid from Microsoft's
// nonprofit credit: 2 000 USD, 2026-12-15 to 2027-12-15. The billing account
// has Niklas's own card on it and Azure has no spending limit for this kind of
// account, so whatever the credit doesn't cover lands on his card. Niklas,
// 2026-12-15: nothing may be charged to it. So there are three layers, and
// the first two live here:
//
//   1. Our own caps: a monthly cap and a cap for the whole credit period,
//      counted from the AiCall log, and never before or after the credit's
//      dates.
//   2. The deployment's TPM quota, set in Azure: the deployment's tokens per
//      minute must be given here, and Azure is used only if spending the whole
//      quota every minute of a month would still fit under the monthly cap.
//      That holds even if layer 1 had a bug, because Azure itself refuses
//      anything above the quota.
//   3. A budget with an automatic shutdown in Azure (docs/azure/).
//
// Nothing is used until every variable below is set and AZURE_AI_TASKS names
// at least one task: until then every call goes to Claude, as before.

export type AzureConfig = {
  endpoint: string;
  apiKey: string;
  deployment: string;
  // $ per million tokens (= micro-dollars per token), from Azure's price list.
  price: { input: number; output: number };
  tpm: number;
  monthlyCapMicroUsd: number;
  creditMicroUsd: number;
  creditStarts: Date;
  creditEnds: Date;
  tasks: ReadonlySet<string>;
};

export type AzureConfigResult = { ok: true; config: AzureConfig } | { ok: false; reason: string };

export const AZURE_DEFAULTS = {
  monthlyBudgetUsd: 150,
  creditUsd: 2000,
  creditStarts: "2026-12-15",
  creditEnds: "2027-12-15",
} as const;

// Stop at 95 % of the month's cap (a running fill may finish, as with the
// site's cap) and at 90 % of the credit, so rounding and Azure's own
// reckoning never reach the card.
export const AZURE_MONTH_STOP_AT = 0.95;
export const AZURE_CREDIT_STOP_AT = 0.9;

// The most minutes a month can have.
const MINUTES_PER_MONTH = 31 * 24 * 60;

const positive = (v: string | undefined): number | null => {
  const n = Number(v);
  return v !== undefined && v.trim() !== "" && Number.isFinite(n) && n > 0 ? n : null;
};

const date = (v: string | undefined, fallback: string): Date | null => {
  const d = new Date(`${(v?.trim() || fallback)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Reads the Azure settings. knownTasks: the task registry's keys; unknown names are refused. */
export function parseAzureConfig(env: Record<string, string | undefined>, knownTasks: readonly string[]): AzureConfigResult {
  const tasks = (env.AZURE_AI_TASKS ?? "").split(",").map((t) => t.trim()).filter(Boolean);
  if (!tasks.length) return { ok: false, reason: "no tasks in AZURE_AI_TASKS" };
  const unknown = tasks.filter((t) => !knownTasks.includes(t));
  if (unknown.length) return { ok: false, reason: `unknown tasks in AZURE_AI_TASKS: ${unknown.join(", ")}` };

  const endpoint = env.AZURE_AI_ENDPOINT?.trim().replace(/\/+$/, "");
  if (!endpoint || !/^https:\/\//.test(endpoint)) return { ok: false, reason: "AZURE_AI_ENDPOINT must be an https address" };
  const apiKey = env.AZURE_AI_API_KEY?.trim();
  if (!apiKey) return { ok: false, reason: "AZURE_AI_API_KEY is not set" };
  const deployment = env.AZURE_AI_DEPLOYMENT?.trim();
  if (!deployment) return { ok: false, reason: "AZURE_AI_DEPLOYMENT is not set" };

  // No guessed prices: a wrong price would make every cap below meaningless.
  const input = positive(env.AZURE_AI_PRICE_INPUT_USD);
  const output = positive(env.AZURE_AI_PRICE_OUTPUT_USD);
  if (input === null || output === null) return { ok: false, reason: "AZURE_AI_PRICE_INPUT_USD and AZURE_AI_PRICE_OUTPUT_USD must be set ($ per million tokens)" };
  const tpm = positive(env.AZURE_AI_TPM);
  if (tpm === null) return { ok: false, reason: "AZURE_AI_TPM must be the deployment's tokens-per-minute quota" };

  const monthly = positive(env.AZURE_AI_MONTHLY_BUDGET_USD) ?? AZURE_DEFAULTS.monthlyBudgetUsd;
  const credit = positive(env.AZURE_AI_CREDIT_USD) ?? AZURE_DEFAULTS.creditUsd;
  const creditStarts = date(env.AZURE_AI_CREDIT_STARTS, AZURE_DEFAULTS.creditStarts);
  const creditEnds = date(env.AZURE_AI_CREDIT_ENDS, AZURE_DEFAULTS.creditEnds);
  if (!creditStarts || !creditEnds || creditEnds <= creditStarts) return { ok: false, reason: "AZURE_AI_CREDIT_STARTS/ENDS are not valid dates (YYYY-MM-DD)" };

  return {
    ok: true,
    config: {
      endpoint,
      apiKey,
      deployment,
      price: { input, output },
      tpm,
      monthlyCapMicroUsd: Math.round(monthly * 1_000_000),
      creditMicroUsd: Math.round(credit * 1_000_000),
      creditStarts,
      creditEnds,
      tasks: new Set(tasks),
    },
  };
}

/**
 * The most a month could cost if every token of the TPM quota were spent every
 * minute, all of it at the dearer of the two prices. Layer 2's guarantee.
 */
export function worstCaseMonthlyMicroUsd(tpm: number, price: { input: number; output: number }): number {
  return Math.ceil(tpm * MINUTES_PER_MONTH * Math.max(price.input, price.output));
}

/** The highest TPM quota that keeps the worst case under the monthly cap. */
export function maxSafeTpm(monthlyCapMicroUsd: number, price: { input: number; output: number }): number {
  return Math.floor(monthlyCapMicroUsd / (MINUTES_PER_MONTH * Math.max(price.input, price.output)));
}

export type AzureBlockReason = "credit_not_started" | "credit_ended" | "tpm_too_high" | "month_cap" | "credit_cap";

/** Why Azure may not be used right now, or null when it may. */
export function azureBlockReason(input: { config: AzureConfig; now: Date; monthSpendMicroUsd: number; periodSpendMicroUsd: number }): AzureBlockReason | null {
  const { config, now } = input;
  if (now < config.creditStarts) return "credit_not_started";
  if (now >= config.creditEnds) return "credit_ended";
  if (worstCaseMonthlyMicroUsd(config.tpm, config.price) > config.monthlyCapMicroUsd) return "tpm_too_high";
  if (input.monthSpendMicroUsd >= config.monthlyCapMicroUsd * AZURE_MONTH_STOP_AT) return "month_cap";
  if (input.periodSpendMicroUsd >= config.creditMicroUsd * AZURE_CREDIT_STOP_AT) return "credit_cap";
  return null;
}

/**
 * An Azure model's price, $ per million tokens, from the environment. Null
 * when it isn't set: the caller then charges the dearest price it knows.
 */
export function azurePrice(env: Record<string, string | undefined>): { input: number; output: number } | null {
  const input = positive(env.AZURE_AI_PRICE_INPUT_USD);
  const output = positive(env.AZURE_AI_PRICE_OUTPUT_USD);
  return input === null || output === null ? null : { input, output };
}

/** The start of the UTC month `now` is in. */
export function azureMonthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** Errors worth a pause before Azure is tried again: its quota (429) or an outage. */
export function isAzureBackoffStatus(status: number): boolean {
  return status === 429 || status >= 500;
}
