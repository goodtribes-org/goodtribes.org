import type { AiFeature } from "@/lib/aiMode";
import type { AiModelTier } from "@/lib/aiModels";

// Uppgiftsregistret (AI-motorns plan, steg 1, #495). Every AI call names one
// of these tasks, so cost can be measured per task (the AiCall log, steg 2),
// and later limited to GoodTribes' purposes (steg 7) and given the right
// model (steg 10). A call with no registered task can't reach the gate:
// getAiClientFor requires one, and __tests__/aiTasks.test.ts fails if a call
// site names an unknown task or a task here is never used.
//
// Today the registry only describes; it changes nothing about how a call is
// gated, which model it uses or what it is charged to. `feature` is what the
// gate has always keyed modes and tool settings on, so behaviour is the same.

// Who set the call off:
//   USER        a person clicked or wrote and waits for the answer
//   BACKGROUND  a job a person started that runs on (the idea and phase fills)
//   AGENT       an agent working on its own initiative (the background
//               agents, steg 14b: lib/projectAgents.ts)
export const AI_INITIATORS = ["USER", "BACKGROUND", "AGENT"] as const;
export type AiInitiator = (typeof AI_INITIATORS)[number];

export type AiTaskCategory =
  | "introduction" // before a project exists: Drömguiden, Drömsamtalet
  | "idea" // shaping the idea: canvas, about text, SDGs, mind maps
  | "planning" // phase fills and drafts, plans
  | "project-management" // cards, estimates, meetings
  | "decision-support" // gate briefs and the next-step brief
  | "analysis" // Kritikern, syntheses, reviews, reports
  | "documentation" // updates, translations, applications, offers
  | "conversation" // open conversations: the coach and @AI
  | "platform"; // GoodTribes' own work, e.g. funding calls

// Which model tier the task runs on (steg 10): the gate sends its calls to
// that tier's model (lib/aiModels.ts). "advanced" only for ADVANCED_TASKS.
export type { AiModelTier };

// Which account should pay (wired in steg 5; until then every call is charged
// as before: the project's credits when there is a project, the site cap always):
//   project        the project, or the introduction pot when there is none yet
//   intro-pool     the introduction pot (before a project exists)
//   platform-pool  GoodTribes' own pot
export type AiPayer = "project" | "intro-pool" | "platform-pool";

// The six agent roles (steg 14). Only a label for now.
export type AiAgentRole = "coach" | "strategist" | "project-lead" | "idea-developer" | "analyst" | "communications";

export type AiTask = {
  feature: AiFeature;
  category: AiTaskCategory;
  tier: AiModelTier;
  payer: AiPayer;
  initiators: readonly AiInitiator[];
  agentRole: AiAgentRole | null;
  // An open conversation where anyone can ask for anything (steg 7): the
  // gate adds the purpose rule (lib/aiScope.ts) to these tasks' calls.
  openConversation?: true;
  // Nobody waits for the answer (#585): with the flag ai-batch on, the call
  // goes through the Message Batches API at half the price (lib/aiBatch.ts).
  // Only for BACKGROUND/AGENT tasks whose continuation is a registered batch
  // handler (lib/aiBatchHandlers.ts), and only tools that work in a batch.
  batchable?: true;
};

const USER = ["USER"] as const;
const USER_OR_BACKGROUND = ["USER", "BACKGROUND"] as const;
const BACKGROUND = ["BACKGROUND"] as const;
const AGENT = ["AGENT"] as const;

export const AI_TASKS = {
  // ─── Introduction ─────────────────────────────────────────────────────────
  // Drömsamtalet at the start of a project (#984). Logged in only.
  "dream.talk": { feature: "dream-conversation", category: "introduction", tier: "fast", payer: "intro-pool", initiators: USER, agentRole: "coach", openConversation: true },
  "dream.reply": { feature: "dream-conversation", category: "introduction", tier: "standard", payer: "intro-pool", initiators: USER, agentRole: "coach", openConversation: true },
  "dream.create-project": { feature: "dream-conversation", category: "introduction", tier: "standard", payer: "intro-pool", initiators: USER, agentRole: "coach" },

  // ─── Idea ─────────────────────────────────────────────────────────────────
  "idea.fill": { feature: "dream-conversation", category: "idea", tier: "standard", payer: "project", initiators: BACKGROUND, agentRole: "idea-developer" },
  "idea.about-text": { feature: "dream-conversation", category: "idea", tier: "standard", payer: "project", initiators: USER, agentRole: "idea-developer" },
  "idea.interview-guide": { feature: "dream-conversation", category: "idea", tier: "standard", payer: "project", initiators: USER, agentRole: "analyst" },
  "idea.market-scan": { feature: "dream-conversation", category: "analysis", tier: "standard", payer: "project", initiators: USER_OR_BACKGROUND, agentRole: "analyst" },
  "idea.sdg-suggestion": { feature: "sdg-suggestion", category: "idea", tier: "fast", payer: "project", initiators: USER, agentRole: "idea-developer" },
  "idea.critique": { feature: "critique", category: "analysis", tier: "fast", payer: "project", initiators: USER_OR_BACKGROUND, agentRole: "analyst" },
  "idea.interview-synthesis": { feature: "critique", category: "analysis", tier: "standard", payer: "project", initiators: USER, agentRole: "analyst" },
  "canvas.review": { feature: "canvas-review", category: "analysis", tier: "fast", payer: "project", initiators: USER, agentRole: "analyst" },
  // A block's quick variants (sharpen, simplify, challenge, ask) on the fast
  // tier; the rewrite from the team's answers on standard (steg 10).
  "canvas.sharpen-block": { feature: "canvas-review", category: "idea", tier: "fast", payer: "project", initiators: USER, agentRole: "idea-developer" },
  "canvas.iterate-block": { feature: "canvas-review", category: "idea", tier: "standard", payer: "project", initiators: USER, agentRole: "idea-developer" },
  "mindmap.generate": { feature: "mindmap", category: "idea", tier: "fast", payer: "project", initiators: USER, agentRole: "idea-developer" },
  "ideaverkstad.thread-reply": { feature: "ai-thread-reply", category: "conversation", tier: "standard", payer: "project", initiators: USER, agentRole: "idea-developer", openConversation: true },
  "ideaverkstad.project-plan": { feature: "project-plan", category: "planning", tier: "standard", payer: "intro-pool", initiators: USER, agentRole: "idea-developer" },

  // ─── Phases: fills, drafts and gates ──────────────────────────────────────
  "phase.fill": { feature: "project-plan", category: "planning", tier: "standard", payer: "project", initiators: BACKGROUND, agentRole: "strategist" },
  "uppstart.draft": { feature: "project-plan", category: "planning", tier: "standard", payer: "project", initiators: USER, agentRole: "idea-developer" },
  "uppstart.impact-model": { feature: "impact-model", category: "planning", tier: "fast", payer: "project", initiators: USER, agentRole: "strategist" },
  "lansering.draft": { feature: "project-plan", category: "planning", tier: "standard", payer: "project", initiators: USER, agentRole: "strategist" },
  "lansering.pilot-summary": { feature: "project-plan", category: "analysis", tier: "standard", payer: "project", initiators: USER, agentRole: "analyst" },
  "etablera.draft": { feature: "project-plan", category: "planning", tier: "standard", payer: "project", initiators: USER, agentRole: "strategist" },
  "skala.draft": { feature: "project-plan", category: "planning", tier: "standard", payer: "project", initiators: USER, agentRole: "strategist" },
  "impact.draft": { feature: "project-plan", category: "planning", tier: "standard", payer: "project", initiators: USER, agentRole: "strategist" },
  "idea.gate-brief": { feature: "critique", category: "decision-support", tier: "standard", payer: "project", initiators: USER_OR_BACKGROUND, agentRole: "strategist" },
  "uppstart.gate-brief": { feature: "critique", category: "decision-support", tier: "standard", payer: "project", initiators: USER, agentRole: "strategist" },
  "lansering.gate-brief": { feature: "critique", category: "decision-support", tier: "standard", payer: "project", initiators: USER, agentRole: "strategist" },
  "etablera.gate-brief": { feature: "critique", category: "decision-support", tier: "standard", payer: "project", initiators: USER, agentRole: "strategist" },
  "skala.gate-brief": { feature: "critique", category: "decision-support", tier: "standard", payer: "project", initiators: USER, agentRole: "strategist" },
  "impact.next-step-brief": { feature: "critique", category: "decision-support", tier: "standard", payer: "project", initiators: USER, agentRole: "strategist" },

  // ─── Project management ───────────────────────────────────────────────────
  "kanban.task-estimate": { feature: "task-estimate", category: "project-management", tier: "fast", payer: "project", initiators: USER, agentRole: "project-lead" },
  "kanban.first-tasks": { feature: "first-tasks", category: "project-management", tier: "standard", payer: "project", initiators: USER, agentRole: "project-lead" },
  "kanban.agent-run": { feature: "kanban-agent", category: "project-management", tier: "standard", payer: "project", initiators: USER, agentRole: "project-lead" },
  "kanban.agent-revision": { feature: "kanban-agent", category: "project-management", tier: "standard", payer: "project", initiators: USER, agentRole: "project-lead" },
  "meeting.suggest": { feature: "meeting-notes", category: "project-management", tier: "fast", payer: "project", initiators: USER, agentRole: "project-lead" },
  // Bakgrundsagenterna (steg 14b, #526): suggestions on the workspace a person approves or removes.
  "agent.summarize-discussion": { feature: "project-update", category: "project-management", tier: "fast", payer: "project", initiators: AGENT, agentRole: "project-lead", batchable: true },
  "agent.next-cards": { feature: "first-tasks", category: "project-management", tier: "standard", payer: "project", initiators: AGENT, agentRole: "project-lead", batchable: true },
  "maturity.report": { feature: "maturity-report", category: "analysis", tier: "standard", payer: "project", initiators: USER, agentRole: "analyst" },
  "maturity.scaling-plan": { feature: "maturity-report", category: "planning", tier: "standard", payer: "project", initiators: USER, agentRole: "strategist" },
  "network.insights": { feature: "network-insights", category: "analysis", tier: "standard", payer: "project", initiators: USER, agentRole: "analyst" },

  // ─── Documentation and communication ──────────────────────────────────────
  "project-update.draft": { feature: "project-update", category: "documentation", tier: "fast", payer: "project", initiators: USER, agentRole: "communications" },
  "project.translation": { feature: "translation", category: "documentation", tier: "standard", payer: "project", initiators: USER, agentRole: "communications" },
  "funding.application-draft": { feature: "funding-applications", category: "documentation", tier: "standard", payer: "project", initiators: USER, agentRole: "communications" },

  // ─── The coach ────────────────────────────────────────────────────────────
  // Charged to the person's coach budget today; steg 6 moves it to the project
  // (the introduction pot in the idea phase, Niklas 2026-12-06).
  "coach.turn": { feature: "coach", category: "conversation", tier: "standard", payer: "project", initiators: USER, agentRole: "coach", openConversation: true },
  "coach.write-offer": { feature: "coach-offers", category: "documentation", tier: "standard", payer: "project", initiators: USER, agentRole: "coach" },

  // ─── Platform ─────────────────────────────────────────────────────────────
  "funding-call.suggest-fields": { feature: "funding-calls", category: "platform", tier: "standard", payer: "platform-pool", initiators: USER_OR_BACKGROUND, agentRole: null },
} as const satisfies Record<string, AiTask>;

export type AiTaskKey = keyof typeof AI_TASKS;

export function isAiTaskKey(v: string): v is AiTaskKey {
  return Object.prototype.hasOwnProperty.call(AI_TASKS, v);
}

export function getAiTask(key: AiTaskKey): AiTask {
  return AI_TASKS[key];
}

export function isInitiatorAllowed(key: AiTaskKey, initiator: AiInitiator): boolean {
  return (AI_TASKS[key].initiators as readonly AiInitiator[]).includes(initiator);
}

// The tasks that may run on the advanced tier (steg 10). Empty until steg 11
// has tested Opus on them; a task marked "advanced" that isn't listed here
// runs on standard (and __tests__/aiModelTiers.test.ts fails).
export const ADVANCED_TASKS: readonly AiTaskKey[] = [];

/** The tier a task's calls go to. */
export function modelTierForTask(task: AiTaskKey): AiModelTier {
  const { tier } = getAiTask(task);
  return tier === "advanced" && !ADVANCED_TASKS.includes(task) ? "standard" : tier;
}
