import type { CoachLevel } from "@prisma/client";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { cachedSystemBlock, isAiEnabled, withCacheBreakpoint } from "@/lib/anthropic";
import { getAiClientFor } from "@/lib/aiMode";
import { isFeatureEnabled } from "@/lib/featureFlags";
import { getYourTribe } from "@/lib/yourTribe";
import { getPhaseWork } from "@/lib/phaseWork";
import { wrapUntrusted } from "@/lib/untrusted";
import { logger } from "@/lib/logger";
import { safeCardId } from "@/lib/openCard";
import { coachSystemPrompt, COACH_TOOL } from "@/lib/prompts/coach";
import { COACH_READ_TOOLS, coachViewer, runCoachTool } from "@/lib/coachTools";
import type AnthropicSdk from "@anthropic-ai/sdk";
import { TASK_MODEL } from "@/lib/aiModels";
import { hasCreditsFor } from "@/lib/aiCredits";
import { isRealMember } from "@/lib/authz";
import { coachChargeTarget, type CoachCharge } from "@/lib/coachCharge";
import { toDisplayPhase } from "@/lib/projectPhase";
import { parseProposedActions, projectSlugFromPath, readCoachActions, resolveCoachActions, type CoachAction, type ProposedAction } from "@/lib/coachActions";

// Coachen (#367): a personal coach that coaches a person, not a project.
// Since #377 it lives in the corner where Hjälp was (components/CoachDock.tsx).
// Behind the `coach` flag and only when AI is configured; each person sets
// how much it brings up on its own (User.coachLevel). Every level can be
// opened and talked to — Av only means it never takes the initiative. Every
// reply is one forced-tool call through getAiClientFor, charged to the
// page's project or the introduction pool (lib/coachCharge.ts, steg 6). It only ever writes its own messages and
// promises — it never acts in a project or sends anything. Since #402 it can
// read what the person may see on the site (lib/coachTools.ts). Since #385 it
// can put buttons under a reply ("Ta kortet", "Markera klart") that act on
// the page when the person presses them (lib/coachActions.ts).

const MODEL = TASK_MODEL;
const REQUEST_OPTIONS = { timeout: 60_000, maxRetries: 1 };
const HISTORY = 20;
const HISTORY_STEP = 10;
// The coach opens the conversation itself when you come back after this long.
const OPENING_AFTER_MS = 12 * 60 * 60 * 1000;
const MAX_QUICK_REPLIES = 3;
const MAX_TEXT = 2000;
// Read rounds per reply (#402): the coach may look things up this many times
// before it has to answer with coach_reply.
const MAX_TOOL_ROUNDS = 4;

export type CoachMessageView = { id: string; role: "COACH" | "USER"; body: string; quickReplies: string[]; draft: string | null; actions: CoachAction[]; createdAt: string };
export type CoachState = { available: boolean; level: CoachLevel; messages: CoachMessageView[] };

export async function isCoachAvailable(userId: string): Promise<boolean> {
  return isAiEnabled() && (await isFeatureEnabled("coach", userId));
}

function view(m: { id: string; role: "COACH" | "USER"; body: string; quickReplies: string[]; draft: string | null; actions: unknown; createdAt: Date }): CoachMessageView {
  return { id: m.id, role: m.role, body: m.body, quickReplies: m.quickReplies, draft: m.draft, actions: readCoachActions(m.actions), createdAt: m.createdAt.toISOString() };
}

async function recent(userId: string) {
  const rows = await prisma.coachMessage.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: HISTORY });
  return rows.reverse();
}

// What the model sees: the last 20–29 messages, with the start moved in steps
// of ten. A window that slid by one each turn would change the beginning of
// the prompt every time and the prompt cache would never hit (it would only
// add the cost of writing it); this way the start stays put for ten turns.
export function historyStart(total: number): number {
  return Math.floor(Math.max(0, total - HISTORY) / HISTORY_STEP) * HISTORY_STEP;
}

async function promptHistory(userId: string) {
  const total = await prisma.coachMessage.count({ where: { userId } });
  return prisma.coachMessage.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, skip: historyStart(total) });
}

export async function getCoachState(userId: string): Promise<CoachState> {
  const [available, user] = await Promise.all([
    isCoachAvailable(userId),
    prisma.user.findUnique({ where: { id: userId }, select: { coachLevel: true } }),
  ]);
  const level = user?.coachLevel ?? "CALM";
  if (!available) return { available, level, messages: [] };
  return { available, level, messages: (await recent(userId)).map(view) };
}

// What the coach knows: your projects and how they move, what's waiting for
// you, and the promises you've made. Project titles and tasks are written by
// many people, so they go in as material, never as instructions.
async function context(userId: string, now: number, locale: string): Promise<string> {
  const [user, tribe, promises, tStep] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
    getYourTribe(userId, now, { lastEvents: false }),
    prisma.coachPromise.findMany({ where: { userId, doneAt: null }, orderBy: { createdAt: "desc" }, take: 10 }),
    getTranslations({ locale, namespace: "ProjectPhaseChecklist" }),
  ]);
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const projects = tribe.pulse.slice(0, 8).map((p) => `- ${p.title} (${p.isLead ? "leder" : "medlem"}, fas ${p.phase}, ${p.status === "moving" ? "i rörelse" : p.status === "slowing" ? "saktar in" : "står still"})`);
  const todos = tribe.todos.slice(0, 8).map((t) =>
    t.kind === "task" ? `- Uppgift: ${t.title} (${t.project}${t.due ? `, senast ${day(t.due)}${t.overdue ? ", försenad" : ""}` : ""}) [kort:${t.id}]`
    : t.kind === "nextStep" ? `- Nästa steg i ${t.project}: ${tStep.has(t.step) ? tStep(t.step) : t.step}`
    : t.kind === "joinRequest" ? `- ${t.name ?? "Någon"} vill gå med i ${t.project}`
    : t.kind === "draft" ? `- ${t.project} är ett opublicerat utkast sedan ${t.days} dagar`
    : t.kind === "proposals" ? `- ${t.count} förslag väntar på svar i ${t.project}`
    : t.kind === "inbox" ? `- ${t.count} svar väntar i inkorgen i ${t.project} (anmälningar, frågor, invändningar eller formulärsvar)`
    : `- Impactpuls väntar i ${t.project}`,
  );
  const focus = await focusProject(tribe.pulse.find((p) => p.isLead) ?? tribe.pulse[0], (k) => (tStep.has(k) ? tStep(k) : k));
  const material = [
    `Projekt:\n${projects.join("\n") || "- (inga projekt än)"}`,
    `Att göra (${tribe.todoTotal} totalt):\n${todos.join("\n") || "- (inget)"}`,
    ...(focus ? [focus] : []),
  ].join("\n\n");
  const open = promises.map((p) => `- [${p.id}] ${p.text} (lovat ${day(p.createdAt)}${p.dueAt ? `, till ${day(p.dueAt)}` : ""})`);
  return [
    `I dag: ${day(new Date(now))}. Personen heter ${user?.name?.split(" ")[0] ?? "(okänt)"}.`,
    wrapUntrusted("personens projekt och att göra", material),
    `Öppna löften:\n${open.join("\n") || "- (inga)"}`,
  ].join("\n\n");
}

// The project the person is most active in, in some depth: what it is, the
// open cards of its current phase and Kritikern's sharpest point. Without it
// the coach only knew titles and statuses and gave generic advice — and wrote
// drafts that missed what the project is about (AI walkthrough 2026-11-28).
type PulseProject = { id: string; slug: string; title: string; phase: string };
async function focusProject(p: PulseProject | undefined, stepName: (key: string) => string): Promise<string | null> {
  if (!p) return null;
  const [project, work, critique] = await Promise.all([
    prisma.project.findUnique({ where: { id: p.id }, select: { summary: true } }),
    getPhaseWork(p.slug, p.phase as Parameters<typeof getPhaseWork>[1]).catch(() => null),
    prisma.aiInsight.findFirst({ where: { projectId: p.id, kind: "CRITIQUE" }, orderBy: { createdAt: "desc" }, select: { content: true } }),
  ]);
  if (!project) return null;
  const points = ((critique?.content as { points?: { text?: string; severity?: string }[] } | null)?.points ?? []).filter((x) => x.text);
  const sharpest = points.find((x) => x.severity === "high") ?? points[0];
  const cards = (work?.openCards ?? []).map((c) => `- ${c.title}${c.stepKey ? ` (steg: ${stepName(c.stepKey)})` : ""} [kort:${c.id}]`);
  return [
    `Fokusprojekt (det personen är mest aktiv i): ${p.title}`,
    `Vad det är: ${project.summary ?? "(ingen sammanfattning än)"}`,
    `Öppna kort i nuvarande fas (${work?.open ?? 0} st):\n${cards.join("\n") || "- (inga)"}`,
    ...(sharpest?.text ? [`Kritikerns skarpaste punkt: ${sharpest.text}`] : []),
  ].join("\n");
}

type Reply = { message: string; quickReplies: string[]; draft: string | null; promise: { text: string; dueInDays?: number } | null; done: string[]; actions: ProposedAction[] };

// Exported for its unit test (coach.test.ts).
export function parseCoachReply(input: unknown): Reply | null {
  const o = (input ?? {}) as Record<string, unknown>;
  const message = typeof o.message === "string" ? o.message.trim() : "";
  if (!message) return null;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const np = (o.new_promise ?? null) as Record<string, unknown> | null;
  return {
    message: message.slice(0, MAX_TEXT),
    quickReplies: (Array.isArray(o.quick_replies) ? o.quick_replies.map(str).filter(Boolean) : []).slice(0, MAX_QUICK_REPLIES).map((q) => q.slice(0, 40)),
    draft: str(o.draft).slice(0, MAX_TEXT) || null,
    promise: np && str(np.text) ? { text: str(np.text).slice(0, 300), dueInDays: typeof np.due_in_days === "number" ? np.due_in_days : undefined } : null,
    done: Array.isArray(o.done_promise_ids) ? o.done_promise_ids.map(str).filter(Boolean) : [],
    actions: parseProposedActions(o.actions),
  };
}

// budget_exceeded: the page's project has no credits left. paused: the
// introduction pool is empty this month. daily_limit: the person's daily limit
// on the pool. mode: the page's project has switched this help off.
// person_share / intro_person_month: the monthly limits of steg 8.
export type CoachTurnResult =
  | { ok: true; state: CoachState }
  | { ok: false; reason: "unavailable" | "off" | "rate_limited" | "budget_exceeded" | "paused" | "daily_limit" | "mode" | "person_share" | "intro_person_month" | "failed" };

// Who pays for this turn (steg 6, #514): the project on the page the person
// is on, if they're a real member, or the introduction pool.
async function coachChargeFor(userId: string, page: string | null): Promise<CoachCharge> {
  const slug = projectSlugFromPath(page);
  const project = slug ? await prisma.project.findUnique({ where: { slug }, select: { id: true, phase: true } }) : null;
  const isMember = project ? await isRealMember(project.id, userId) : false;
  const inIdea = !!project && isMember && toDisplayPhase(project.phase) === "IDEA";
  const introPoolHasCredits = inIdea ? await hasCreditsFor({ account: "INTRO_POOL" }) : false;
  return coachChargeTarget({ pageProject: project, isMember, introPoolHasCredits });
}

// One turn: the person said something (text), or opened the panel and the
// coach takes the initiative (text = null, only if it's been a while).
// `path` is the page the person is on, so the coach can talk about it.
export async function coachTurn(userId: string, text: string | null, locale: string, path: string | null = null, cardId: string | null = null): Promise<CoachTurnResult> {
  if (!(await isCoachAvailable(userId))) return { ok: false, reason: "unavailable" };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { coachLevel: true } });
  const level = user?.coachLevel ?? "CALM";

  const now = Date.now();
  if (text === null) {
    // Av: you can always talk, but the coach never starts on its own.
    if (level === "OFF") return { ok: true, state: await getCoachState(userId) };
    // Initiative only when you come back after a while — never a new opener
    // on every open, and never on top of an unanswered coach message from today.
    const last = await prisma.coachMessage.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    if (last && now - last.createdAt.getTime() < OPENING_AFTER_MS) return { ok: true, state: await getCoachState(userId) };
  } else {
    const body = text.trim().slice(0, MAX_TEXT);
    if (!body) return { ok: true, state: await getCoachState(userId) };
    await prisma.coachMessage.create({ data: { userId, role: "USER", body } });
  }

  const page = safePath(path);
  const charge = await coachChargeFor(userId, page);
  const gate = await getAiClientFor({ task: "coach.turn", initiator: "USER", kind: "assist", userId, projectId: charge.projectId, chargeTo: charge.target, dailyLimit: charge.dailyLimit });
  if (!gate.ok) {
    const reason =
      gate.reason === "budget_exceeded" ? (gate.pool ? "paused" : "budget_exceeded")
      : gate.reason === "rate_limited" || gate.reason === "daily_limit" || gate.reason === "mode" || gate.reason === "person_share" || gate.reason === "intro_person_month" ? gate.reason
      : "unavailable";
    return { ok: false, reason };
  }

  const history = await promptHistory(userId);
  // The model needs a user turn to answer; when the coach opens, that turn is
  // the situation itself.
  // Consecutive messages from the same side (two openers in a row) are joined,
  // so the roles always alternate.
  const messages: { role: "user" | "assistant"; content: string }[] = [];
  for (const m of history) {
    const role = m.role === "COACH" ? ("assistant" as const) : ("user" as const);
    const prev = messages[messages.length - 1];
    if (prev && prev.role === role) prev.content = `${prev.content}\n\n${m.body}`;
    else messages.push({ role, content: m.body });
  }
  const card = await openCardLine(userId, cardId, projectSlugFromPath(page));
  const situation = `${await context(userId, now, locale)}${page ? `\n\nPersonen står på sidan ${page}.` : ""}${card ? `\n\n${card}` : ""}\n\n${text === null ? "Personen har just öppnat GoodTribes. Ta initiativet." : "Svara på personens senaste meddelande."}`;
  // Merge into one user message at the end (the API wants alternating roles).
  if (messages.length && messages[messages.length - 1].role === "user") {
    messages[messages.length - 1] = { role: "user", content: `${situation}\n\nPersonen skrev: ${messages[messages.length - 1].content}` };
  } else {
    messages.push({ role: "user", content: situation });
  }
  // The conversation must start with a user turn: when the coach spoke
  // first (it opened), keep its words and put a stand-in before them.
  if (messages[0]?.role === "assistant") messages.unshift({ role: "user", content: "(Personen öppnade GoodTribes.)" });

  // Since #402 the coach can read the site itself (lib/coachTools.ts): it
  // may call the read tools a few rounds, then must answer with coach_reply.
  // Every round goes through the same metered client, so it's all charged.
  const viewer = await coachViewer(userId);
  const tools = [COACH_TOOL, ...COACH_READ_TOOLS.filter((t) => t.name !== "read_platform" || viewer.isAdmin)];
  const convo: AnthropicSdk.MessageParam[] = withCacheBreakpoint(messages);
  let reply: Reply | null = null;
  let rounds = 0;
  try {
    for (; rounds <= MAX_TOOL_ROUNDS; rounds++) {
      const last = rounds === MAX_TOOL_ROUNDS;
      const response = await gate.client.messages.create(
        {
          model: MODEL,
          max_tokens: 1200,
          // Prompt cache: the instructions, and the conversation up to this
          // turn, are the same as last turn — only the situation at the end is
          // new. Within a conversation they're read from the cache at a tenth
          // of the price.
          system: cachedSystemBlock(coachSystemPrompt(level, locale)),
          tools,
          tool_choice: last ? { type: "tool", name: COACH_TOOL.name } : { type: "any" },
          messages: convo,
        },
        REQUEST_OPTIONS,
      );
      const uses = response.content.filter((b): b is AnthropicSdk.ToolUseBlock => b.type === "tool_use");
      const answer = uses.find((b) => b.name === COACH_TOOL.name);
      if (answer) {
        reply = parseCoachReply(answer.input);
        break;
      }
      if (uses.length === 0) break;
      convo.push({ role: "assistant", content: response.content });
      convo.push({
        role: "user",
        content: await Promise.all(uses.map(async (b) => ({ type: "tool_result" as const, tool_use_id: b.id, content: await runCoachTool(b.name, b.input, viewer) }))),
      });
    }
  } catch (err) {
    logger.error("coach reply failed", { userId, rounds, error: err instanceof Error ? err.message : String(err) });
  }
  if (!reply) return { ok: false, reason: "failed" };

  const { promise, done } = reply;
  // Only buttons that would work for this person right now are kept; the
  // label is the card's own title from the database, not the model's words.
  const actions = await resolveCoachActions(reply.actions, userId, projectSlugFromPath(page)).catch(() => []);
  await prisma.$transaction([
    prisma.coachMessage.create({
      data: { userId, role: "COACH", body: reply.message, quickReplies: reply.quickReplies, draft: reply.draft, ...(actions.length ? { actions } : {}) },
    }),
    ...(promise
      ? [prisma.coachPromise.create({ data: { userId, text: promise.text, dueAt: promise.dueInDays ? new Date(now + promise.dueInDays * 86_400_000) : null } })]
      : []),
    // Only your own promises can be closed, whatever ids come back.
    ...(done.length ? [prisma.coachPromise.updateMany({ where: { userId, id: { in: done }, doneAt: null }, data: { doneAt: new Date(now) } })] : []),
  ]);
  return { ok: true, state: await getCoachState(userId) };
}

// The card open in a dialog on the page (lib/openCard.ts). Told to the coach
// only when it belongs to the page's project and the person may work on it
// or it is open to everyone; its title is the member's text, so it is
// wrapped as material, never instructions.
async function openCardLine(userId: string, cardId: string | null, pageProjectSlug: string | null): Promise<string | null> {
  const id = safeCardId(cardId);
  if (!id || !pageProjectSlug) return null;
  const card = await prisma.kanbanCard.findUnique({
    where: { id },
    select: { id: true, title: true, column: true, projectSlug: true, assigneeId: true, openToPublic: true, project: { select: { id: true } } },
  });
  if (!card || card.projectSlug !== pageProjectSlug || !card.project) return null;
  const allowed = card.openToPublic || card.assigneeId === userId || (await isRealMember(card.project.id, userId));
  if (!allowed) return null;
  return `Personen har kortet med id ${card.id} öppet (kolumn ${card.column}):\n${wrapUntrusted("card-title", card.title)}`;
}

// Only a plain site path goes into the prompt (it comes from the client).
export function safePath(path: string | null): string | null {
  if (typeof path !== "string") return null;
  const p = path.trim().slice(0, 200);
  return /^\/[\w\-/.%]*$/.test(p) ? p : null;
}

export async function setCoachLevel(userId: string, level: CoachLevel): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: { coachLevel: level } });
}
