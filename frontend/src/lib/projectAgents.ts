import { prisma } from "@/lib/prisma";
import type AnthropicSdk from "@anthropic-ai/sdk";
import { hasPendingAiBatch, runOrQueue } from "@/lib/aiBatch";
import { TASK_MODEL } from "@/lib/aiModels";
import { wrapUntrusted } from "@/lib/untrusted";
import { logger } from "@/lib/logger";
import { getChecklistForPhase } from "@/lib/projectPhase";
import { cardPhaseFor } from "@/lib/phaseWork";
import { CATEGORY_META, CATEGORY_ORDER } from "@/lib/kanbanCategories";
import {
  AGENT_RUN_EVERY_HOURS,
  coerceNextCards,
  coerceSummary,
  isProjectStill,
  nextCardsDue,
  stuckCards,
  summaryDue,
  STILL_PROJECT_DAYS,
} from "@/lib/projectAgentRules";

export * from "@/lib/projectAgentRules";

// Bakgrundsagenterna (AI-motorns plan steg 14b, #526). When a real member
// opens a project's workspace, the agents look the project over, at most once
// a day per job (AgentRun is the claim, so two visits can't both run it):
//   still     the coach notes a project nobody has touched for two weeks (rules)
//   stuck     the project lead points out cards in progress untouched for two
//             weeks; a person marks one "Behöver hjälp" (rules)
//   summary   the project lead sums up a long discussion in the channels,
//             every point quoting a post (AI, fast tier)
//   nextCards the project lead suggests cards when the current phase has no
//             open work (AI, standard tier)
// Everything lands as an AgentSuggestion on the workspace. Nothing happens
// until a person approves it there, and then through the ordinary paths
// (markCardNeedsHelp, the board's createCard, a post in the channel).
// AI jobs run as initiator AGENT, charged to the project's credits and
// bounded by the background share (steg 8); no credits = no AI jobs, the
// rule-based ones still run. With the flag ai-batch on, the two AI jobs go
// through the batch queue at half the price (#585, lib/aiBatch.ts): the
// suggestion then arrives when the batch is done, usually within the hour.

const DAY = 24 * 60 * 60 * 1000;

export type AgentJob = "still" | "stuck" | "summary" | "nextCards";

/** Claim a job for this project unless it ran within the last day. */
export async function claimAgentRun(projectId: string, job: AgentJob, now = new Date()): Promise<boolean> {
  const cutoff = new Date(now.getTime() - AGENT_RUN_EVERY_HOURS * 60 * 60 * 1000);
  const taken = await prisma.agentRun.updateMany({ where: { projectId, job, ranAt: { lt: cutoff } }, data: { ranAt: now } });
  if (taken.count > 0) return true;
  try {
    await prisma.agentRun.create({ data: { projectId, job, ranAt: now } });
    return true;
  } catch {
    return false; // ran recently, or another visit just claimed it
  }
}

type AgentProject = { id: string; slug: string; title: string; phase: Parameters<typeof cardPhaseFor>[0]; createdAt: Date };

async function lastActivity(p: AgentProject): Promise<Date | null> {
  const [event, message, card] = await Promise.all([
    prisma.activityEvent.findFirst({ where: { projectId: p.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.message.findFirst({ where: { room: { projectId: p.id } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.kanbanCard.findFirst({ where: { projectSlug: p.slug }, orderBy: { updatedAt: "desc" }, select: { updatedAt: true } }),
  ]);
  const dates = [event?.createdAt, message?.createdAt, card?.updatedAt].filter((d): d is Date => !!d);
  return dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null;
}

export async function runStillJob(p: AgentProject, now = new Date()): Promise<number> {
  const open = await prisma.agentSuggestion.count({ where: { projectId: p.id, kind: "STUCK_PROJECT", status: "OPEN" } });
  if (open > 0) return 0;
  const last = await lastActivity(p);
  if (!isProjectStill(last, p.createdAt, now)) return 0;
  // Once per still period: not again until something has happened since the last note.
  const prev = await prisma.agentSuggestion.findFirst({ where: { projectId: p.id, kind: "STUCK_PROJECT" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  if (prev && (!last || prev.createdAt > last)) return 0;
  const days = Math.floor((now.getTime() - (last ?? p.createdAt).getTime()) / DAY);
  await prisma.agentSuggestion.create({ data: { projectId: p.id, role: "coach", kind: "STUCK_PROJECT", title: p.title, body: String(Math.max(days, STILL_PROJECT_DAYS)) } });
  return 1;
}

export async function runStuckJob(p: AgentProject, now = new Date()): Promise<number> {
  const [cards, previous, open] = await Promise.all([
    prisma.kanbanCard.findMany({ where: { projectSlug: p.slug, column: "DOING", needsHelpAt: null, source: { not: "github" } }, select: { id: true, title: true, column: true, updatedAt: true, needsHelpAt: true } }),
    prisma.agentSuggestion.findMany({ where: { projectId: p.id, kind: "STUCK_CARD", cardId: { not: null } }, select: { cardId: true, createdAt: true, status: true } }),
    prisma.agentSuggestion.count({ where: { projectId: p.id, kind: "STUCK_CARD", status: "OPEN" } }),
  ]);
  const suggestedAt = new Map<string, Date>();
  for (const s of previous) {
    const cur = suggestedAt.get(s.cardId!);
    if (!cur || s.createdAt > cur) suggestedAt.set(s.cardId!, s.createdAt);
  }
  const ids = stuckCards(cards, suggestedAt, open, now);
  const byId = new Map(cards.map((c) => [c.id, c]));
  if (ids.length === 0) return 0;
  await prisma.agentSuggestion.createMany({
    data: ids.map((id) => ({ projectId: p.id, role: "project-lead", kind: "STUCK_CARD" as const, title: byId.get(id)!.title, cardId: id })),
  });
  return ids.length;
}

const SUMMARY_SYSTEM = `Du är Projektledaren i ett projekt på GoodTribes.org och sammanfattar en diskussion i projektets kanaler för dem som inte hunnit läsa allt. En människa i projektet läser sammanfattningen och väljer om den ska postas.

Regler:
- Högst sex punkter, var och en en kort mening om vad som sades, föreslogs eller lämnades öppet.
- quote: ordagrant de ord i inläggen som punkten bygger på (kopiera, skriv inte om). En punkt utan stöd i inläggen ska inte med.
- Hitta aldrig på beslut, namn, datum eller siffror. Säg inte att något är beslutat om inläggen inte säger det.
- Skriv på projektets språk, sakligt och utan värdeord.

Svara genom verktyget "sammanfattning".`;

const SUMMARY_TOOL = {
  name: "sammanfattning",
  description: "Diskussionen i punkter.",
  input_schema: {
    type: "object" as const,
    properties: {
      points: {
        type: "array",
        items: { type: "object", properties: { text: { type: "string" }, quote: { type: "string" } }, required: ["text", "quote"] },
      },
    },
    required: ["points"],
  },
};

// The agent run's id in the AI log (steg 9): one run per job, project and day.
const agentJobId = (projectId: string, job: string, now: Date) => `agent:${job}:${projectId}:${now.toISOString().slice(0, 10)}`;

export async function runSummaryJob(p: AgentProject, now = new Date()): Promise<number> {
  const open = await prisma.agentSuggestion.count({ where: { projectId: p.id, kind: "SUMMARY", status: "OPEN" } });
  if (open > 0) return 0;
  const last = await prisma.agentSuggestion.findFirst({ where: { projectId: p.id, kind: "SUMMARY" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  const since = last?.createdAt ?? new Date(now.getTime() - 14 * DAY);
  const where = { room: { type: "PROJECT_CHANNEL" as const, projectId: p.id }, createdAt: { gt: since }, isAi: false, hiddenAt: null };
  const count = await prisma.message.count({ where });
  if (!summaryDue(count, last?.createdAt ?? null, now)) return 0;

  // An earlier request may still be in the batch queue (#585).
  if (await hasPendingAiBatch(p.id, "agent.summary")) return 0;

  const messages = await prisma.message.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 80,
    select: { body: true, room: { select: { name: true } }, author: { select: { name: true } } },
  });
  messages.reverse();
  const posts = messages.map((m) => `#${m.room.name} ${m.author.name ?? "?"}: ${m.body.replace(/<[^>]*>/g, " ")}`).join("\n");
  const r = await runOrQueue(
    { task: "agent.summarize-discussion", initiator: "AGENT", jobId: agentJobId(p.id, "summary", now), kind: "assist", userId: null, projectId: p.id, language: "project" },
    {
      model: TASK_MODEL,
      max_tokens: 1200,
      system: SUMMARY_SYSTEM,
      tools: [SUMMARY_TOOL],
      tool_choice: { type: "tool", name: SUMMARY_TOOL.name },
      messages: [{ role: "user", content: [`Projekt: ${p.title}`, wrapUntrusted("Inlägg i projektets kanaler", posts)].join("\n\n") }],
    },
    { name: "agent.summary", run: handleSummaryAnswer },
    { projectId: p.id, posts, count },
    { timeout: 90_000, maxRetries: 1 },
  );
  return r.status === "done" ? r.made : 0;
}

/** The summary's continuation (#585): the same whether the answer came now or in a batch. */
export async function handleSummaryAnswer(message: AnthropicSdk.Message, payload: { projectId: string; posts: string; count: number }): Promise<number> {
  const block = message.content.find((b) => b.type === "tool_use");
  const points = coerceSummary(block && block.type === "tool_use" ? block.input : null, payload.posts);
  if (points.length === 0) return 0;
  // Never a second open summary, if one arrived while this one waited.
  const open = await prisma.agentSuggestion.count({ where: { projectId: payload.projectId, kind: "SUMMARY", status: "OPEN" } });
  if (open > 0) return 0;
  await prisma.agentSuggestion.create({
    data: { projectId: payload.projectId, role: "project-lead", kind: "SUMMARY", title: String(payload.count), body: points.map((x) => `• ${x.text}`).join("\n") },
  });
  return 1;
}

const CARDS_SYSTEM = `Du är Projektledaren i ett projekt på GoodTribes.org. Fasen projektet är i har inga öppna uppgifter kvar, men några steg i fasen är inte klara. Föreslå högst tre konkreta uppgifter som för projektet vidare i de stegen. En människa i projektet väljer vilka som läggs på tavlan.

Regler:
- title: en uppmaning, högst ca 70 tecken ("Boka tre intervjuer med lärare").
- detail: en eller två meningar om vad uppgiften går ut på, byggt på det som står om projektet.
- stepKey: nyckeln för ett av de öppna stegen i listan, inget annat.
- category: den kategori på tavlan som passar arbetet bäst: ${CATEGORY_ORDER.map((c) => `${c} (${CATEGORY_META[c].label})`).join(", ")}. Intervjuer och kontakter med målgruppen är community, kartläggningar och planer är strategi.
- Hitta aldrig på namn, organisationer, datum eller siffror som inte står i underlaget.
- Föreslå inte det som redan finns bland projektets uppgifter.

Svara genom verktyget "nasta_uppgifter".`;

const CARDS_TOOL = {
  name: "nasta_uppgifter",
  description: "Uppgifter för de öppna stegen i fasen.",
  input_schema: {
    type: "object" as const,
    properties: {
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: { title: { type: "string" }, detail: { type: "string" }, stepKey: { type: "string" }, category: { type: "string", enum: CATEGORY_ORDER } },
          required: ["title", "stepKey", "category"],
        },
      },
    },
    required: ["cards"],
  },
};

export async function runNextCardsJob(p: AgentProject, now = new Date()): Promise<number> {
  const phase = cardPhaseFor(p.phase);
  const [openCards, ticked, last, openSuggestions] = await Promise.all([
    prisma.kanbanCard.count({ where: { projectSlug: p.slug, phase, column: { in: ["TODO", "DOING", "REVIEW"] } } }),
    prisma.initiativeChecklistItem.findMany({ where: { projectId: p.id, completedAt: { not: null } }, select: { itemKey: true } }),
    prisma.agentSuggestion.findFirst({ where: { projectId: p.id, kind: "NEXT_CARD" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.agentSuggestion.count({ where: { projectId: p.id, kind: "NEXT_CARD", status: "OPEN" } }),
  ]);
  if (openSuggestions > 0) return 0;
  const done = new Set(ticked.map((t) => t.itemKey));
  const steps = getChecklistForPhase(p.phase).filter((s) => !s.parentKey && !done.has(s.key));
  if (!nextCardsDue(openCards, steps.length, last?.createdAt ?? null, now)) return 0;

  if (await hasPendingAiBatch(p.id, "agent.next-cards")) return 0;

  const [project, cards] = await Promise.all([
    prisma.project.findUnique({ where: { id: p.id }, select: { summary: true, description: true } }),
    prisma.kanbanCard.findMany({ where: { projectSlug: p.slug }, orderBy: { updatedAt: "desc" }, take: 60, select: { title: true } }),
  ]);
  const about = (project?.summary || project?.description || "").replace(/<[^>]*>/g, " ").slice(0, 3000);
  const prompt = [
    `Projekt: ${p.title}`,
    wrapUntrusted("Om projektet", about || "(ingen beskrivning)"),
    `Öppna steg i fasen (stepKey: namn):\n${steps.map((s) => `- ${s.key}: ${s.label}`).join("\n")}`,
    wrapUntrusted("Projektets uppgifter hittills", cards.length ? cards.map((c) => `- ${c.title}`).join("\n") : "(inga)"),
  ].join("\n\n");
  const r = await runOrQueue(
    { task: "agent.next-cards", initiator: "AGENT", jobId: agentJobId(p.id, "nextCards", now), kind: "assist", userId: null, projectId: p.id, phase, language: "project" },
    { model: TASK_MODEL, max_tokens: 1200, system: CARDS_SYSTEM, tools: [CARDS_TOOL], tool_choice: { type: "tool", name: CARDS_TOOL.name }, messages: [{ role: "user", content: prompt }] },
    { name: "agent.next-cards", run: handleNextCardsAnswer },
    { projectId: p.id, stepKeys: steps.map((s) => s.key), existingTitles: cards.map((c) => c.title) },
    { timeout: 90_000, maxRetries: 1 },
  );
  return r.status === "done" ? r.made : 0;
}

/** The card suggestions' continuation (#585). */
export async function handleNextCardsAnswer(message: AnthropicSdk.Message, payload: { projectId: string; stepKeys: string[]; existingTitles: string[] }): Promise<number> {
  const block = message.content.find((b) => b.type === "tool_use");
  const next = coerceNextCards(block && block.type === "tool_use" ? block.input : null, payload.stepKeys, payload.existingTitles);
  if (next.length === 0) return 0;
  const open = await prisma.agentSuggestion.count({ where: { projectId: payload.projectId, kind: "NEXT_CARD", status: "OPEN" } });
  if (open > 0) return 0;
  await prisma.agentSuggestion.createMany({
    data: next.map((c) => ({ projectId: payload.projectId, role: "project-lead", kind: "NEXT_CARD" as const, title: c.title, body: c.detail, stepKey: c.stepKey, category: c.category })),
  });
  return next.length;
}

const JOBS: Record<AgentJob, (p: AgentProject, now: Date) => Promise<number>> = {
  still: runStillJob,
  stuck: runStuckJob,
  summary: runSummaryJob,
  nextCards: runNextCardsJob,
};

/** Look the project over: each job at most once a day. Never throws. */
export async function runProjectAgents(projectId: string, now = new Date()): Promise<void> {
  try {
    const p = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true, slug: true, title: true, phase: true, createdAt: true, abandonedAt: true } });
    if (!p || p.abandonedAt) return;
    for (const job of Object.keys(JOBS) as AgentJob[]) {
      if (!(await claimAgentRun(p.id, job, now))) continue;
      try {
        const n = await JOBS[job](p, now);
        if (n > 0) logger.info("agent suggestions", { projectId, job, count: n });
      } catch (err) {
        logger.error("agent job failed", { projectId, job, error: err instanceof Error ? err.message : String(err) });
      }
    }
  } catch (err) {
    logger.error("agents failed", { projectId, error: err instanceof Error ? err.message : String(err) });
  }
}
