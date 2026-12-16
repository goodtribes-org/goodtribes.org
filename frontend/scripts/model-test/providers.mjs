// Model test providers (#740): Claude through the Anthropic SDK, and Azure's
// own models (paid from Microsoft's nonprofit credit) through the same
// translation the site uses (lib/aiAzureFormat.ts). Shared by the model-test
// scripts. Never prints a key; an error carries the HTTP status only.
//
// A model is named in MODELS as
//   claude-haiku-5-5                  Claude, list price from lib/aiModels.ts
//   azure:<deployment>@<in>/<out>     an Azure deployment, USD per million
//                                     input/output tokens, e.g. azure:gpt-mini@0.4/1.6
// An Azure model must carry its price: the cost cap can't hold without it.

import fs from "fs";

/** One MODELS entry, or a thrown error that says what's wrong. */
export function parseModelSpec(spec) {
  const s = String(spec).trim();
  if (!s.startsWith("azure:")) return { id: s, provider: "anthropic" };
  const m = s.match(/^azure:([A-Za-z0-9._-]+)@(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
  if (!m) throw new Error(`"${s}": an Azure model is azure:<deployment>@<input USD/M>/<output USD/M>, e.g. azure:gpt-mini@0.4/1.6`);
  const price = { input: Number(m[2]), output: Number(m[3]) };
  if (!(price.input > 0 && price.output > 0)) throw new Error(`"${s}": the price must be above 0`);
  return { id: `azure:${m[1]}`, provider: "azure", deployment: m[1], price };
}

/** Micro-dollars for an Azure answer: tokens × USD per million = micro-dollars. */
export function azureCostMicroUsd(usage, price) {
  return Math.round((usage?.input_tokens ?? 0) * price.input + (usage?.output_tokens ?? 0) * price.output);
}

/** A setting from the environment, or from frontend/.env.local. */
export function readSetting(fe, name) {
  if (process.env[name]) return process.env[name];
  const file = fe + "/.env.local";
  if (!fs.existsSync(file)) return undefined;
  const re = new RegExp(`^${name}=["']?([^"'\\n]+)`, "m");
  return fs.readFileSync(file, "utf8").match(re)?.[1];
}

/**
 * A messages.create for an Azure deployment: Claude-shaped params in, a
 * Claude-shaped Message out. fmt is lib/aiAzureFormat.ts.
 */
export function azureCaller({ endpoint, apiKey, fmt, timeoutMs = 600_000 }) {
  if (!endpoint || !/^https?:\/\//.test(endpoint)) throw new Error("AZURE_AI_ENDPOINT is missing or not a URL");
  if (!apiKey) throw new Error("AZURE_AI_API_KEY is missing");
  const base = endpoint.replace(/\/+$/, "");
  return async function create(params, deployment) {
    const body = forDeployment(fmt.toChatRequest(params, deployment), deployment);
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", "api-key": apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      const err = new Error(`Azure HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return fmt.fromChatResponse(await res.json(), deployment);
  };
}

/**
 * Open models on Azure (Mistral, Llama, Phi …) take an older chat body than
 * OpenAI's: `max_tokens`, not `max_completion_tokens` (422 "extra_forbidden"),
 * and `tool_choice` only as a string (422 on the object form). With exactly
 * one tool, "required" forces that tool, which is what the object form says.
 * OpenAI deployments (gpt-*, o*) are left as they are.
 */
export function forDeployment(body, deployment) {
  if (/^(gpt|o\d)/i.test(deployment)) return body;
  const out = { ...body };
  if ("max_completion_tokens" in out) {
    out.max_tokens = out.max_completion_tokens;
    delete out.max_completion_tokens;
  }
  if (out.tool_choice && typeof out.tool_choice === "object") {
    if ((out.tools ?? []).length !== 1) throw new Error(`${deployment}: a forced tool needs exactly one tool for an open model`);
    out.tool_choice = "required";
  }
  return out;
}

/**
 * A cap for one run, in micro-dollars. take() before a call says whether it
 * may start; add() after it counts what it cost. Calls already started may
 * finish, so a run can overshoot by what is in flight.
 */
export function budget(maxUsd) {
  const max = Math.round(maxUsd * 1_000_000);
  let spent = 0;
  return {
    take: () => spent < max,
    add: (micro) => {
      spent += micro;
    },
    get spentMicroUsd() {
      return spent;
    },
    maxMicroUsd: max,
  };
}

/**
 * A rough cost of a run before it starts: every call taken as `inTokens` in
 * and `outTokens` out, priced per model. priceOf(spec) gives USD per million.
 */
export function estimateRun({ specs, calls, priceOf, inTokens = 3000, outTokens = 2000 }) {
  const perModel = specs.map((s) => {
    const p = priceOf(s);
    const micro = calls * (inTokens * p.input + outTokens * p.output);
    return { id: s.id, calls, usd: micro / 1_000_000 };
  });
  return { perModel, usd: perModel.reduce((t, m) => t + m.usd, 0) };
}
