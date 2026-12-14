// Measures the market scan's web search variants (#729): cost, time and how
// many findings pass the app's own source check, per invented project.
//
//   PROJECTS=a,b node scripts/market-scan-variants.mjs <outDir>   (from frontend/)
//
// The call is the app's (researchMarket in lib/ideaFill.ts) with the tool
// swapped. Uses ANTHROPIC_API_KEY, or the one in frontend/.env.local.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const FE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(FE + "/package.json");
const { createJiti } = require("jiti");
const jiti = createJiti(import.meta.url, { alias: { "@": FE + "/src" }, jsx: true });
const Anthropic = (await import(require.resolve("@anthropic-ai/sdk"))).default;
const { MARKET_SCAN_SYSTEM_PROMPT, MARKET_SCAN_TOOL } = await jiti.import(FE + "/src/lib/prompts/ideaFill.ts");
const { searchResultUrls, coerceMarketScan } = await jiti.import(FE + "/src/lib/ideaFill.ts");
const { costMicroUsd } = await jiti.import(FE + "/src/lib/aiCost.ts");
const { wrapUntrusted, UNTRUSTED_CONTENT_RULE } = await jiti.import(FE + "/src/lib/untrusted.ts");

const outDir = path.resolve(process.argv[2]);
fs.mkdirSync(outDir, { recursive: true });
const apiKey = process.env.ANTHROPIC_API_KEY || fs.readFileSync(FE + "/.env.local", "utf8").match(/^ANTHROPIC_API_KEY=["']?([^"'\n]+)/m)?.[1];
const client = new Anthropic({ apiKey, maxRetries: 2, timeout: 300_000 });
const MODEL = "claude-sonnet-5-5";
const only = process.env.PROJECTS?.split(",");
const projects = JSON.parse(fs.readFileSync(FE + "/scripts/model-test/projects-25.json", "utf8")).filter((p) => !only || only.includes(p.id));

const VARIANTS = {
  "basic-3": { type: "web_search_20250305", name: "web_search", max_uses: 3 },
  "basic-2": { type: "web_search_20250305", name: "web_search", max_uses: 2 },
  "filter-3": { type: "web_search_20260318", name: "web_search", max_uses: 3 },
};

async function run(p, variant) {
  const tools = [VARIANTS[variant], MARKET_SCAN_TOOL];
  const messages = [{ role: "user", content: wrapUntrusted("projektets material", `Drömsamtalet:\n${p.transcript}`) }];
  const all = [];
  let cost = 0, inTok = 0, searches = 0, container;
  const stops = [];
  const started = Date.now();
  try {
    for (let i = 0; i < 4; i++) {
      const res = await client.messages.create({ model: MODEL, max_tokens: Number(process.env.MAX_TOKENS ?? 4000), system: `${MARKET_SCAN_SYSTEM_PROMPT}\n\n${UNTRUSTED_CONTENT_RULE}`, tools, messages, ...(container ? { container } : {}) });
      cost += costMicroUsd(MODEL, res.usage);
      inTok += res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0);
      searches += res.usage.server_tool_use?.web_search_requests ?? 0;
      container = res.container?.id ?? container;
      all.push(...res.content);
      stops.push(res.stop_reason);
      const report = res.content.find((b) => b.type === "tool_use" && b.name === MARKET_SCAN_TOOL.name);
      if (report) {
        const raw = Array.isArray(report.input?.entries) ? report.input.entries.length : 0;
        const kept = coerceMarketScan(report.input, searchResultUrls(all)).length;
        return { project: p.id, variant, ms: Date.now() - started, cost, inTok, searches, raw, kept, rounds: i + 1, stops, outTok: undefined, input: report.input };
      }
      if (res.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: res.content });
    }
    return { project: p.id, variant, ms: Date.now() - started, cost, inTok, searches, raw: 0, kept: 0, error: "ingen rapport" };
  } catch (e) {
    return { project: p.id, variant, ms: Date.now() - started, cost, inTok, searches, raw: 0, kept: 0, error: `${e?.status ?? ""} ${e?.message ?? e}`.slice(0, 200) };
  }
}

const variantNames = (process.env.VARIANTS?.split(",") ?? Object.keys(VARIANTS)).filter((v) => VARIANTS[v]);
const jobs = projects.flatMap((p) => variantNames.map((v) => ({ p, v })));
const results = [];
let next = 0;
await Promise.all(Array.from({ length: Number(process.env.CONCURRENCY ?? 3) }, async () => {
  while (next < jobs.length) {
    const { p, v } = jobs[next++];
    const r = await run(p, v);
    results.push(r);
    console.log(r.project, r.variant, (r.stops||[]).join("+"), `${(r.ms / 1000).toFixed(0)}s`, `${(r.cost / 10_000).toFixed(1)} kr`, `in ${r.inTok}`, `sök ${r.searches}`, `fynd ${r.kept}/${r.raw}`, r.error ?? "");
  }
}));
fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
let md = `# Omvärldsbevakningens webbsökning, tre varianter (${new Date().toISOString().slice(0, 10)})\n\n${projects.length} påhittade projekt, ${MODEL}. Krediter (100 = $1), sekunder, tokens in, sökningar, och fynd som klarar appens källkontroll av alla fynd modellen rapporterade.\n\n| Variant | Krediter | Sekunder | Tokens in | Sökningar | Godkända fynd | Rapporterade | Fel |\n|---|---|---|---|---|---|---|---|\n`;
for (const v of Object.keys(VARIANTS)) {
  const rs = results.filter((r) => r.variant === v);
  const avg = (f) => (rs.reduce((s, r) => s + f(r), 0) / Math.max(1, rs.length));
  md += `| ${v} | ${(avg((r) => r.cost) / 10_000).toFixed(1)} | ${(avg((r) => r.ms) / 1000).toFixed(0)} | ${Math.round(avg((r) => r.inTok))} | ${avg((r) => r.searches).toFixed(1)} | ${avg((r) => r.kept).toFixed(1)} | ${avg((r) => r.raw).toFixed(1)} | ${rs.filter((r) => r.error).length} |\n`;
}
fs.writeFileSync(path.join(outDir, "summary.md"), md);
console.log(md);
// The app modules keep a Redis connection open; end the run explicitly.
process.exit(0);
