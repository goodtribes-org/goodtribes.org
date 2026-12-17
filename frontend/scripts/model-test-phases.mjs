// Model test for the later phases (follow-up to steg 11, #522): the phase
// fills' tool tasks for Uppstart, Lansering, Etablera, Skala and Impact, with
// our real prompts, on the three model tiers, for the same invented projects.
//
//   node scripts/model-test-phases.mjs [outDir]          (from frontend/)
//   REPEAT=2 MODELS=claude-haiku-5-5,claude-sonnet-5-5 PHASES=uppstart node scripts/model-test-phases.mjs
//
// The material is simpler than the app's: each task gets the project's
// conversation plus Sonnet's earlier answers in the chain (Idé basics first),
// as plain lines. That is enough to compare models on the same material; it
// is not a test of the app's own material builders. Writes the same files as
// model-test.mjs (results.json, summary.md, blinded.md, key.json).
// START=three: the project starts from Drömrutan's three questions (dream,
// for whom, why; scripts/model-test/three-answers.json) instead of the
// conversation. Sonnet writes the Idé basics and the canvas from them, each
// field marked [VET] or [ANTAR] the way the app does (basis "user" = VET),
// as if the founder went through phase 1 and kept it. Phase 2 then reads
// only phase 1, the way uppstartFill's buildContext does, and gets the
// value proposition and impact model tasks too (they belong to Uppstart).
// Uses ANTHROPIC_API_KEY, or the one in frontend/.env.local. Never prints it.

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
const IDEA = await load("lib/prompts/ideaFill.ts");
const U = await load("lib/prompts/uppstartFill.ts");
const L = await load("lib/prompts/lanseringFill.ts");
const E = await load("lib/prompts/etableraFill.ts");
const S = await load("lib/prompts/skalaFill.ts");
const IM = await load("lib/prompts/impactPhaseFill.ts");
const { adaptParams } = await load("lib/aiModels.ts");
const { costMicroUsd } = await load("lib/aiCost.ts");
const { wrapUntrusted, UNTRUSTED_CONTENT_RULE } = await load("lib/untrusted.ts");

const outDir = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "goodtribes-model-test-phases"));
fs.mkdirSync(outDir, { recursive: true });
const apiKey =
  process.env.ANTHROPIC_API_KEY ||
  (fs.existsSync(FE + "/.env.local") ? fs.readFileSync(FE + "/.env.local", "utf8").match(/^ANTHROPIC_API_KEY=["']?([^"'\n]+)/m)?.[1] : undefined);
if (!apiKey) throw new Error("No ANTHROPIC_API_KEY");
const client = new Anthropic({ apiKey, maxRetries: 3, timeout: 600_000 });

const BASE = "claude-sonnet-5-5";
const MODELS = (process.env.MODELS ?? "claude-haiku-5-5,claude-sonnet-5-5,claude-opus-5-5").split(",");
const REPEAT = Number(process.env.REPEAT ?? 1);
const onlyProjects = process.env.PROJECTS?.split(",");
const onlyPhases = process.env.PHASES?.split(",");
const START = process.env.START ?? "conversation";
if (!["conversation", "three"].includes(START)) throw new Error("START must be conversation or three");
const THREE = START === "three" ? JSON.parse(fs.readFileSync(path.join(FE, "scripts/model-test/three-answers.json"), "utf8")) : null;
const projects = JSON.parse(fs.readFileSync(path.resolve(FE, process.env.PROJECTS_FILE ?? "scripts/model-test/projects.json"), "utf8")).filter((p) => !onlyProjects || onlyProjects.includes(p.id));

const T = (phase, key, label, system, tool) => ({ phase, key: `${phase}.${key}`, label: `${phase}: ${label}`, system, tool });
const ALL_TASKS = [
  T("uppstart", "hypothesis", "Hypotesen", U.HYPOTHESIS_SYSTEM_PROMPT, U.HYPOTHESIS_TOOL),
  T("uppstart", "mvp", "MVP", U.MVP_SYSTEM_PROMPT, U.MVP_TOOL),
  T("uppstart", "mvpOptions", "MVP-alternativ", U.MVP_OPTIONS_SYSTEM_PROMPT, U.MVP_OPTIONS_TOOL),
  T("uppstart", "testScript", "Testmanus", U.TEST_SCRIPT_SYSTEM_PROMPT, U.TEST_SCRIPT_TOOL),
  T("uppstart", "pilotPlan", "Pilotplan", U.PILOT_PLAN_SYSTEM_PROMPT, U.PILOT_PLAN_TOOL),
  T("lansering", "impactMetrics", "Mätetal", L.IMPACT_METRICS_SYSTEM_PROMPT, L.IMPACT_METRICS_TOOL),
  T("lansering", "launchPlan", "Lanseringsplan", L.LAUNCH_PLAN_SYSTEM_PROMPT, L.LAUNCH_PLAN_TOOL),
  T("lansering", "workflows", "Arbetssätt", L.WORKFLOWS_SYSTEM_PROMPT, L.WORKFLOWS_TOOL),
  T("lansering", "criteriaMetrics", "Kriterier", L.CRITERIA_METRICS_SYSTEM_PROMPT, L.CRITERIA_METRICS_TOOL),
  T("lansering", "planForward", "Planen framåt", L.PLAN_FORWARD_SYSTEM_PROMPT, L.PLAN_FORWARD_TOOL),
  T("etablera", "supporters", "Stödjare", E.SUPPORTERS_SYSTEM_PROMPT, E.SUPPORTERS_TOOL),
  T("etablera", "fundingPlan", "Finansieringsplan", E.FUNDING_PLAN_SYSTEM_PROMPT, E.FUNDING_PLAN_TOOL),
  T("etablera", "partnerships", "Partnerskap", E.PARTNERSHIPS_SYSTEM_PROMPT, E.PARTNERSHIPS_TOOL),
  T("etablera", "playbook", "Playbook", E.PLAYBOOK_SYSTEM_PROMPT, E.PLAYBOOK_TOOL),
  T("skala", "core", "Kärnan", S.CORE_SYSTEM_PROMPT, S.CORE_TOOL),
  T("skala", "scaleChoice", "Skalningsval", S.SCALE_CHOICE_SYSTEM_PROMPT, S.SCALE_CHOICE_TOOL),
  T("skala", "scalingPlan", "Skalningsplan", S.SCALING_PLAN_SYSTEM_PROMPT, S.SCALING_PLAN_TOOL),
  T("impact", "summary", "Impactsammanfattning", IM.IMPACT_SUMMARY_SYSTEM_PROMPT, IM.IMPACT_SUMMARY_TOOL),
  T("impact", "story", "Berättelsen", IM.STORY_SYSTEM_PROMPT, IM.TEXT_TOOL("berattelse", "Berättelsen om projektet")),
  T("impact", "lessons", "Lärdomar", IM.LESSONS_SYSTEM_PROMPT, IM.TEXT_TOOL("lardomar", "Lärdomarna")),
  T("impact", "nextStep", "Nästa steg", IM.NEXT_STEP_SYSTEM_PROMPT, IM.NEXT_STEP_TOOL),
];
const UPPSTART_DOCS = [
  T("uppstart", "valueProposition", "Värdeerbjudandet", IDEA.VALUE_PROPOSITION_SYSTEM_PROMPT, IDEA.VALUE_PROPOSITION_TOOL),
  T("uppstart", "impactModel", "Impactmodellen", IDEA.IMPACT_MODEL_SYSTEM_PROMPT, IDEA.IMPACT_MODEL_TOOL),
];
const TASKS = [...(THREE ? UPPSTART_DOCS : []), ...ALL_TASKS].filter((t) => !onlyPhases || onlyPhases.includes(t.phase));

// Sonnet's earlier answers, flattened to lines, newest last; capped so late tasks stay a fair size.
const flat = (obj, prefix) =>
  Object.entries(obj ?? {}).flatMap(([k, v]) =>
    v == null || v === "" ? [] : typeof v === "object" && !Array.isArray(v) ? flat(v, `${prefix}.${k}`) : [`${prefix}.${k}: ${Array.isArray(v) ? JSON.stringify(v) : v}`],
  );
function material(p, chain) {
  if (THREE) return threeMaterial(p, chain);
  const lines = Object.entries(chain).flatMap(([k, v]) => flat(v, k));
  const text = lines.join("\n");
  return `Drömsamtalet:\n${p.transcript}\n\nProjektets dokument hittills (märkta [ANTAR] i appen tills teamet bekräftat dem):\n${text.length > 24_000 ? text.slice(-24_000) : text}`;
}

async function call(model, t, content) {
  const { params } = adaptParams({
    model,
    max_tokens: 6000,
    system: `${t.system}\n\n${UNTRUSTED_CONTENT_RULE}`,
    tools: [t.tool],
    tool_choice: { type: "tool", name: t.tool.name },
    messages: [{ role: "user", content: wrapUntrusted("projektets material", content) }],
  });
  const started = Date.now();
  try {
    const msg = await client.messages.create(params);
    const tu = msg.content.find((x) => x.type === "tool_use");
    const input = tu?.input ?? null;
    const req = t.tool.input_schema?.required ?? [];
    const checks = {
      tool: !!input,
      complete: msg.stop_reason !== "max_tokens",
      required: !!input && req.every((k) => input[k] != null && input[k] !== "" && !(Array.isArray(input[k]) && !input[k].length)),
    };
    return { input, ms: Date.now() - started, cost: costMicroUsd(model, msg.usage), usage: msg.usage, checks };
  } catch (e) {
    return { input: null, ms: Date.now() - started, cost: 0, error: `${e?.status ?? ""} ${e?.message ?? e}`.trim(), checks: { tool: false, complete: false, required: false } };
  }
}

// START=three: the three answers as the founder gave them.
const threeText = (p) => {
  const a = THREE[p.id];
  if (!a) throw new Error(`No three answers for ${p.id}`);
  return `Vad är din dröm? ${a.dream}\nFör vem? ${a.who}\nVarför? ${a.why}`;
};
const val = (x) => (x && typeof x === "object" && "value" in x ? String(x.value ?? "").trim() : typeof x === "string" ? x.trim() : "");
const mark = (x) => (x && typeof x === "object" && x.basis === "user" ? "VET" : "ANTAR");
// Phase 1 as the app hands it to Uppstart: each field with its [VET]/[ANTAR] mark.
function phase1Text(p) {
  const { basics: b, canvas } = p.phase1;
  const lines = Object.entries(canvas ?? {}).filter(([, v]) => val(v)).map(([f, v]) => `leanCanvas.${f} [${mark(v)}]: ${val(v)}`);
  return `Projekt: ${val(b.title)} — ${val(b.summary)}\nBeskrivning: ${val(b.description)}\nAntal medlemmar i teamet nu: 1\n\nCanvas:\n${lines.join("\n")}`;
}
function threeMaterial(p, chain) {
  const later = Object.entries(chain).filter(([k]) => k !== "idea").flatMap(([k, v]) =>
    Object.entries(v ?? {}).filter(([, x]) => val(x) || (x && typeof x !== "object")).map(([f, x]) => `${k}.${f}${x && typeof x === "object" && "basis" in x ? ` [${mark(x)}]` : ""}: ${val(x) || (typeof x === "object" ? JSON.stringify(x) : x)}`),
  );
  return `${phase1Text(p)}${later.length ? `\n\nUppstart hittills:\n${later.join("\n")}` : ""}\n\nInga intervjulärdomar sammanfattade.`;
}
async function toolCall(system, tool, content) {
  const { params } = adaptParams({
    model: BASE,
    max_tokens: 4000,
    system: `${system}\n\n${UNTRUSTED_CONTENT_RULE}`,
    tools: [tool],
    tool_choice: { type: "tool", name: tool.name },
    messages: [{ role: "user", content: wrapUntrusted("projektets material", content) }],
  });
  const msg = await client.messages.create(params);
  return { input: msg.content.find((x) => x.type === "tool_use")?.input ?? {}, cost: costMicroUsd(BASE, msg.usage) };
}
// Phase 1 from the three answers: basics, then the canvas (Sonnet, like the app).
async function phase1FromThree(p) {
  const answers = threeText(p);
  const b = await toolCall(IDEA.BASICS_SYSTEM_PROMPT, IDEA.BASICS_TOOL, `Här är samtalet:\n\n${answers}`);
  const ctx = `Projekt: ${val(b.input.title)}\nSammanfattning: ${val(b.input.summary)}\nBeskrivning: ${val(b.input.description)}\n\nDrömsamtalet:\n${answers}`;
  const c = await toolCall(IDEA.LEAN_CANVAS_SYSTEM_PROMPT, IDEA.LEAN_CANVAS_TOOL, ctx);
  return { basics: b.input, canvas: c.input, cost: b.cost + c.cost };
}

// The chain starts from Idé basics (Sonnet), like a project that reached Uppstart.
async function basics(p) {
  const { params } = adaptParams({
    model: BASE,
    max_tokens: 4000,
    system: `${IDEA.BASICS_SYSTEM_PROMPT}\n\n${UNTRUSTED_CONTENT_RULE}`,
    tools: [IDEA.BASICS_TOOL],
    tool_choice: { type: "tool", name: IDEA.BASICS_TOOL.name },
    messages: [{ role: "user", content: wrapUntrusted("projektets material", `Här är samtalet:\n\n${p.transcript}`) }],
  });
  const msg = await client.messages.create(params);
  return { input: msg.content.find((x) => x.type === "tool_use")?.input ?? {}, cost: costMicroUsd(BASE, msg.usage) };
}

const results = [];
let chainCost = 0;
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
    let chain;
    if (THREE) {
      p.phase1 = await phase1FromThree(p);
      chainCost += p.phase1.cost;
      chain = { idea: p.phase1.basics };
    } else {
      const b = await basics(p);
      chainCost += b.cost;
      chain = { idea: b.input };
    }
    for (const t of TASKS) {
      const content = material(p, chain);
      const jobs = MODELS.flatMap((m) => Array.from({ length: REPEAT }, (_, i) => ({ m, i })));
      const runs = await Promise.all(jobs.map(async ({ m, i }) => ({ m, i, r: await call(m, t, content) })));
      for (const { m, i, r } of runs) results.push({ project: p.id, task: t.key, model: m, rep: i, ...r });
      chain[t.key] = runs.find((x) => x.m === BASE && x.r.input)?.r.input ?? runs.find((x) => x.r.input)?.r.input ?? null;
      console.log(p.id, t.key, runs.map(({ m, r }) => `${m.replace("claude-", "")}:${r.error ? "FEL" : Math.round(r.ms / 100) / 10 + "s"}`).join(" "));
    }
  },
);
fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
if (THREE) fs.writeFileSync(path.join(outDir, "phase1.md"), projects.map((p) => `## ${p.id}\n\n${threeText(p)}\n\n${phase1Text(p)}\n`).join("\n"));

const credits = (micro) => (micro / 10_000).toFixed(2);
let summary = `# Modelltest, senare faser ${new Date().toISOString().slice(0, 10)}\n\n${projects.length} projekt, ${MODELS.length} modeller, ${REPEAT} körningar per modell och uppgift, material från ${BASE}.\nKrediter per anrop (100 krediter = $1), sekunder per anrop, och hur många anrop som klarade kontrollerna.\n\n| Uppgift | Modell | Krediter | Sekunder | Verktyg | Hela | Obligatoriska fält | Fel |\n|---|---|---|---|---|---|---|---|\n`;
for (const t of TASKS) for (const m of MODELS) {
  const rs = results.filter((r) => r.task === t.key && r.model === m);
  const ok = (k) => `${rs.filter((r) => r.checks[k]).length}/${rs.length}`;
  const avg = (f) => rs.reduce((s, r) => s + f(r), 0) / Math.max(1, rs.length);
  summary += `| ${t.label} | ${m.replace("claude-", "")} | ${credits(avg((r) => r.cost))} | ${(avg((r) => r.ms) / 1000).toFixed(1)} | ${ok("tool")} | ${ok("complete")} | ${ok("required")} | ${rs.filter((r) => r.error).length} |\n`;
}
const total = results.reduce((s, r) => s + r.cost, 0) + chainCost;
summary += `\n**Totalt:** $${(total / 1e6).toFixed(3)} för ${results.length} anrop (plus kedjans grund $${(chainCost / 1e6).toFixed(3)}).\n\n| Modell | $ |\n|---|---|\n`;
for (const m of MODELS) summary += `| ${m.replace("claude-", "")} | ${(results.filter((r) => r.model === m).reduce((s, r) => s + r.cost, 0) / 1e6).toFixed(3)} |\n`;
fs.writeFileSync(path.join(outDir, "summary.md"), summary);

// Blinded: first run of each model per project and task, as A/B/C.
const key = {};
let md = `# Modelltest senare faser, blindat\n\nFör varje projekt och uppgift: vilket svar är bäst och vilket är sämst, och är något oanvändbart? Alla svar på en uppgift fick samma underlag.\n`;
for (const p of projects) {
  md += `\n---\n\n## ${p.id}\n`;
  if (THREE) md += `\n<details><summary>Fas 1 (underlaget)</summary>\n\n\`\`\`\n${threeText(p)}\n\n${phase1Text(p)}\n\`\`\`\n</details>\n`;
  for (const t of TASKS) {
    const rs = results.filter((r) => r.project === p.id && r.task === t.key && r.rep === 0).sort(() => Math.random() - 0.5);
    key[`${p.id}/${t.key}`] = {};
    md += `\n### ${t.label}\n`;
    rs.forEach((r, i) => {
      const letter = "ABCDE"[i];
      key[`${p.id}/${t.key}`][letter] = r.model;
      md += `\n**${letter}**${r.error ? " (fel)" : ""}\n\`\`\`json\n${JSON.stringify(r.input, null, 2)}\n\`\`\`\n`;
    });
  }
}
fs.writeFileSync(path.join(outDir, "blinded.md"), md);
fs.writeFileSync(path.join(outDir, "key.json"), JSON.stringify(key, null, 2));
console.log(summary);
console.log("Skrev", outDir);
