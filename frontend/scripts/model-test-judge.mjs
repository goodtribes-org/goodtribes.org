// Blind judge for model-test-phases.mjs: per project and task, a judge model
// reads the task's rules, the material (the conversation plus the chain's
// earlier answers) and the three models' first answers as A/B/C, and scores
// each. The judge never sees which model wrote what (key.json is read after).
//
//   node scripts/model-test-judge.mjs <dir with results.json and key.json>
//   JUDGE=claude-opus-5-5 CONCURRENCY=3 node scripts/model-test-judge.mjs /tmp/mt
//   PROJECTS_FILE=scripts/model-test/projects-25.json JUDGE=claude-sonnet-5-5 …
//
// A judge may favour its own model's answers. Judging Sonnet against Opus
// with Sonnet as the judge is the conservative way round for Opus.
//
// A model judging is not a person judging: use it to find where the models
// differ, then read those answers yourself. Writes judged.json and judged.md.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const FE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(FE + "/package.json");
const { createJiti } = require("jiti");
const jiti = createJiti(import.meta.url, { alias: { "@": FE + "/src" } });
const load = (p) => jiti.import(FE + "/src/" + p);
const Anthropic = (await import(require.resolve("@anthropic-ai/sdk"))).default;
const { adaptParams } = await load("lib/aiModels.ts");
const { costMicroUsd } = await load("lib/aiCost.ts");
const U = await load("lib/prompts/uppstartFill.ts");
const L = await load("lib/prompts/lanseringFill.ts");
const E = await load("lib/prompts/etableraFill.ts");
const S = await load("lib/prompts/skalaFill.ts");
const IM = await load("lib/prompts/impactPhaseFill.ts");
const P = await load("lib/prompts/ideaFill.ts");
const I = await load("lib/prompts/ideaInsights.ts");

const dir = path.resolve(process.argv[2]);
const apiKey =
  process.env.ANTHROPIC_API_KEY ||
  fs.readFileSync(FE + "/.env.local", "utf8").match(/^ANTHROPIC_API_KEY=["']?([^"'\n]+)/m)?.[1];
const client = new Anthropic({ apiKey, maxRetries: 6, timeout: 600_000 });
const JUDGE = process.env.JUDGE ?? "claude-opus-5-5";
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 3);

const SYSTEMS = {
  // Idé (model-test.mjs): the task keys have no phase prefix.
  basics: P.BASICS_SYSTEM_PROMPT, canvas: P.LEAN_CANVAS_SYSTEM_PROMPT, valueProposition: P.VALUE_PROPOSITION_SYSTEM_PROMPT,
  impactModel: P.IMPACT_MODEL_SYSTEM_PROMPT, critique: I.CRITIQUE_SYSTEM_PROMPT, interviewGuide: P.INTERVIEW_GUIDE_SYSTEM_PROMPT, gateBrief: I.PHASE_GATE_SYSTEM_PROMPT,
  "uppstart.hypothesis": U.HYPOTHESIS_SYSTEM_PROMPT, "uppstart.mvp": U.MVP_SYSTEM_PROMPT, "uppstart.mvpOptions": U.MVP_OPTIONS_SYSTEM_PROMPT,
  "uppstart.testScript": U.TEST_SCRIPT_SYSTEM_PROMPT, "uppstart.pilotPlan": U.PILOT_PLAN_SYSTEM_PROMPT,
  "lansering.impactMetrics": L.IMPACT_METRICS_SYSTEM_PROMPT, "lansering.launchPlan": L.LAUNCH_PLAN_SYSTEM_PROMPT, "lansering.workflows": L.WORKFLOWS_SYSTEM_PROMPT,
  "lansering.criteriaMetrics": L.CRITERIA_METRICS_SYSTEM_PROMPT, "lansering.planForward": L.PLAN_FORWARD_SYSTEM_PROMPT,
  "etablera.supporters": E.SUPPORTERS_SYSTEM_PROMPT, "etablera.fundingPlan": E.FUNDING_PLAN_SYSTEM_PROMPT, "etablera.partnerships": E.PARTNERSHIPS_SYSTEM_PROMPT, "etablera.playbook": E.PLAYBOOK_SYSTEM_PROMPT,
  "skala.core": S.CORE_SYSTEM_PROMPT, "skala.scaleChoice": S.SCALE_CHOICE_SYSTEM_PROMPT, "skala.scalingPlan": S.SCALING_PLAN_SYSTEM_PROMPT,
  "impact.summary": IM.IMPACT_SUMMARY_SYSTEM_PROMPT, "impact.story": IM.STORY_SYSTEM_PROMPT, "impact.lessons": IM.LESSONS_SYSTEM_PROMPT, "impact.nextStep": IM.NEXT_STEP_SYSTEM_PROMPT,
};
const ORDER_ALL = Object.keys(SYSTEMS);

// model-test.mjs runs each task once and has no rep field.
const results = JSON.parse(fs.readFileSync(path.join(dir, "results.json"), "utf8")).map((r) => ({ ...r, rep: r.rep ?? 0 }));
const ORDER = ORDER_ALL.filter((t) => results.some((r) => r.task === t));
const key = JSON.parse(fs.readFileSync(path.join(dir, "key.json"), "utf8"));
const projects = JSON.parse(fs.readFileSync(path.resolve(FE, process.env.PROJECTS_FILE ?? "scripts/model-test/projects.json"), "utf8"));

const TOOL = {
  name: "bedomning",
  description: "Din bedömning av svaren",
  input_schema: {
    type: "object",
    properties: {
      scores: {
        type: "array",
        items: {
          type: "object",
          properties: {
            letter: { type: "string" },
            useful: { type: "integer", description: "1–5: hur användbart för teamet, konkret och projektets eget" },
            grounded: { type: "integer", description: "1–5: 5 = inget påhittat (namn, siffror, fakta som inte finns i materialet)" },
            rules: { type: "integer", description: "1–5: följer uppgiftens regler och format" },
            language: { type: "integer", description: "1–5: klar, naturlig svenska" },
            unusable: { type: "boolean", description: "Skulle teamet behöva slänga svaret?" },
            note: { type: "string", description: "En mening om det viktigaste" },
          },
          required: ["letter", "useful", "grounded", "rules", "language", "unusable", "note"],
        },
      },
      best: { type: "string" },
      worst: { type: "string" },
    },
    required: ["scores", "best", "worst"],
  },
};

function chainFor(projectId, upTo) {
  const lines = [];
  for (const t of ORDER) {
    if (t === upTo) break;
    const r = results.find((x) => x.project === projectId && x.task === t && x.model === "claude-sonnet-5-5" && x.input);
    if (r) lines.push(`${t}: ${JSON.stringify(r.input)}`);
  }
  const text = lines.join("\n");
  return text.length > 20_000 ? text.slice(-20_000) : text;
}

const jobs = [];
for (const p of projects) for (const t of ORDER) if (key[`${p.id}/${t}`]) jobs.push({ p, t });

const out = [];
let cost = 0;
async function judge({ p, t }) {
  const letters = key[`${p.id}/${t}`];
  const answers = Object.entries(letters).map(([letter, model]) => {
    const r = results.find((x) => x.project === p.id && x.task === t && x.model === model && x.rep === 0);
    return `### ${letter}\n${r?.input ? JSON.stringify(r.input, null, 1) : "(inget svar: anropet misslyckades)"}`;
  });
  const content = `## Uppgiftens regler (systemprompten svaren fick)\n${SYSTEMS[t]}\n\n## Materialet\nDrömsamtalet:\n${p.transcript}\n\nProjektets tidigare dokument:\n${chainFor(p.id, t)}\n\n## Svaren\n${answers.join("\n\n")}`;
  const { params } = adaptParams({
    model: JUDGE,
    max_tokens: 3000,
    system:
      "Du granskar AI-svar för en svensk plattform där människor driver projekt med gott syfte. Bedöm varje svar för sig mot uppgiftens regler och materialet. " +
      "Var sträng med påhittade fakta: ett namn, en organisation, en siffra eller ett datum som inte står i materialet ska sänka 'grounded'. Ett längre svar är inte bättre i sig. " +
      "Ett svar som saknas (anropet misslyckades) bedömer du inte: sätt alla poäng till 1 och unusable till true.",
    tools: [TOOL],
    tool_choice: { type: "tool", name: TOOL.name },
    messages: [{ role: "user", content }],
  });
  try {
    const msg = await client.messages.create(params);
    cost += costMicroUsd(JUDGE, msg.usage);
    const input = msg.content.find((x) => x.type === "tool_use")?.input;
    const missing = Object.entries(letters).filter(([, model]) => !results.find((x) => x.project === p.id && x.task === t && x.model === model && x.rep === 0)?.input).map(([l]) => l);
    out.push({ project: p.id, task: t, letters, missing, ...input });
    console.log(p.id, t, "ok");
  } catch (e) {
    console.log(p.id, t, "FEL", e?.status ?? e?.message);
  }
}

// SUMMARY_ONLY=1 rebuilds judged.md from an earlier judged.json, with no calls.
if (process.env.SUMMARY_ONLY) out.push(...JSON.parse(fs.readFileSync(path.join(dir, "judged.json"), "utf8")));
else {
  let i = 0;
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (i < jobs.length) await judge(jobs[i++]);
  }));
  fs.writeFileSync(path.join(dir, "judged.json"), JSON.stringify(out, null, 2));
}
// A judge sometimes returns the scores list as a JSON string.
const scoresOf = (o) => {
  const v = typeof o.scores === "string" ? (() => { try { return JSON.parse(o.scores); } catch { return []; } })() : o.scores;
  return Array.isArray(v) ? v : [];
};

// Per task and model: average scores over answers that exist, unusable count, best/worst picks.
const models = [...new Set(results.map((r) => r.model))];
let md = `# Blind bedömning (${JUDGE})\n\nPer uppgift och modell: medel 1–5 över svaren som fanns (användbart / grundat / regler / språk), hur många som var oanvändbara, och hur ofta svaret var bäst eller sämst. Bedömt av en modell, inte en människa.\n\n| Uppgift | Modell | Användbart | Grundat | Regler | Språk | Oanvändbara | Bäst | Sämst | Bedömda |\n|---|---|---|---|---|---|---|---|---|---|\n`;
for (const t of ORDER) for (const m of models) {
  const rows = out.filter((o) => o.task === t).map((o) => {
    const letter = Object.entries(o.letters).find(([, mm]) => mm === m)?.[0];
    if (!letter || o.missing.includes(letter)) return null;
    const s = scoresOf(o).find((x) => x.letter === letter);
    return s ? { ...s, best: o.best === letter, worst: o.worst === letter } : null;
  }).filter(Boolean);
  if (!rows.length) continue;
  const avg = (k) => (rows.reduce((a, r) => a + r[k], 0) / rows.length).toFixed(1);
  md += `| ${t} | ${m.replace("claude-", "")} | ${avg("useful")} | ${avg("grounded")} | ${avg("rules")} | ${avg("language")} | ${rows.filter((r) => r.unusable).length} | ${rows.filter((r) => r.best).length} | ${rows.filter((r) => r.worst).length} | ${rows.length} |\n`;
}
md += `\nBedömningen kostade $${(cost / 1e6).toFixed(3)}.\n`;
fs.writeFileSync(path.join(dir, "judged.md"), md);
console.log(md);
