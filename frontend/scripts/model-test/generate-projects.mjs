// Writes invented dream conversations for the model tests (#727): the same
// short form as projects.json (Initiativtagare/Guide), varied on purpose, so
// a model choice rests on more than five projects. Everything is invented:
// no real people, organisations or places beyond ordinary place names.
//
//   node scripts/model-test/generate-projects.mjs <count> <out.json>   (from frontend/)
//
// Uses ANTHROPIC_API_KEY, or the one in frontend/.env.local. Never prints it.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const FE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(FE + "/package.json");
const Anthropic = (await import(require.resolve("@anthropic-ai/sdk"))).default;
const { createJiti } = require("jiti");
const jiti = createJiti(import.meta.url, { alias: { "@": FE + "/src" } });
// The app's own adapter: Opus 5.5 takes no forced tool_choice, so it rewrites the call.
const { adaptParams } = await jiti.import(FE + "/src/lib/aiModels.ts");
const apiKey =
  process.env.ANTHROPIC_API_KEY ||
  fs.readFileSync(FE + "/.env.local", "utf8").match(/^ANTHROPIC_API_KEY=["']?([^"'\n]+)/m)?.[1];
const client = new Anthropic({ apiKey, maxRetries: 4, timeout: 600_000 });

const [countArg, out] = process.argv.slice(2);
const count = Number(countArg ?? 20);
const existing = JSON.parse(fs.readFileSync(FE + "/scripts/model-test/projects.json", "utf8"));

// Each batch gets its own spread, so the batches don't repeat each other.
const SPREADS = [
  "glesbygd och små orter; äldre; mat och jordbruk; ett kommersiellt projekt som vill bli ett aktiebolag; en initiativtagare som svarar vagt och kort",
  "storstadens förorter; unga; digitala tjänster; en förening; en initiativtagare som inte vet hur det ska finansieras",
  "miljö och klimat; energi; cirkulär ekonomi; ett socialt företag; en initiativtagare med lång branscherfarenhet",
  "hälsa och omsorg; funktionsvariation; kultur och idrott; en ensam eldsjäl utan nätverk; en initiativtagare som har en tydlig plan och siffror",
];

const TOOL = {
  name: "projekt",
  description: "De påhittade drömsamtalen",
  input_schema: {
    type: "object",
    properties: {
      projects: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: { type: "string", description: "kort id med små bokstäver utan mellanslag, till exempel 'bytesdag'" },
            transcript: { type: "string" },
          },
          required: ["id", "transcript"],
        },
      },
    },
    required: ["projects"],
  },
};

const SYSTEM = `Du skriver påhittade testdata för en svensk plattform där människor driver projekt med gott syfte. Varje projekt är ett kort drömsamtal mellan en Guide och en Initiativtagare, på svenska, i exakt den här formen (en replik per rad, 5–7 frågor från Guiden):

${existing[0].transcript}

Regler:
- Allt är påhittat. Inga verkliga personer, företag, föreningar eller myndighetsnamn. Vanliga ortnamn går bra.
- Variera ämne, plats, vem det är för, hur långt idén har kommit, och hur initiativtagaren svarar: ibland konkret med siffror, ibland vagt, ibland "vet inte än".
- Låt några samtal innehålla en tydlig svaghet som en bra rådgivare borde upptäcka (en obefintlig målgrupp, en orimlig budget, ett problem som redan är löst av andra).
- Inga projekt som liknar dessa, som redan finns: ${existing.map((p) => p.id).join(", ")}.`;

const results = [];
const perBatch = 5;
for (let i = 0; results.length < count; i++) {
  const n = Math.min(perBatch, count - results.length);
  const { params } = adaptParams({
    model: "claude-opus-5-5",
    max_tokens: 8000,
    system: SYSTEM,
    tools: [TOOL],
    tool_choice: { type: "tool", name: TOOL.name },
    messages: [{ role: "user", content: `Skriv ${n} drömsamtal. Spridning den här gången: ${SPREADS[i % SPREADS.length]}. Undvik id:n som redan använts: ${[...existing, ...results].map((p) => p.id).join(", ")}.` }],
  });
  const msg = await client.messages.create(params);
  const got = msg.content.find((b) => b.type === "tool_use")?.input?.projects ?? [];
  for (const p of got) {
    const id = String(p.id).toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (!id || !p.transcript || [...existing, ...results].some((x) => x.id === id)) continue;
    results.push({ id, transcript: String(p.transcript).trim() });
  }
  console.log(`omgång ${i + 1}: ${got.length} samtal, totalt ${results.length}`);
  if (i > count) break;
}
fs.writeFileSync(path.resolve(out), JSON.stringify([...existing, ...results.slice(0, count)], null, 1) + "\n");
console.log("Skrev", out, existing.length + Math.min(count, results.length), "projekt");
