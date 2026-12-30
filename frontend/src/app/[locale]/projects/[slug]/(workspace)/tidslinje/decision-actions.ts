"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  addReaction,
  answerDecision,
  changeDecision,
  createDecision,
  getDecisionView,
  toggleSupport,
  type DecisionResult,
  type DecisionTarget,
  type DecisionView,
} from "@/lib/decisions";
import { isRealMember } from "@/lib/authz";
import { cardPhaseFor, isStepOf } from "@/lib/phaseWork";
import { createCard } from "../kanban/actions";
import { linkCardAwaitingDecision } from "@/lib/cardAwaiting";
import { applyFounderVeto, type UseVetoResult } from "@/lib/founderVeto";

// Beslut i tidslinjen (#380). The person always comes from the session; the
// rules (who may react, answer, change) live in lib/decisions.ts.

async function me() {
  return (await auth())?.user?.id ?? null;
}

function validTarget(t: unknown): DecisionTarget | null {
  const o = (t ?? {}) as Record<string, unknown>;
  if (typeof o.decisionId === "string" && o.decisionId) return { decisionId: o.decisionId };
  if (typeof o.gateDecisionId === "string" && o.gateDecisionId) return { gateDecisionId: o.gateDecisionId };
  return null;
}

const refresh = (slug: string) => {
  revalidatePath(`/projects/${slug}/tidslinje`);
  revalidatePath(`/projects/${slug}/beslut`);
};

export async function loadDecision(target: DecisionTarget): Promise<DecisionView | null> {
  const t = validTarget(target);
  return t ? getDecisionView(t, await me()) : null;
}

export type NewDecisionResult = DecisionResult & {
  id?: string;
  /** Cards ticked under "Vilka frågor besvarar beslutet?" that could not be linked. */
  notLinked?: { id: string; title: string }[];
};

export async function newDecision(
  slug: string,
  input: { title: string; why?: string; stepKey?: string | null; answersCards?: { id: string; since: string }[] },
): Promise<NewDecisionResult> {
  const userId = await me();
  if (!userId) return { ok: false, reason: "not_member" };
  const project = await prisma.project.findUnique({ where: { slug }, select: { phase: true } });
  if (!project) return { ok: false, reason: "not_found" };
  // Tied to the project's current phase, and to one of its steps if given.
  const stepKey = isStepOf(project.phase, input.stepKey) ? input.stepKey : null;
  const res = await createDecision(userId, slug, { title: input.title, why: input.why, phase: cardPhaseFor(project.phase), stepKey });
  if (!res.ok || !res.id) return res;
  refresh(slug);

  // "Vilka frågor besvarar beslutet?" (#845): the same link a card's panel
  // makes, but only to a card that still has no link and still waits with the
  // question that was ticked. Each card that couldn't be linked is reported,
  // so nobody believes a question got an answer it didn't (Codex, PR #846).
  const ticked = Array.isArray(input.answersCards) ? input.answersCards.filter((c) => c && typeof c.id === "string" && typeof c.since === "string").slice(0, 200) : [];
  const notLinked: { id: string; title: string }[] = [];
  for (const c of ticked) {
    const r = await linkCardAwaitingDecision(c.id, userId, { kind: "decision", id: res.id }, { onlyIfUnlinked: true, waitSince: c.since });
    if (!("ok" in r)) {
      const card = await prisma.kanbanCard.findFirst({ where: { id: c.id, projectSlug: slug }, select: { title: true } });
      notLinked.push({ id: c.id, title: card?.title ?? "" });
    }
  }
  if (ticked.length) revalidatePath(`/projects/${slug}/tasks`);
  return { ...res, notLinked };
}

export async function supportDecision(slug: string, target: DecisionTarget): Promise<DecisionResult> {
  const userId = await me();
  const t = validTarget(target);
  if (!userId || !t) return { ok: false, reason: "not_member" };
  const res = await toggleSupport(userId, t);
  if (res.ok) refresh(slug);
  return res;
}

export async function reactToDecision(slug: string, target: DecisionTarget, kind: "COMMENT" | "QUESTION" | "OBJECTION", text: string): Promise<DecisionResult> {
  const userId = await me();
  const t = validTarget(target);
  if (!userId || !t || !["COMMENT", "QUESTION", "OBJECTION"].includes(kind)) return { ok: false, reason: "invalid" };
  const res = await addReaction(userId, t, kind, text);
  if (res.ok) refresh(slug);
  return res;
}

export async function answerToDecision(slug: string, target: DecisionTarget, text: string): Promise<DecisionResult> {
  const userId = await me();
  const t = validTarget(target);
  if (!userId || !t) return { ok: false, reason: "not_allowed" };
  const res = await answerDecision(userId, t, text);
  if (res.ok) refresh(slug);
  return res;
}

export async function updateDecision(slug: string, decisionId: string, input: { title: string; why?: string }): Promise<DecisionResult> {
  const userId = await me();
  if (!userId || typeof decisionId !== "string") return { ok: false, reason: "not_allowed" };
  const res = await changeDecision(userId, decisionId, input);
  if (res.ok) refresh(slug);
  return res;
}

/** A card that comes out of a decision, in the decision's phase and step. Goes
 *  through the board's own createCard, so its rules (and tokens) apply. */
export async function cardFromDecision(slug: string, decisionId: string, title: string): Promise<DecisionResult> {
  const userId = await me();
  if (!userId) return { ok: false, reason: "not_member" };
  const d = await prisma.projectDecision.findUnique({ where: { id: decisionId }, select: { phase: true, stepKey: true, project: { select: { id: true, slug: true } } } });
  if (!d || d.project.slug !== slug) return { ok: false, reason: "not_found" };
  if (!(await isRealMember(d.project.id, userId))) return { ok: false, reason: "not_member" };
  const name = typeof title === "string" ? title.trim().slice(0, 200) : "";
  if (!name) return { ok: false, reason: "invalid" };
  const created = await createCard(slug, name, "TODO", undefined, undefined, undefined, undefined, undefined, undefined, "strategi", { phase: d.phase, stepKey: d.stepKey });
  if (!("cardId" in created) || !created.cardId) return { ok: false, reason: "not_allowed" };
  await prisma.kanbanCard.update({ where: { id: created.cardId }, data: { decisionId } });
  refresh(slug);
  return { ok: true };
}

/** Grundarens veto (#917): the founder pushes a decision through against its vote. */
export async function vetoDecision(slug: string, decisionId: string, reason: string): Promise<UseVetoResult> {
  const userId = await me();
  if (!userId || typeof decisionId !== "string") return { ok: false, reason: "not_founder" };
  const d = await prisma.projectDecision.findUnique({ where: { id: decisionId }, select: { project: { select: { slug: true } }, poll: { select: { id: true } } } });
  if (!d || d.project.slug !== slug) return { ok: false, reason: "not_found" };
  const res = await applyFounderVeto(userId, decisionId, reason);
  if (res.ok) {
    refresh(slug);
    if (d.poll) revalidatePath(`/projects/${slug}/polls/${d.poll.id}`);
  }
  return res;
}
