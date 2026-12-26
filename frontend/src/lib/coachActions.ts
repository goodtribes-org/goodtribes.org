import { isForOthers } from "@/lib/microTask";
import { takeForMany } from "@/lib/forMany";
import { isBlockedCard } from "@/lib/firstTasks";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { hasProjectRole, isCardClaimant, isRealMember, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { moveKanbanCard } from "@/lib/kanbanMove";
import { publishToKanban } from "@/lib/redis";
import { logActivity } from "@/lib/activity";
import { addPersonalTodo } from "@/lib/personalTodos";
import { cleanTodoText } from "@/lib/personalTodoText";

// Knappar som gör saker på sidan (#385). The coach may propose a button under
// its reply ("Ta kortet", "Markera klart"); a person presses it. Nothing here
// runs on its own: a proposal is only stored, and it's checked twice — when
// the coach proposes it (so a button never shows that couldn't work) and
// again when it's pressed (the card may have moved since). Pressing goes
// through the board's own paths: taking a card is the same self-assignment
// as in the card editor (or claimCard for someone outside the team), and
// "Markera klart" is moveKanbanCard to Done — so a member's card lands in
// Review for a lead, and tokens are minted by the board, never here.
// Since #421 the coach may also propose "Lägg på min lista" (add_todo): a
// small thing for your own list in the project you're looking at. It's added
// only when you press it, and like the list itself it pays nothing.

export const COACH_ACTION_KINDS = ["take_card", "mark_done", "add_todo"] as const;
export type CoachActionKind = (typeof COACH_ACTION_KINDS)[number];

const MAX_ACTIONS = 2;
const OPEN_FOR_TAKING = ["BACKLOG", "TODO", "DOING"];

/** What's stored on CoachMessage.actions, and what the panel shows. */
export type CoachAction = {
  kind: CoachActionKind;
  /** The card (take_card/mark_done); for add_todo only when the thing belongs to one. */
  cardId?: string;
  projectSlug: string;
  /** The card's title, from the database (never the model's words) — for
   *  add_todo the thing itself, which the person reads before pressing. */
  title: string;
  /** mark_done by someone who isn't a lead: the card goes to Review. */
  review?: boolean;
  doneAt?: string;
};

export type ProposedAction = { kind: CoachActionKind; cardId?: string; text?: string };

const CARD_ID = /^[\w-]{1,64}$/;

/** The model's raw `actions` field → at most two well-formed proposals. */
export function parseProposedActions(raw: unknown): ProposedAction[] {
  if (!Array.isArray(raw)) return [];
  const out: ProposedAction[] = [];
  for (const a of raw) {
    const o = (a ?? {}) as Record<string, unknown>;
    const kind = o.kind;
    const cardId = typeof o.card_id === "string" ? o.card_id.trim() : "";
    if (!COACH_ACTION_KINDS.includes(kind as CoachActionKind)) continue;
    if (kind === "add_todo") {
      // A thing for your own list: the text is required, a card is optional.
      const text = cleanTodoText(o.text);
      if (!text || (cardId && !CARD_ID.test(cardId))) continue;
      if (out.some((p) => p.kind === kind && p.text === text)) continue;
      out.push({ kind, text, ...(cardId ? { cardId } : {}) });
    } else {
      if (!CARD_ID.test(cardId)) continue;
      if (out.some((p) => p.kind === kind && p.cardId === cardId)) continue;
      out.push({ kind: kind as CoachActionKind, cardId });
    }
    if (out.length === MAX_ACTIONS) break;
  }
  return out;
}

type CardRow = {
  id: string;
  title: string;
  createdById: string;
  projectSlug: string;
  column: string;
  assigneeId: string | null;
  openToPublic: boolean;
  forMany: boolean;
  forManyFromId: string | null;
  source: string;
  project: { id: string };
  subtasks: { done: boolean }[];
};

const CARD_SELECT = {
  id: true,
  title: true,
  createdById: true,
  projectSlug: true,
  column: true,
  assigneeId: true,
  openToPublic: true,
  forMany: true,
  forManyFromId: true,
  source: true,
  project: { select: { id: true } },
  subtasks: { select: { done: true } },
} as const;

// Whether this person could press this button right now, and how it reads.
async function check(kind: CoachActionKind, card: CardRow | null, userId: string): Promise<CoachAction | null> {
  if (!card || card.source === "github") return null;
  if (!card.assigneeId && isForOthers(card, userId)) return null;
  const member = await isRealMember(card.project.id, userId);
  const base = { kind, cardId: card.id, projectSlug: card.projectSlug, title: card.title };
  if (kind === "take_card") {
    if (!OPEN_FOR_TAKING.includes(card.column) || card.assigneeId || card.forManyFromId) return null;
    if (card.forMany && (await isBlockedCard(card.id))) return null;
    return member || card.openToPublic ? base : null;
  }
  // mark_done: the same gate as moveKanbanCard, and not while subtasks are open
  // (the board would refuse, so the button would only fail).
  if (card.forMany || card.column === "DONE" || card.subtasks.some((s) => !s.done)) return null;
  if (!member && !isCardClaimant(card, userId)) return null;
  const lead = await hasProjectRole(card.project.id, userId, PROJECT_LEAD_ROLES);
  return lead ? base : { ...base, review: true };
}

// add_todo: only on a project page, only for its real members, and a card
// (if any) must be one of that project's.
async function checkTodo(p: ProposedAction, pageProjectSlug: string | null, userId: string, card: CardRow | null): Promise<CoachAction | null> {
  if (!pageProjectSlug || !p.text) return null;
  const project = await prisma.project.findUnique({ where: { slug: pageProjectSlug }, select: { id: true } });
  if (!project || !(await isRealMember(project.id, userId))) return null;
  if (p.cardId && (!card || card.project.id !== project.id)) return null;
  return { kind: "add_todo", projectSlug: pageProjectSlug, title: p.text, ...(p.cardId ? { cardId: p.cardId } : {}) };
}

/** The project slug in a page path like /sv/projects/<slug>/arbetsyta, if any. */
export function projectSlugFromPath(path: string | null): string | null {
  const m = path?.match(/^\/(?:[a-z]{2}\/)?projects\/([\w-]+)(?:\/|$)/);
  return m && m[1] !== "new" ? m[1] : null;
}

/** The coach's proposals → the buttons that may actually be shown. */
export async function resolveCoachActions(proposed: ProposedAction[], userId: string, pageProjectSlug: string | null = null): Promise<CoachAction[]> {
  if (!proposed.length) return [];
  const ids = proposed.flatMap((p) => (p.cardId ? [p.cardId] : []));
  const cards = ids.length ? await prisma.kanbanCard.findMany({ where: { id: { in: ids } }, select: CARD_SELECT }) : [];
  const byId = new Map(cards.map((c) => [c.id, c as CardRow]));
  const out: CoachAction[] = [];
  for (const p of proposed) {
    const card = p.cardId ? (byId.get(p.cardId) ?? null) : null;
    const a = p.kind === "add_todo" ? await checkTodo(p, pageProjectSlug, userId, card) : await check(p.kind, card, userId);
    if (a) out.push(a);
  }
  return out;
}

/** Stored JSON → buttons (anything malformed is dropped). */
export function readCoachActions(json: unknown): CoachAction[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((a) => {
    const o = (a ?? {}) as Record<string, unknown>;
    if (!COACH_ACTION_KINDS.includes(o.kind as CoachActionKind) || typeof o.projectSlug !== "string" || typeof o.title !== "string") return [];
    if (o.kind !== "add_todo" && typeof o.cardId !== "string") return [];
    return [{
      kind: o.kind as CoachActionKind,
      ...(typeof o.cardId === "string" ? { cardId: o.cardId } : {}),
      projectSlug: o.projectSlug,
      title: o.title,
      ...(o.review === true ? { review: true } : {}),
      ...(typeof o.doneAt === "string" ? { doneAt: o.doneAt } : {}),
    }];
  });
}

export type RunCoachActionResult = { ok: true } | { ok: false; reason: "not_found" | "done" | "not_allowed" | "failed"; message?: string };

// Someone outside the team takes an open card through the board's own claim
// (it notifies the leads and logs it). Passed in by the server action, which
// owns the session claimCard reads.
export type ClaimCard = (cardId: string) => Promise<{ ok?: boolean; error?: string }>;

/** A person pressed button `index` under coach message `messageId`. */
export async function runCoachAction(userId: string, messageId: string, index: number, claimCard: ClaimCard): Promise<RunCoachActionResult> {
  const message = await prisma.coachMessage.findFirst({ where: { id: messageId, userId, role: "COACH" }, select: { id: true, actions: true } });
  const actions = readCoachActions(message?.actions);
  const action = Number.isInteger(index) ? actions[index] : undefined;
  if (!message || !action) return { ok: false, reason: "not_found" };
  if (action.doneAt) return { ok: false, reason: "done" };

  if (action.kind === "add_todo") {
    // Checked again on press: still a member, the card still in the project.
    const project = await prisma.project.findUnique({ where: { slug: action.projectSlug }, select: { id: true } });
    if (!project) return { ok: false, reason: "not_found" };
    const added = await addPersonalTodo(userId, project.id, action.title, action.cardId ?? null);
    if (!added.ok) return { ok: false, reason: added.error === "forbidden" || added.error === "card" ? "not_allowed" : "failed" };
    revalidatePath(`/projects/${action.projectSlug}/arbetsyta`);
    const next = actions.map((a, i) => (i === index ? { ...a, doneAt: new Date().toISOString() } : a));
    await prisma.coachMessage.update({ where: { id: message.id }, data: { actions: next } });
    return { ok: true };
  }

  const card = (await prisma.kanbanCard.findUnique({ where: { id: action.cardId ?? "" }, select: CARD_SELECT })) as CardRow | null;
  if (!(await check(action.kind, card, userId)) || !card) return { ok: false, reason: "not_allowed" };

  if (action.kind === "take_card") {
    if ((await isRealMember(card.project.id, userId)) && card.forMany) {
      const own = await takeForMany(card.id, userId);
      if (!own) return { ok: false, reason: "not_allowed" };
      if (own.isNew) await moveKanbanCard(own.cardId, "DOING", userId);
    } else if (await isRealMember(card.project.id, userId)) {
      // The same self-assignment as the card editor; only if it's still free.
      const res = await prisma.kanbanCard.updateMany({ where: { id: card.id, assigneeId: null }, data: { assigneeId: userId } });
      if (res.count === 0) return { ok: false, reason: "not_allowed" };
      // Taken means started: from the to-do list into Doing, through the board.
      if (card.column === "TODO" || card.column === "BACKLOG") {
        const moved = await moveKanbanCard(card.id, "DOING", userId);
        if ("error" in moved && moved.error) return { ok: false, reason: "failed", message: moved.error };
      } else {
        const updated = await prisma.kanbanCard.findUnique({ where: { id: card.id } });
        publishToKanban(card.projectSlug, { action: "updated", card: updated });
        revalidatePath(`/projects/${card.projectSlug}/tasks`);
      }
      await logActivity(card.project.id, userId, "task_claimed", { title: card.title, cardId: card.id });
    } else {
      const res = await claimCard(card.id);
      if (!res.ok) return { ok: false, reason: "failed", message: res.error };
    }
  } else {
    const moved = await moveKanbanCard(card.id, "DONE", userId);
    if ("error" in moved && moved.error) return { ok: false, reason: "failed", message: moved.error };
  }

  const next = actions.map((a, i) => (i === index ? { ...a, doneAt: new Date().toISOString() } : a));
  await prisma.coachMessage.update({ where: { id: message.id }, data: { actions: next } });
  return { ok: true };
}
