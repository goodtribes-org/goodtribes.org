"use server";

import { isBlockedCard } from "@/lib/firstTasks";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { estimateTask } from "@/lib/taskEstimate";
import { logActivity } from "@/lib/activity";
import { isRealMember, isCardClaimant, hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { createNotification } from "@/lib/notify";
import { isValidCategory } from "@/lib/kanbanCategories";
import { publishToKanban } from "@/lib/redis";
import { approverIn } from "@/lib/ownApproval";
import { handInCard } from "@/lib/handIn";
import { withoutQuestion } from "@/lib/cardAwaitingRules";
import { isForOthers, OWN_DREAM } from "@/lib/microTask";
import { moveFromBoard, moveKanbanCard, type HeldMove, type MoveOverrides } from "@/lib/kanbanMove";
import {
  assertNotGithubCard,
  assertNotGithubSubtask,
  GITHUB_CARD_LOCKED_MESSAGE,
} from "@/lib/githubSync";
import { getPriorityTokenValue } from "@/lib/priorityTokens";
import { FOR_MANY, giveBackForMany } from "@/lib/forMany";
import { takeFirstTask } from "@/app/[locale]/projects/[slug]/first-task-actions";
import { cardPhaseFor, validCardStep, type CardStep } from "@/lib/phaseWork";
import { findCardTemplate, templateStepFor } from "@/lib/cardTemplates";

// Who may work on a card: the project's real members, or whoever took this
// open one. Being logged in is not enough.
async function mayWorkOn(card: { projectSlug: string; assigneeId: string | null; openToPublic: boolean }, userId: string): Promise<boolean> {
  if (isCardClaimant(card, userId)) return true;
  const project = await prisma.project.findUnique({ where: { slug: card.projectSlug }, select: { id: true } });
  return !!project && isRealMember(project.id, userId);
}

async function isProjectLead(projectSlug: string, userId: string): Promise<boolean> {
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) return false;
  return hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES);
}

export async function createCard(
  projectSlug: string,
  title: string,
  column: string,
  description?: string,
  dueDate?: string,
  priority?: string,
  assigneeId?: string,
  startDate?: string,
  subtasks?: string[],
  category?: string,
  // Omitted = the project's current phase; null = not tied to a phase.
  step?: CardStep | null,
  // Mallar för kort (#479): a card from a template is tied to the template's
  // step in the project's current phase, when it has one there.
  templateKey?: string,
  // Why it is needed (shown on the card), and whether anyone may take it
  // (leads only, like setCardOpenToPublic).
  extra?: { why?: string; openToPublic?: boolean },
) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };
  if (!title.trim()) return { error: "Title required" };
  if (category && !isValidCategory(category)) return { error: "Unknown category" };

  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true, phase: true } });
  if (!project || !(await isRealMember(project.id, session.user.id))) return { error: "Only project members can add tasks" };
  if (assigneeId && !(await isRealMember(project.id, assigneeId))) return { error: "Not a member of the project" };
  const template = findCardTemplate(templateKey);
  const currentPhase = project ? cardPhaseFor(project.phase) : null;
  const cardStep =
    step === undefined
      ? { phase: currentPhase, stepKey: template && currentPhase ? templateStepFor(template, currentPhase) : null }
      : validCardStep(step);
  const canSetPriority = project ? await hasProjectRole(project.id, session.user.id, PROJECT_LEAD_ROLES) : false;

  const cleanedSubtasks = subtasks?.map((t) => t.trim()).filter(Boolean) ?? [];
  // A card can't sit in Review/Done with incomplete subtasks — new subtasks are
  // never pre-completed, so creating straight into either column would be an
  // instant loophole around that rule.
  const effectiveColumn = (column === "REVIEW" || column === "DONE") && cleanedSubtasks.length > 0 ? "TODO" : column;

  const maxOrder = await prisma.kanbanCard.aggregate({
    where: { projectSlug, column: effectiveColumn },
    _max: { order: true },
  });

  const card = await prisma.kanbanCard.create({
    data: {
      projectSlug,
      title: title.trim(),
      column: effectiveColumn,
      order: (maxOrder._max.order ?? -1) + 1,
      createdById: session.user.id,
      description: description?.trim() || null,
      dueDate: dueDate ? new Date(dueDate) : null,
      startDate: startDate ? new Date(startDate) : null,
      priority: canSetPriority ? (priority || "normal") : "normal",
      category: category || null,
      assigneeId: assigneeId || null,
      firstTaskWhy: extra?.why?.trim().slice(0, 500) || null,
      openToPublic: canSetPriority && !!extra?.openToPublic,
      ...cardStep,
    },
  });

  if (cleanedSubtasks.length > 0) {
    await prisma.kanbanCardSubtask.createMany({
      data: cleanedSubtasks.map((t, i) => ({
        cardId: card.id,
        title: t,
        order: i,
      })),
    });
  }

  if (project) await logActivity(project.id, session.user.id, "task_created", {
    title: card.title, cardId: card.id, description: card.description,
    subtasks: cleanedSubtasks.map((title) => ({ title, done: false })),
  });

  // The time estimate is an AI call: run it after the answer, so the card
  // never waits on it (a slow or stuck model call used to hold the new card
  // back, also from the broadcast below).
  const userId = session.user.id;
  const saveEstimate = async () => {
    try {
      const est = await estimateTask(card.title, card.description, userId, project?.id ?? null);
      if (est) {
        await prisma.taskEstimate.create({
          data: { kanbanCardId: card.id, aiHours: est.hours, aiConfidence: est.confidence, aiReasoning: est.reasoning },
        });
      }
    } catch { /* an estimate is a nicety; the card stands without it */ }
  };
  try { after(saveEstimate); } catch { void saveEstimate(); } // outside a request (tests)

  // Broadcast a fully-joined card — the bare `card` from create() above has
  // no assignee/createdBy/subtasks, which is what left the SSE-delivered
  // copy without an avatar (and without subtasks) until the next reload
  // picked up the properly-joined version.
  const broadcastCard = await prisma.kanbanCard.findUnique({
    where: { id: card.id },
    include: {
      assignee: { select: { id: true, name: true, image: true } },
      createdBy: { select: { name: true, image: true } },
      subtasks: { orderBy: { order: "asc" } },
    },
  });
  publishToKanban(projectSlug, { action: "created", card: broadcastCard });

  revalidatePath(`/projects/${projectSlug}/kanban`);
  revalidatePath(`/projects/${projectSlug}/tasks`);
  // The board also adds the card from this answer, so the person who made it
  // sees it even when the live connection missed the broadcast.
  return { cardId: card.id, card: broadcastCard };
}

export async function promoteSubtaskToCard(subtaskId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const subtask = await prisma.kanbanCardSubtask.findUnique({
    where: { id: subtaskId },
    include: { card: true },
  });
  if (!subtask) return { error: "Subtask not found" };
  const locked = await assertNotGithubSubtask(subtaskId);
  if (locked) return { error: locked };
  if (!(await mayWorkOn(subtask.card, session.user.id))) return { error: "Not authorized to update this card" };
  if (subtask.card.forManyFromId) return { error: FOR_MANY };

  const maxOrder = await prisma.kanbanCard.aggregate({
    where: { projectSlug: subtask.card.projectSlug, column: subtask.card.column },
    _max: { order: true },
  });

  const newCard = await prisma.kanbanCard.create({
    data: {
      projectSlug: subtask.card.projectSlug,
      title: subtask.title,
      column: subtask.card.column,
      order: (maxOrder._max.order ?? -1) + 1,
      createdById: session.user.id,
      priority: subtask.card.priority,
      category: subtask.card.category,
      phase: subtask.card.phase,
      stepKey: subtask.card.stepKey,
    },
  });

  await prisma.kanbanCardSubtask.delete({ where: { id: subtaskId } });

  revalidatePath(`/projects/${subtask.card.projectSlug}/kanban`);
  revalidatePath(`/projects/${subtask.card.projectSlug}/tasks`);
  return { card: newCard };
}

export async function deleteSubtask(subtaskId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const subtask = await prisma.kanbanCardSubtask.findUnique({
    where: { id: subtaskId },
    include: { card: { select: { projectSlug: true, createdById: true } } },
  });
  if (!subtask) return { error: "Subtask not found" };
  const locked = await assertNotGithubSubtask(subtaskId);
  if (locked) return { error: locked };

  if (subtask.card.createdById !== session.user.id && !(await isProjectLead(subtask.card.projectSlug, session.user.id))) {
    return { error: "Not authorized" };
  }

  await prisma.kanbanCardSubtask.delete({ where: { id: subtaskId } });
  revalidatePath(`/projects/${subtask.card.projectSlug}/kanban`);
  return { ok: true };
}

export async function updateSubtaskTitle(subtaskId: string, title: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const subtask = await prisma.kanbanCardSubtask.findUnique({
    where: { id: subtaskId },
    include: { card: { select: { projectSlug: true, assigneeId: true, openToPublic: true } } },
  });
  if (!subtask) return { error: "Subtask not found" };
  const locked = await assertNotGithubSubtask(subtaskId);
  if (locked) return { error: locked };
  if (!(await mayWorkOn(subtask.card, session.user.id))) return { error: "Not authorized to update this card" };

  await prisma.kanbanCardSubtask.update({
    where: { id: subtaskId },
    data: { title: title.trim() },
  });
  revalidatePath(`/projects/${subtask.card.projectSlug}/kanban`);
  return { ok: true };
}

export async function addSubtask(cardId: string, title: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const card = await prisma.kanbanCard.findUnique({
    where: { id: cardId },
    select: { projectSlug: true, assigneeId: true, openToPublic: true },
  });
  if (!card) return { error: "Card not found" };
  const locked = await assertNotGithubCard(cardId);
  if (locked) return { error: locked };
  if (!(await mayWorkOn(card, session.user.id))) return { error: "Not authorized to update this card" };

  const maxOrder = await prisma.kanbanCardSubtask.aggregate({
    where: { cardId },
    _max: { order: true },
  });

  const subtask = await prisma.kanbanCardSubtask.create({
    data: { cardId, title: title.trim(), order: (maxOrder._max.order ?? -1) + 1 },
  });

  revalidatePath(`/projects/${card.projectSlug}/kanban`);
  revalidatePath(`/projects/${card.projectSlug}/tasks`);
  return { subtask };
}

export async function addComment(cardId: string, body: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const card = await prisma.kanbanCard.findUnique({
    where: { id: cardId },
    select: { projectSlug: true, assigneeId: true, openToPublic: true, project: { select: { id: true } } },
  });
  if (!card) return { error: "Card not found" };

  const allowed = (await isRealMember(card.project.id, session.user.id)) || isCardClaimant(card, session.user.id);
  if (!allowed) return { error: "Not a project member" };

  const comment = await prisma.kanbanCardComment.create({
    data: { cardId, authorId: session.user.id, body },
    include: { author: { select: { id: true, name: true } } },
  });

  revalidatePath(`/projects/${card.projectSlug}/kanban`);
  revalidatePath(`/projects/${card.projectSlug}/tasks`);
  revalidatePath("/");
  revalidatePath("/feed");
  return { comment };
}

export async function toggleCardCommentLike(commentId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const comment = await prisma.kanbanCardComment.findUnique({
    where: { id: commentId },
    select: { card: { select: { projectSlug: true, assigneeId: true, openToPublic: true, project: { select: { id: true } } } } },
  });
  if (!comment) return { error: "Comment not found" };

  const allowed = (await isRealMember(comment.card.project.id, session.user.id)) || isCardClaimant(comment.card, session.user.id);
  if (!allowed) return { error: "Not a project member" };

  const existing = await prisma.feedLike.findUnique({
    where: {
      userId_targetType_targetId: {
        userId: session.user.id,
        targetType: "kanbanCardComment",
        targetId: commentId,
      },
    },
  });

  if (existing) {
    await prisma.feedLike.delete({ where: { id: existing.id } });
  } else {
    await prisma.feedLike.create({
      data: { userId: session.user.id, targetType: "kanbanCardComment", targetId: commentId },
    });
  }

  revalidatePath(`/projects/${comment.card.projectSlug}/kanban`);
  revalidatePath(`/projects/${comment.card.projectSlug}/tasks`);
  revalidatePath("/");
  revalidatePath("/feed");
  return { ok: true };
}

export async function toggleCardLike(cardId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const card = await prisma.kanbanCard.findUnique({
    where: { id: cardId },
    select: { projectSlug: true, assigneeId: true, openToPublic: true, project: { select: { id: true } } },
  });
  if (!card) return { error: "Card not found" };

  const allowed = (await isRealMember(card.project.id, session.user.id)) || isCardClaimant(card, session.user.id);
  if (!allowed) return { error: "Not a project member" };

  const existing = await prisma.feedLike.findUnique({
    where: {
      userId_targetType_targetId: {
        userId: session.user.id,
        targetType: "kanbanCard",
        targetId: cardId,
      },
    },
  });

  if (existing) {
    await prisma.feedLike.delete({ where: { id: existing.id } });
  } else {
    await prisma.feedLike.create({
      data: { userId: session.user.id, targetType: "kanbanCard", targetId: cardId },
    });
  }

  revalidatePath(`/projects/${card.projectSlug}/kanban`);
  revalidatePath(`/projects/${card.projectSlug}/tasks`);
  return { ok: true };
}

export async function deleteComment(commentId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const comment = await prisma.kanbanCardComment.findUnique({
    where: { id: commentId },
    include: { card: { select: { projectSlug: true } } },
  });
  if (!comment) return { error: "Comment not found" };
  if (comment.authorId !== session.user.id) return { error: "Not authorized" };

  await prisma.kanbanCardComment.delete({ where: { id: commentId } });
  revalidatePath(`/projects/${comment.card.projectSlug}/kanban`);
  revalidatePath(`/projects/${comment.card.projectSlug}/tasks`);
  revalidatePath("/");
  revalidatePath("/feed");
}

/** "Något saknas" (#990): a lead sends a handed-in card back and says what is missing. */
/** A lead approves what they have read (#1000): refused when it has changed since, or another lead got there first. */
export async function approveHandIn(cardId: string, seen: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };
  const card = await prisma.kanbanCard.findUnique({ where: { id: cardId }, select: { project: { select: { id: true } } } });
  const me = card && (await approverIn(card.project.id, session.user.id));
  // Whether they may approve this very card, the board's own move decides (#1113).
  if (!me || !(me.isLead || me.mayOwn)) return { error: "Not authorized" };
  return moveKanbanCard(cardId, "DONE", session.user.id, undefined, { from: "REVIEW", seen: String(seen) });
}

/** "Jag är klar" on the card itself, where the steps still open are shown first (lib/handIn.ts). */
export async function handInFromCard(cardId: string, text: string, seen: string, overrides?: MoveOverrides) {
  const session = await auth();
  if (!session?.user?.id) return { ok: false as const, error: "Not logged in" };
  return handInCard(cardId, session.user.id, text, { tickSteps: true, seen: String(seen), overrides });
}

/** The card as it is now, after an answer was refused because it had changed (#1000). For the team, and whoever has it. */
export async function loadCardNow(cardId: string) {
  const session = await auth();
  if (!session?.user?.id) return null;
  const card = await prisma.kanbanCard.findUnique({
    where: { id: cardId },
    include: {
      project: { select: { id: true } },
      assignee: { select: { id: true, name: true, image: true } },
      createdBy: { select: { id: true, name: true, image: true } },
      subtasks: { orderBy: { order: "asc" } },
      comments: { where: { hiddenAt: null }, orderBy: { createdAt: "asc" }, include: { author: { select: { id: true, name: true } } } },
    },
  });
  if (!card) return null;
  const inside = await isRealMember(card.project.id, session.user.id);
  if (!inside && !isCardClaimant(card, session.user.id)) return null;
  const { project: _project, ...rest } = card;
  return inside ? rest : withoutQuestion(rest);
}

export async function sendBackCard(cardId: string, text: string, seen: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };
  const userId = session.user.id;
  const body = text.trim();
  if (!body) return { error: "Empty" };

  const card = await prisma.kanbanCard.findUnique({ where: { id: cardId }, select: { projectSlug: true, title: true, assigneeId: true } });
  if (!card) return { error: "Card not found" };
  if (!(await isProjectLead(card.projectSlug, userId))) return { error: "Not authorized" };

  const moved = await moveKanbanCard(cardId, "DOING", userId, undefined, { from: "REVIEW", seen: String(seen) });
  if ("error" in moved) return { error: moved.error };
  const added = await addComment(cardId, body);
  if ("error" in added) return { error: added.error };
  if (card.assigneeId && card.assigneeId !== userId) {
    // Swedish like the board's other notices (notifyHandedIn). Never undoes the move.
    await createNotification({
      userId: card.assigneeId,
      type: "card_sent_back",
      title: `Något saknas i ”${card.title}”: ${body.length > 140 ? `${body.slice(0, 139)}…` : body}`,
      url: `/projects/${card.projectSlug}/tasks?card=${cardId}`,
    }).catch(() => {});
  }
  return { ok: true as const, comment: added.comment };
}

export async function toggleSubtask(subtaskId: string, done: boolean) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };
  const userId = session.user.id;

  const subtask = await prisma.kanbanCardSubtask.findUnique({
    where: { id: subtaskId },
    include: {
      card: {
        select: { id: true, projectSlug: true, column: true, assigneeId: true, openToPublic: true, forMany: true, forManyFromId: true, project: { select: { id: true } } },
      },
    },
  });
  if (!subtask) return { error: "Subtask not found" };
  // The task itself is never worked on, and one's own card of it only by its owner.
  if (subtask.card.forMany || (subtask.card.forManyFromId && subtask.card.assigneeId !== userId)) return { error: FOR_MANY };
  const locked = await assertNotGithubSubtask(subtaskId);
  if (locked) return { error: locked };


  const allowed = (await isRealMember(subtask.card.project.id, userId)) || isCardClaimant(subtask.card, userId);
  if (!allowed) return { error: "Not authorized to update this card" };

  await prisma.kanbanCardSubtask.update({
    where: { id: subtaskId },
    data: { done, completedById: done ? userId : null, completedAt: done ? new Date() : null },
  });

  revalidatePath(`/projects/${subtask.card.projectSlug}/kanban`);
  revalidatePath(`/projects/${subtask.card.projectSlug}/tasks`);

  // Whoever checks off the last remaining subtask sends the card to Review —
  // that's the signal that "who did what" is now fully attributed.
  if (done && !["REVIEW", "DONE"].includes(subtask.card.column)) {
    const remaining = await prisma.kanbanCardSubtask.count({ where: { cardId: subtask.card.id, done: false } });
    if (remaining === 0) {
      await moveKanbanCard(subtask.card.id, "REVIEW", userId);
    }
  }
}

export async function updateCard(
  cardId: string,
  data: { title?: string; description?: string | null; dueDate?: string | null; startDate?: string | null; priority?: string; assigneeId?: string | null; category?: string | null; step?: CardStep | null },
) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };
  const userId = session.user.id;

  const card = await prisma.kanbanCard.findUnique({ where: { id: cardId } });
  if (!card) return { error: "Card not found" };
  if (card.source === "github") return { error: GITHUB_CARD_LOCKED_MESSAGE };
  if (!(await mayWorkOn(card, userId))) return { error: "Not authorized to update this card" };

  const priorityChanging = data.priority !== undefined && data.priority !== card.priority;
  if (priorityChanging) {
    if (!(await isProjectLead(card.projectSlug, userId))) {
      return { error: "Only project founders/admins can set priority" };
    }
  }

  if (data.step !== undefined) {
    const project = await prisma.project.findUnique({ where: { slug: card.projectSlug }, select: { id: true } });
    if (!project || !(await isRealMember(project.id, userId))) return { error: "Only project members can change the phase" };
  }

  if (data.assigneeId && data.assigneeId !== card.assigneeId && isForOthers(card, data.assigneeId)) return { error: OWN_DREAM };
  // Open to several (#1010): nobody is given the task itself, and a card that
  // came from it never changes hands. Its owner gives it back (abandonCard).
  if (data.assigneeId !== undefined && (data.assigneeId || null) !== card.assigneeId && (card.forMany || card.forManyFromId)) return { error: FOR_MANY };

  let assigneeIsMember = false;
  if (data.assigneeId !== undefined) {
    const project = await prisma.project.findUnique({ where: { slug: card.projectSlug }, select: { id: true } });
    assigneeIsMember = project ? await isRealMember(project.id, userId) : false;
    const isFreshSelfClaim = card.openToPublic && card.assigneeId === null && data.assigneeId === userId;
    const isSelfUnclaim = card.openToPublic && card.assigneeId === userId && !data.assigneeId;
    if (!assigneeIsMember && !isFreshSelfClaim && !isSelfUnclaim) {
      return { error: "Not authorized to change the assignee" };
    }
  }

  const updated = await prisma.kanbanCard.update({
    where: { id: cardId },
    data: {
      ...(data.title !== undefined ? { title: data.title.trim() } : {}),
      ...(data.description !== undefined ? { description: data.description?.trim() || null } : {}),
      ...(data.dueDate !== undefined ? { dueDate: data.dueDate ? new Date(data.dueDate) : null } : {}),
      ...(data.startDate !== undefined ? { startDate: data.startDate ? new Date(data.startDate) : null } : {}),
      ...(data.priority !== undefined ? { priority: data.priority } : {}),
      ...(priorityChanging && card.priorityLockedAt
        ? { lockedTokenValue: getPriorityTokenValue(data.priority!) }
        : {}),
      ...(data.category !== undefined ? { category: data.category || null } : {}),
      ...(data.step !== undefined ? validCardStep(data.step) : {}),
      ...(data.assigneeId !== undefined
        ? {
            assigneeId: data.assigneeId || null,
            ...(data.assigneeId && !assigneeIsMember ? { claimedAt: new Date() } : { claimedAt: null }),
          }
        : {}),
    },
  });

  if (priorityChanging) {
    await prisma.kanbanCardPriorityChange.create({
      data: { kanbanCardId: cardId, changedById: userId, fromPriority: card.priority, toPriority: data.priority! },
    });
  }

  publishToKanban(card.projectSlug, { action: "updated", card: updated });

  revalidatePath(`/projects/${card.projectSlug}/kanban`);
  revalidatePath(`/projects/${card.projectSlug}/calendar`);
}

export async function claimCard(cardId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };
  const userId = session.user.id;

  const card = await prisma.kanbanCard.findUnique({
    where: { id: cardId },
    select: {
      id: true, projectSlug: true, title: true, createdById: true, openToPublic: true, assigneeId: true, column: true, forMany: true,
      project: { select: { id: true, members: { where: { role: { in: PROJECT_LEAD_ROLES } }, select: { userId: true } } } },
    },
  });
  if (!card) return { error: "Card not found" };
  const locked = await assertNotGithubCard(cardId);
  if (locked) return { error: locked };
  if (!card.openToPublic) return { error: "This task is not open for public claiming" };
  if (card.column === "DONE") return { error: "This task is already done" };
  if (isForOthers(card, userId)) return { error: OWN_DREAM };
  if (card.forMany) {
    // The same checks and follow-up as from the project's page.
    const own = await takeFirstTask(cardId, null);
    if ("error" in own) return { error: own.error };
    return { ok: true, card: await prisma.kanbanCard.findUnique({ where: { id: own.cardId ?? "" } }) };
  }
  if (await isBlockedCard(cardId)) return { error: "This task is waiting on another task" };
  if (await isRealMember(card.project.id, userId)) return { error: "Members should assign themselves via the card editor" };

  const result = await prisma.kanbanCard.updateMany({
    where: { id: cardId, assigneeId: null, openToPublic: true },
    data: { assigneeId: userId, claimedAt: new Date() },
  });
  if (result.count === 0) return { error: "Someone already claimed this task" };

  const updated = await prisma.kanbanCard.findUnique({ where: { id: cardId } });
  publishToKanban(card.projectSlug, { action: "updated", card: updated });
  await logActivity(card.project.id, userId, "task_claimed", { title: card.title, cardId: card.id });

  await Promise.all(
    card.project.members.map((m) =>
      createNotification({
        userId: m.userId,
        type: "task_claimed",
        title: `Someone claimed the open task "${card.title}"`,
        url: `/projects/${card.projectSlug}/tasks?card=${card.id}`,
      })
    )
  );

  revalidatePath(`/projects/${card.projectSlug}/kanban`);
  revalidatePath(`/projects/${card.projectSlug}/tasks`);
  return { ok: true, card: updated };
}

export async function abandonCard(cardId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };
  const userId = session.user.id;

  const card = await prisma.kanbanCard.findUnique({
    where: { id: cardId },
    select: { id: true, projectSlug: true, forManyFromId: true },
  });
  if (!card) return { error: "Card not found" };
  const locked = await assertNotGithubCard(cardId);
  if (locked) return { error: locked };
  if (card.forManyFromId) {
    if (!(await giveBackForMany(card, userId))) return { error: "Not your claimed task" };
    revalidatePath(`/projects/${card.projectSlug}/tasks`);
    return { ok: true, card: null };
  }

  const result = await prisma.kanbanCard.updateMany({
    where: { id: cardId, assigneeId: userId, openToPublic: true },
    data: { assigneeId: null, claimedAt: null },
  });
  if (result.count === 0) return { error: "Not your claimed task" };

  const updated = await prisma.kanbanCard.findUnique({ where: { id: cardId } });
  publishToKanban(card.projectSlug, { action: "updated", card: updated });
  revalidatePath(`/projects/${card.projectSlug}/kanban`);
  revalidatePath(`/projects/${card.projectSlug}/tasks`);
  return { ok: true, card: updated };
}

export async function setCardOpenToPublic(cardId: string, open: boolean) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const card = await prisma.kanbanCard.findUnique({ where: { id: cardId }, select: { projectSlug: true, forManyFromId: true } });
  if (!card) return { error: "Card not found" };
  const locked = await assertNotGithubCard(cardId);
  if (locked) return { error: locked };
  if (!(await isProjectLead(card.projectSlug, session.user.id))) return { error: "Not authorized" };
  if (card.forManyFromId) return { error: FOR_MANY };

  const updated = await prisma.kanbanCard.update({
    where: { id: cardId },
    data: { openToPublic: open, ...(open ? {} : { forMany: false }) },
  });

  publishToKanban(card.projectSlug, { action: "updated", card: updated });
  revalidatePath(`/projects/${card.projectSlug}/kanban`);
  revalidatePath(`/projects/${card.projectSlug}/tasks`);
  return { ok: true, card: updated };
}

export async function moveCard(cardId: string, newColumn: string, overrides?: MoveOverrides, held?: HeldMove) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  return moveFromBoard(cardId, newColumn, session.user.id, overrides, held);
}

export async function deleteCard(cardId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const card = await prisma.kanbanCard.findUnique({ where: { id: cardId } });
  if (!card) return { error: "Card not found" };
  if (card.source === "github") return { error: GITHUB_CARD_LOCKED_MESSAGE };
  if (card.createdById !== session.user.id && !(await isProjectLead(card.projectSlug, session.user.id))) {
    return { error: "Not authorized" };
  }

  await prisma.kanbanCard.delete({ where: { id: cardId } });
  publishToKanban(card.projectSlug, { action: "deleted", cardId });
  revalidatePath(`/projects/${card.projectSlug}/kanban`);
  revalidatePath(`/projects/${card.projectSlug}/tasks`);
}

// Gantt "koppla arbetsuppgifter till varandra" — cardId depends on (is
// blocked by) dependsOnId. Visual/manual only: adding an edge never touches
// dates, see GanttView. Auth mirrors updateCard's existing looseness for
// this same edit popover (logged in only, no stricter member check).
async function wouldCreateCycle(cardId: string, dependsOnId: string): Promise<boolean> {
  // BFS from dependsOnId through ITS predecessors — if we ever reach
  // cardId, adding cardId -> dependsOnId would close a cycle.
  const visited = new Set<string>();
  let frontier = [dependsOnId];
  while (frontier.length > 0) {
    if (frontier.includes(cardId)) return true;
    const rows = await prisma.kanbanCardDependency.findMany({
      where: { cardId: { in: frontier } },
      select: { dependsOnId: true },
    });
    frontier = rows.map((r) => r.dependsOnId).filter((id) => !visited.has(id));
    frontier.forEach((id) => visited.add(id));
  }
  return false;
}

export async function addCardDependency(cardId: string, dependsOnId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };
  if (cardId === dependsOnId) return { error: "A task can't depend on itself" };

  const [card, dependsOn] = await Promise.all([
    prisma.kanbanCard.findUnique({ where: { id: cardId }, select: { projectSlug: true } }),
    prisma.kanbanCard.findUnique({ where: { id: dependsOnId }, select: { projectSlug: true } }),
  ]);
  if (!card || !dependsOn) return { error: "Card not found" };
  if (card.projectSlug !== dependsOn.projectSlug) return { error: "Cards must be in the same project" };
  const locked = await assertNotGithubCard(cardId);
  if (locked) return { error: locked };

  if (await wouldCreateCycle(cardId, dependsOnId)) {
    return { error: "That would create a circular dependency" };
  }

  await prisma.kanbanCardDependency.upsert({
    where: { cardId_dependsOnId: { cardId, dependsOnId } },
    create: { cardId, dependsOnId },
    update: {},
  });

  revalidatePath(`/projects/${card.projectSlug}/kanban`);
  revalidatePath(`/projects/${card.projectSlug}/tasks`);
  revalidatePath(`/projects/${card.projectSlug}/calendar`);
  return { ok: true };
}

export async function removeCardDependency(cardId: string, dependsOnId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const card = await prisma.kanbanCard.findUnique({ where: { id: cardId }, select: { projectSlug: true } });
  if (!card) return { error: "Card not found" };
  const locked = await assertNotGithubCard(cardId);
  if (locked) return { error: locked };

  await prisma.kanbanCardDependency
    .delete({ where: { cardId_dependsOnId: { cardId, dependsOnId } } })
    .catch(() => {});

  revalidatePath(`/projects/${card.projectSlug}/kanban`);
  revalidatePath(`/projects/${card.projectSlug}/tasks`);
  revalidatePath(`/projects/${card.projectSlug}/calendar`);
  return { ok: true };
}
