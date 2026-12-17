// Model test (AI-motorns plan steg 11, #522): seven of the Idé phase's tasks,
// with our real prompts, on the three model tiers, for invented projects.
//
//   node scripts/model-test.mjs [outDir]       (from frontend/)
//   MODELS=claude-haiku-5-5,claude-sonnet-5-5 PROJECTS=laxhjalp node scripts/model-test.mjs
//
// Every model gets the same material: tasks 2–7 build on Sonnet's answers to
// the earlier tasks (the chain the app runs today), so a weak early answer
// can't drag a model's later answers down. Writes, in outDir:
//   results.json   every answer with cost, latency and checks
//   summary.md     cost, latency and checks per model and task
//   blinded.md     the answers as A–F per project and task, for a blind read
//   key.json       which letter is which model (keep it away from the reader)
// Uses ANTHROPIC_API_KEY, or the one in frontend/.env.local. Never prints it.
//
// Azure's models (#740), paid from Microsoft's nonprofit credit, run beside
// Claude's through the site's own translation (lib/aiAzureFormat.ts):
//   MODELS=claude-haiku-5-5,claude-sonnet-5-5,azure:gpt-mini@0.4/1.6
// with the deployment's price in USD per million input/output tokens, and
// AZURE_AI_ENDPOINT + AZURE_AI_API_KEY (environment or .env.local).
//   MAX_USD=5      the run stops starting calls at this cost (default 5)
//   DRY_RUN=1      count the calls and estimate the cost, call nothing
// Azure has no web search here and none is needed: these tasks don't use it.
//
// SUITE=simple (#742, #745): eight small tasks a person always checks (discussion
// summary, meeting suggestions, project update, task estimate, the dream
// guide's follow-up), with their prompts from src/lib/prompts/ and material
// from scripts/model-test/simple-projects.json. See simpleSuite.mjs.

import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const FE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(FE + "/package.json");
const { createJiti } = require("jiti");
const jiti = createJiti(import.meta.url, { alias: { "@": FE + "/src" } });
const load = (p) => jiti.import(FE + "/src/" + p);

const Anthropic = (await import(require.resolve("@anthropic-ai/sdk"))).default;
const { parseModelSpec, azureCostMicroUsd, readSetting, azureCaller, budget, estimateRun } = await import("./model-test/providers.mjs");
const P = await load("lib/prompts/ideaFill.ts");
const I = await load("lib/prompts/ideaInsights.ts");
const { adaptParams, modelPrice } = await load("lib/aiModels.ts");
const fmt = await load("lib/aiAzureFormat.ts");
const { costMicroUsd } = await load("lib/aiCost.ts");
const { wrapUntrusted, UNTRUSTED_CONTENT_RULE } = await load("lib/untrusted.ts");
const { namesAreGrounded } = await load("lib/grounding.ts");
const { LEAN_CANVAS_FIELDS } = await load("app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields.ts");
const { VALUE_PROPOSITION_FIELDS } = await load("app/[locale]/projects/[slug]/(workspace)/value-proposition/fields.ts");
const { IMPACT_MODEL_FIELDS } = await load("app/[locale]/projects/[slug]/(workspace)/impact-model/fields.ts");

const outDir = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "goodtribes-model-test"));
fs.mkdirSync(outDir, { recursive: true });
const BASE = "claude-sonnet-5-5"; // the chain's material comes from today's model
const SPECS = (process.env.MODELS ?? "claude-haiku-5-5,claude-sonnet-5-5,claude-opus-5-5").split(",").map(parseModelSpec);
const MODELS = SPECS.map((s) => s.id);
const specOf = (id) => SPECS.find((s) => s.id === id);
if (MODELS.length > 6) throw new Error("At most 6 models (the blind read letters them A–F)");
// SUITE=idea (default): the Idé phase's seven tasks. SUITE=simple (#742): five
// small tasks a person always checks (scripts/model-test/simpleSuite.mjs).
const SUITE = process.env.SUITE ?? "idea";
if (!["idea", "simple"].includes(SUITE)) throw new Error("SUITE must be idea or simple");
const only = process.env.PROJECTS?.split(",");
const defaultProjects = SUITE === "simple" ? "scripts/model-test/simple-projects.json" : "scripts/model-test/projects.json";
const projects = JSON.parse(fs.readFileSync(path.resolve(FE, process.env.PROJECTS_FILE ?? defaultProjects), "utf8")).filter((p) => !only || only.includes(p.id));

const IDEA_TASKS = [
  { key: "basics", label: "Grunden", system: P.BASICS_SYSTEM_PROMPT, tool: P.BASICS_TOOL },
  { key: "canvas", label: "Social Lean Canvas", system: P.LEAN_CANVAS_SYSTEM_PROMPT, tool: P.LEAN_CANVAS_TOOL },
  { key: "valueProposition", label: "Värdeerbjudandet", system: P.VALUE_PROPOSITION_SYSTEM_PROMPT, tool: P.VALUE_PROPOSITION_TOOL },
  { key: "impactModel", label: "Impactmodellen", system: P.IMPACT_MODEL_SYSTEM_PROMPT, tool: P.IMPACT_MODEL_TOOL },
  { key: "critique", label: "Kritikern", system: I.CRITIQUE_SYSTEM_PROMPT, tool: I.CRITIQUE_TOOL },
  { key: "interviewGuide", label: "Intervjuguiden", system: P.INTERVIEW_GUIDE_SYSTEM_PROMPT, tool: P.INTERVIEW_GUIDE_TOOL },
  { key: "gateBrief", label: "Idé-grindens brief", system: I.PHASE_GATE_SYSTEM_PROMPT, tool: I.PHASE_GATE_TOOL },
];
const guideQuestions = Object.fromEntries(
  Object.entries(JSON.parse(fs.readFileSync(path.join(FE, "messages/sv.json"), "utf8")).DreamGuide.questions).map(([k, v]) => [k, v.title]),
);
const TASKS = SUITE === "simple" ? await (await import("./model-test/simpleSuite.mjs")).simpleTasks({ load, wrapUntrusted, guideQuestions }) : IDEA_TASKS;

// The cost cap for this run, whatever the models (#740).
const MAX_USD = Number(process.env.MAX_USD ?? 5);
if (!(MAX_USD > 0)) throw new Error("MAX_USD must be above 0");
const cap = budget(MAX_USD);

const calls = projects.length * TASKS.length;
const estimate = estimateRun({ specs: SPECS, calls, priceOf: (s) => (s.provider === "azure" ? s.price : modelPrice(s.id)) });
console.log(`${projects.length} projekt × ${TASKS.length} uppgifter = ${calls} anrop per modell. Uppskattning (3 000 in, 2 000 ut per anrop):`);
for (const m of estimate.perModel) console.log(`  ${m.id}: ca $${m.usd.toFixed(2)}`);
console.log(`  totalt ca $${estimate.usd.toFixed(2)}, tak $${MAX_USD}`);
if (process.env.DRY_RUN === "1") process.exit(0);

const needsClaude = SPECS.some((s) => s.provider === "anthropic");
const apiKey = readSetting(FE, "ANTHROPIC_API_KEY");
if (needsClaude && !apiKey) throw new Error("No ANTHROPIC_API_KEY");
const client = needsClaude ? new Anthropic({ apiKey, maxRetries: 2, timeout: 600_000 }) : null;
const azureCreate = SPECS.some((s) => s.provider === "azure")
  ? azureCaller({ endpoint: readSetting(FE, "AZURE_AI_ENDPOINT"), apiKey: readSetting(FE, "AZURE_AI_API_KEY"), fmt })
  : null;

// ─── The material each task gets, built like the app builds it ──────────────

// The app stores a proposal's value, not its { value, basis } wrapper.
const str = (v) =>
  typeof v === "string" ? v.trim() : v == null ? "" : typeof v === "object" && "value" in v ? str(v.value) : JSON.stringify(v);
const fieldLines = (entity, row, fields) =>
  fields.filter((f) => str(row?.[f])).map((f) => `${entity}.${f} [ANTAR]: ${str(row[f])}`).join("\n");

function material(task, p, a) {
  const b = a.basics ?? {};
  const val = (x) => (x && typeof x === "object" && "value" in x ? x.value : x);
  const title = str(val(b.title));
  const ctx = `Projekt: ${title}\nSammanfattning: ${str(val(b.summary))}\nBeskrivning: ${str(val(b.description))}\n\nDrömsamtalet:\n${p.transcript}`;
  const canvasFlat = Object.entries(a.canvas ?? {}).map(([k, v]) => `leanCanvas.${k}: ${str(v)}`).join("\n");
  switch (task) {
    case "basics":
      return `Här är samtalet:\n\n${p.transcript}`;
    case "canvas":
    case "valueProposition":
      return ctx;
    case "impactModel": {
      const s = (k) => str(a.canvas?.[k]);
      const lines = [["Syfte", s("purpose")], ["Impact (kedjans slutpunkt)", s("impact")], ["Kundsegment", s("customerSegments")], ["Lösning", s("solution")]].filter(([, v]) => v);
      return lines.length ? `${ctx}\n\nSocial Lean Canvas hittills:\n${lines.map(([k, v]) => `- ${k}: ${v}`).join("\n")}` : ctx;
    }
    case "critique":
      return `Projekt: ${title}\nBeskrivning: ${str(val(b.description))}\n\nSocial Lean Canvas:\n${canvasFlat}\n\nOmvärldsbevakning:\n(inget)`;
    case "interviewGuide": {
      const assumptions = [
        fieldLines("leanCanvas", a.canvas, LEAN_CANVAS_FIELDS),
        fieldLines("valueProposition", a.valueProposition, VALUE_PROPOSITION_FIELDS),
        fieldLines("impactModel", a.impactModel, IMPACT_MODEL_FIELDS),
      ].filter(Boolean).join("\n").split("\n").slice(0, 12).map((l) => `- ${l.replace(" [ANTAR]", "")}`).join("\n");
      return `${ctx}\n\nAntaganden att testa:\n${assumptions || "inga listade."}`;
    }
    case "gateBrief":
      return [
        `Projekt: ${title} — ${str(val(b.summary))}`,
        "Antal loggade intervjuer: 0",
        `Canvasfält:\n${fieldLines("leanCanvas", a.canvas, LEAN_CANVAS_FIELDS)}\n${fieldLines("valueProposition", a.valueProposition, VALUE_PROPOSITION_FIELDS)}\n${fieldLines("impactModel", a.impactModel, IMPACT_MODEL_FIELDS)}`,
        "Ingen intervjusammanfattning finns.",
        a.critique?.points?.length ? `Kritikerns invändningar: ${a.critique.points.map((x) => x.text).join(" | ")}` : "",
        `Öppna frågor: ${(b.open_questions ?? []).join(" | ") || "inga"}`,
      ].filter(Boolean).join("\n\n");
  }
}

// ─── One call, measured ─────────────────────────────────────────────────────

// built: what the task sends — { system, tool?, max_tokens, content, material }.
// A task with a tool forces it; one without answers in text, kept as { text }.
async function call(model, t, built, p) {
  const spec = specOf(model);
  const base = {
    model,
    max_tokens: built.max_tokens,
    system: `${built.system}\n\n${UNTRUSTED_CONTENT_RULE}`,
    ...(built.tool ? { tools: [built.tool], tool_choice: { type: "tool", name: built.tool.name } } : {}),
    messages: [{ role: "user", content: built.content }],
  };
  if (!cap.take()) {
    return { input: null, ms: 0, cost: 0, skipped: true, error: "taket nått", checks: { tool: false, complete: false, grounded: false } };
  }
  const started = Date.now();
  try {
    const msg = spec.provider === "azure" ? await azureCreate(base, spec.deployment) : await client.messages.create(adaptParams(base).params);
    const tu = msg.content.find((x) => x.type === "tool_use");
    const text = msg.content.filter((x) => x.type === "text").map((x) => x.text).join("").trim();
    const input = built.tool ? (tu?.input ?? null) : text ? { text } : null;
    const cut = msg.stop_reason === "max_tokens";
    let checks;
    if (t.check) {
      const c = t.check(tu?.input ?? null, text, p, built);
      checks = { tool: c.shape, complete: c.complete && !cut, grounded: c.grounded };
    } else {
      checks = {
        tool: !!input,
        complete: !cut,
        // Kritikern's names must be in the material (the app drops the point otherwise).
        grounded: t.key !== "critique" || (input?.points ?? []).every((x) => namesAreGrounded(x?.names, built.material)),
      };
    }
    const cost = spec.provider === "azure" ? azureCostMicroUsd(msg.usage, spec.price) : costMicroUsd(model, msg.usage);
    cap.add(cost);
    return { input, ms: Date.now() - started, cost, usage: msg.usage, checks };
  } catch (e) {
    return { input: null, ms: Date.now() - started, cost: 0, error: `${e?.status ?? ""} ${e?.message ?? e}`.trim(), checks: { tool: false, complete: false, grounded: false } };
  }
}

// ─── The run ────────────────────────────────────────────────────────────────

const results = []; // { project, task, model, ...call }
const materials = {}; // "<project>/<task>" → what every model got, for the blind read
// At most CONCURRENCY projects at a time (default 3): the organisation's limit on
// concurrent requests is shared with production, so a test must leave room.
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 3);
async function eachLimited(items, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  }));
}
await eachLimited(
  projects, async (p) => {
    const answers = {}; // Sonnet's chain: the material every model gets
    for (const t of TASKS) {
      let built;
      if (t.build) built = t.build(p);
      else {
        const content = material(t.key, p, answers);
        built = { system: t.system, tool: t.tool, max_tokens: 4000, content: wrapUntrusted("projektets material", content), material: content };
      }
      materials[`${p.id}/${t.key}`] = built.material;
      const runs = await Promise.all(MODELS.map(async (m) => ({ m, r: await call(m, t, built, p) })));
      for (const { m, r } of runs) results.push({ project: p.id, task: t.key, model: m, ...r });
      answers[t.key] = runs.find((x) => x.m === BASE)?.r.input ?? runs.find((x) => x.r.input)?.r.input ?? null;
      console.log(p.id, t.key, runs.map(({ m, r }) => `${m.replace("claude-", "")}:${r.skipped ? "TAK" : r.error ? "FEL" : Math.round(r.ms / 100) / 10 + "s"}`).join(" "));
    }
  },
);
fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));

// Summary per model and task.
const credits = (micro) => (micro / 10_000).toFixed(2);
let summary = `# Modelltest ${new Date().toISOString().slice(0, 10)}\n\n${projects.length} projekt, ${MODELS.length} modeller, material från ${BASE}.\nKrediter per anrop (100 krediter = $1), sekunder per anrop, och hur många anrop som klarade kontrollerna.\n\n| Uppgift | Modell | Krediter | Sekunder | Form | Hela | Grundade | Fel |\n|---|---|---|---|---|---|---|---|\n`;
for (const t of TASKS) for (const m of MODELS) {
  const rs = results.filter((r) => r.task === t.key && r.model === m);
  const ok = (k) => `${rs.filter((r) => r.checks[k]).length}/${rs.length}`;
  const avg = (f) => rs.reduce((s, r) => s + f(r), 0) / Math.max(1, rs.length);
  summary += `| ${t.label} | ${m.replace("claude-", "")} | ${credits(avg((r) => r.cost))} | ${(avg((r) => r.ms) / 1000).toFixed(1)} | ${ok("tool")} | ${ok("complete")} | ${ok("grounded")} | ${rs.filter((r) => r.error).length} |\n`;
}
const total = results.reduce((s, r) => s + r.cost, 0);
const skipped = results.filter((r) => r.skipped).length;
summary += `\n**Totalt:** $${(total / 1e6).toFixed(3)} för ${results.length - skipped} anrop (tak $${MAX_USD}).${skipped ? ` **${skipped} anrop hoppades över när taket nåddes.**` : ""}\n\n| Modell | $ |\n|---|---|\n`;
for (const m of MODELS) summary += `| ${m.replace("claude-", "")} | ${(results.filter((r) => r.model === m).reduce((s, r) => s + r.cost, 0) / 1e6).toFixed(3)} |\n`;
fs.writeFileSync(path.join(outDir, "summary.md"), summary);

// Blinded: per project and task, the models in random order as A–F.
const key = {};
let md = `# Modelltest, blindat\n\nFör varje projekt och uppgift: vilket svar är bäst och vilket är sämst, och är något oanvändbart? Alla svar på en uppgift fick samma underlag.\n`;
for (const p of projects) {
  md += `\n---\n\n## ${p.id}\n`;
  if (p.transcript) md += `\n<details><summary>Samtalet</summary>\n\n${p.transcript.replace(/\n/g, "  \n")}\n</details>\n`;
  for (const t of TASKS) {
    const rs = results.filter((r) => r.project === p.id && r.task === t.key).sort(() => Math.random() - 0.5);
    key[`${p.id}/${t.key}`] = {};
    md += `\n### ${t.label}\n`;
    if (SUITE === "simple") md += `\n<details><summary>Underlaget</summary>\n\n\`\`\`\n${materials[`${p.id}/${t.key}`] ?? ""}\n\`\`\`\n</details>\n`;
    rs.forEach((r, i) => {
      const L = "ABCDEF"[i];
      key[`${p.id}/${t.key}`][L] = r.model;
      md += `\n**${L}**${r.error ? " (fel)" : ""}\n\`\`\`json\n${JSON.stringify(r.input, null, 2)}\n\`\`\`\n`;
    });
  }
}
fs.writeFileSync(path.join(outDir, "blinded.md"), md);
fs.writeFileSync(path.join(outDir, "key.json"), JSON.stringify(key, null, 2));
console.log(summary);
console.log("Skrev", outDir);
