import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { markStepDoneIfCardsDone } from "@/lib/ideaStepCards";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { invalidateListCache, PROJECTS_LIST_TAG } from "@/lib/listCache";
import { publishToKanban } from "@/lib/redis";
import { isCardClaimant, isExcludedFromProject, isRealMember, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { getPriorityTokenValue } from "@/lib/priorityTokens";
import { mintCardCompletion, reverseCardTokens } from "@/lib/tokens";
import { createNotification } from "@/lib/notify";
import { GITHUB_CARD_LOCKED_MESSAGE } from "@/lib/githubSync";
import { agentUserIds } from "@/lib/aiAgents";
import { anotherLeadMustApprove } from "@/lib/assistantApprovalRules";
import { approverIn } from "@/lib/ownApproval";
import { mayFinish } from "@/lib/ownApprovalRules";
import { isMicroTask, OWN_DREAM_MESSAGE } from "@/lib/microTask";
import { closeFinishedAiHelp } from "@/lib/aiHelp";
import { logger } from "@/lib/logger";
import { FOR_MANY_MESSAGE } from "@/lib/forMany";
import { computeCardPayees } from "@/lib/payoutMath";
import { handInSeen, handInVersion } from "@/lib/taskCardRules";

async function updateStreak(userId: string, projectSlug: string) {
  const project = await prisma.project.findUnique({
    where: { slug: projectSlug },
    select: { id: true },
  });
  if (!project) return;
  const now = new Date();
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const existing = await prisma.userStreak.findUnique({
    where: { userId_projectId: { userId, projectId: project.id } },
  });
  if (!existing) {
    await prisma.userStreak.create({
      data: { userId, projectId: project.id, currentWeeks: 1, longestWeeks: 1, lastActivityAt: now },
    });
  } else {
    const isNewWeek = existing.lastActivityAt < oneWeekAgo;
    const newCurrent = isNewWeek ? existing.currentWeeks + 1 : existing.currentWeeks;
    await prisma.userStreak.update({
      where: { userId_projectId: { userId, projectId: project.id } },
      data: {
        currentWeeks: newCurrent,
        longestWeeks: Math.max(newCurrent, existing.longestWeeks),
        lastActivityAt: now,
      },
    });
  }
}

export type MoveOverrides = {
  // Reassigns which member gets credited for a subtask's completion — from
  // the payout preview dialog, when the wrong person was recorded against
  // it. Keyed by subtask id; null clears the credit for that subtask.
  subtaskCompletedBy?: Record<string, string | null>;
  // Only used as a payout override when the card has no subtasks (or none
  // credited to anyone) — the assignee-fallback case in computeCardPayees.
  assigneeId?: string | null;
};

/** What a caller holds the move to (#1000). */
export type MoveOpts = {
  /** The column the card must still be in; otherwise "gone". */
  from?: string;
  /** The hand-in the mover saw (handInVersion); otherwise "changed". */
  version?: string | null;
  /** What the lead had in front of them (handInSeen); otherwise "changed". */
  seen?: string;
  /** Handing in: what is left on the list counts as done by the mover, and the words are kept as a comment. */
  handIn?: { text: string };
};

class StaleCard extends Error {}

/**
 * A move asked for from the board, a list or the planning view. It must say
 * where the card was and which hand-in it held, or a slow drag could take back
 * what another lead has just approved (or move the next hand-in). Done pays, so
 * it must also say what the lead had in front of them.
 */
export type HeldMove = { from: string; version: string | null; seen?: string };
export async function moveFromBoard(cardId: string, newColumn: string, userId: string, overrides?: MoveOverrides, held?: { from?: unknown; version?: unknown; seen?: unknown }) {
  const { from, version, seen } = held ?? {};
  if (typeof from !== "string" || (version !== null && typeof version !== "string")) return { error: "changed" };
  if (newColumn === "DONE" && typeof seen !== "string") return { error: "changed" };
  return moveKanbanCard(cardId, newColumn, userId, overrides, { from, version, seen: typeof seen === "string" ? seen : undefined });
}

export const SELF_APPROVAL_MESSAGE = "Din assistent har arbetat på kortet, så en annan ledare godkänner det.";

export const OWN_WORK_MESSAGE = "Du har gjort uppgiften själv, så en annan ledare godkänner den.";

export async function moveKanbanCard(cardId: string, newColumn: string, userId: string, overrides?: MoveOverrides, opts: MoveOpts = {}) {
  const card = await prisma.kanbanCard.findUnique({ where: { id: cardId } });
  if (!card) return { error: "Card not found" };
  if (opts.from && card.column !== opts.from) return { error: "gone" };
  if (opts.version !== undefined && handInVersion(card) !== opts.version) return { error: "changed" };
  // A GitHub-mirrored card's column is derived from the issue's state, and this
  // path mints tokens on completion — moving one would pay out for work the app
  // does not own, and the next sync would undo the move anyway.
  if (card.source === "github") return { error: GITHUB_CARD_LOCKED_MESSAGE };
  // Open to several: the task stays where it can be taken (#1010).
  if (card.forMany && newColumn !== "BACKLOG" && newColumn !== "TODO") return { error: FOR_MANY_MESSAGE };
  // A card of one that was given back is only kept for what is written on it.
  if (card.forManyFromId && !card.assigneeId) return { error: FOR_MANY_MESSAGE };

  const project = await prisma.project.findUnique({
    where: { slug: card.projectSlug },
    select: { id: true },
  });
  if (!project) return { error: "Card not found" };

  // Same "real member or claimant of this specific open-to-public card" gate
  // used everywhere else a card is mutated (see kanban/actions.ts) — without
  // it, any logged-in user could move (and mint token payouts for) any
  // project's cards.
  const allowed = (await isRealMember(project.id, userId)) || isCardClaimant(card, userId);
  if (!allowed) return { error: "Not authorized" };

  const steps = await prisma.kanbanCardSubtask.findMany({
    where: { cardId: card.id },
    orderBy: { order: "asc" },
    select: { id: true, title: true, done: true, completedById: true },
  });
  // Handing in ticks these and no others: one added meanwhile is refused by `seen`.
  const stillOpen = opts.handIn ? steps.filter((s) => !s.done).map((s) => s.id) : [];
  const subtasks = steps.map((s) => (stillOpen.includes(s.id) ? { ...s, done: true, completedById: userId } : s));

  // A card with subtasks can't reach Review or Done until every subtask is
  // checked off — that's the only signal we have for "who actually did this".
  if ((newColumn === "REVIEW" || newColumn === "DONE") && subtasks.some((s) => !s.done)) {
    return { error: "Alla deluppgifter måste vara klara innan kortet kan flyttas dit" };
  }

  // Regular members can't move cards straight to Done — they land in Review for
  // a lead to approve. So does a lead's own work, unless they are the founder
  // or the founder lets them approve it themselves (#1113).
  let targetColumn = newColumn;
  if (newColumn === "DONE") {
    const me = await approverIn(project.id, userId);
    // Who gets paid is a lead's to change, never someone's who may only approve their own.
    if (!me.isLead) overrides = undefined;
    const may = (o?: MoveOverrides) =>
      mayFinish({ ...card, assigneeId: o?.assigneeId !== undefined ? o.assigneeId : card.assigneeId, subtasks: subtasks.map((s) => ({ completedById: o?.subtaskCompletedBy?.[s.id] !== undefined ? o.subtaskCompletedBy[s.id] : s.completedById })) }, me);
    if (card.column === "DONE" ? !me.isLead : !may(overrides)) {
      // Theirs already waits for someone else, or became theirs in the payout dialog.
      if (me.isLead && (card.column === "REVIEW" || may())) return { error: OWN_WORK_MESSAGE };
      targetColumn = "REVIEW";
    }
  }
  // Work a member's own assistant did (#590) counts only once another
  // person approves it: the member can't take it to Done themselves, even
  // as a lead (Niklas, 2026-12-09) — unless they lead the project alone,
  // when nobody else could (Niklas, 2026-12-13, #710).
  if (targetColumn === "DONE" && card.column !== "DONE" && card.viaAssistantUserId === userId) {
    const [otherLeads, agents] = await Promise.all([
      prisma.projectMember.findMany({ where: { projectId: project.id, role: { in: PROJECT_LEAD_ROLES }, userId: { not: userId } }, select: { userId: true } }),
      agentUserIds(),
    ]);
    if (anotherLeadMustApprove(otherLeads.map((m) => m.userId), agents)) {
      if (card.column === "REVIEW") return { error: SELF_APPROVAL_MESSAGE };
      targetColumn = "REVIEW";
    }
  }

  // Overrides reassign who gets paid, so every NEW target must be a real
  // project member: credit (and the tokens that follow it) can't be funneled
  // to an arbitrary account. Whoever the card already credits stays as they
  // are — a helper who took an open first task is only a follower, and the
  // payout dialog always sends the names it shows (#980). Checked before the
  // card moves, so a refused approval leaves it where it was.
  if (targetColumn === "DONE" && card.column !== "DONE" && overrides) {
    const newTargets = new Set<string>();
    const creditedNow = new Map(subtasks.map((s) => [s.id, s.completedById]));
    for (const [subtaskId, completedById] of Object.entries(overrides.subtaskCompletedBy ?? {})) {
      if (completedById && completedById !== creditedNow.get(subtaskId)) newTargets.add(completedById);
    }
    if (overrides.assigneeId && overrides.assigneeId !== card.assigneeId) newTargets.add(overrides.assigneeId);
    // Someone's own card of a task open to several pays them alone (#1010).
    const other = [...newTargets].some((id) => id !== card.assigneeId) || (overrides.assigneeId !== undefined && overrides.assigneeId !== card.assigneeId);
    if (card.forManyFromId && other) return { error: FOR_MANY_MESSAGE };

    if (newTargets.size > 0) {
      const members = await prisma.projectMember.findMany({
        where: { projectId: project.id, userId: { in: [...newTargets] }, NOT: { role: "FOLLOWER" } },
        select: { userId: true },
      });
      if (members.length < newTargets.size) return { error: "Override target is not a project member" };
    }
  }

  // "Läs drömmen" is for someone else's eyes: it isn't done until another
  // person has read it, and never pays whoever wrote the dream.
  if (targetColumn === "DONE" && card.column !== "DONE" && isMicroTask(card) && card.assigneeId !== card.createdById) {
    const credited = subtasks.map((s) => ({ completedById: overrides?.subtaskCompletedBy?.[s.id] ?? s.completedById }));
    const paid = computeCardPayees({ tokenValue: 1, subtasks: credited, assigneeId: overrides?.assigneeId !== undefined ? overrides.assigneeId : card.assigneeId, forManyFromId: card.forManyFromId });
    if (!paid.length || paid.some((p) => p.userId === card.createdById)) return { error: OWN_DREAM_MESSAGE };
  }

  const maxOrder = await prisma.kanbanCard.aggregate({
    where: { projectSlug: card.projectSlug, column: targetColumn, NOT: { id: cardId } },
    _max: { order: true },
  });

  // Token value snapshots the first time a card enters "Doing" — or "Done"
  // directly, for cards whose subtasks were all finished before ever passing
  // through Doing. A lead can still edit priority afterwards (updateCard),
  // which re-snapshots this value; already-minted ledger rows never change.
  const shouldLockPriority = (targetColumn === "DOING" || targetColumn === "DONE") && !card.priorityLockedAt;
  const tokenValue = card.lockedTokenValue ?? getPriorityTokenValue(card.priority);

  const entersReview = targetColumn === "REVIEW" && card.column !== "REVIEW";
  const landsInDone = targetColumn === "DONE" && card.column !== "DONE";
  const leavesDone = card.column === "DONE" && targetColumn !== "DONE";

  // The move and what it pays (or takes back) are one: two leads answering
  // the same card at once can't both get through (#1000). The update waits
  // for the other one and then finds the card changed.
  const result = await prisma.$transaction(async (tx) => {
    const moved = await tx.kanbanCard.updateMany({
      where: { id: cardId, column: card.column, assigneeId: card.assigneeId, priority: card.priority, lockedTokenValue: card.lockedTokenValue, handedInAt: card.handedInAt },
      data: {
        column: targetColumn,
        order: (maxOrder._max.order ?? -1) + 1,
        ...(shouldLockPriority ? { priorityLockedAt: new Date(), lockedTokenValue: tokenValue } : {}),
        // Without words an earlier comment must not stand in for them.
        ...(entersReview ? { handedInAt: new Date(), handInCommentId: null } : {}),
      },
    });
    if (moved.count === 0) throw new StaleCard();
    if (opts.seen !== undefined) {
      const [steps, words] = await Promise.all([
        tx.kanbanCardSubtask.findMany({ where: { cardId }, select: { id: true, completedById: true } }),
        // Words hidden or deleted since are no longer there to approve.
        card.handInCommentId ? tx.kanbanCardComment.count({ where: { id: card.handInCommentId, cardId, hiddenAt: null } }) : 0,
      ]);
      if (handInSeen({ ...card, handInCommentId: words ? card.handInCommentId : null, tokens: tokenValue, steps }) !== opts.seen) throw new StaleCard();
    }
    let comment: Awaited<ReturnType<typeof writeHandIn>> = null;
    if (opts.handIn) comment = await writeHandIn(tx, cardId, userId, opts.handIn.text, stillOpen, entersReview);

    let payees: { userId: string }[] = [];
    if (landsInDone) {
      const alreadyPaid = await tx.tokenLedger.count({ where: { kanbanCardId: card.id } });
      if (alreadyPaid === 0) {
        // Apply any reassignments made in the payout preview dialog — persisted
        // for real (not just this one payout) so the subtask/card keep showing
        // the corrected credit afterwards.
        let payoutSubtasks = subtasks;
        let payoutAssigneeId = card.assigneeId;

        if (overrides?.subtaskCompletedBy) {
          const reassignments = Object.entries(overrides.subtaskCompletedBy);
          for (const [subtaskId, completedById] of reassignments) {
            await tx.kanbanCardSubtask.update({ where: { id: subtaskId }, data: { completedById } });
          }
          const bySubtaskId = new Map(reassignments);
          payoutSubtasks = subtasks.map((s) => (bySubtaskId.has(s.id) ? { ...s, completedById: bySubtaskId.get(s.id)! } : s));
        }

        if (overrides?.assigneeId !== undefined && !payoutSubtasks.some((s) => s.completedById)) {
          payoutAssigneeId = overrides.assigneeId;
          if (overrides.assigneeId !== card.assigneeId) {
            await tx.kanbanCard.update({ where: { id: card.id }, data: { assigneeId: overrides.assigneeId } });
          }
        }

        payees = await mintCardCompletion(tx, {
          card: { id: card.id, projectSlug: card.projectSlug, title: card.title, priority: card.priority, createdById: card.createdById, viaAssistantUserId: card.viaAssistantUserId, forManyFromId: card.forManyFromId },
          tokenValue,
          subtasks: payoutSubtasks,
          assigneeId: payoutAssigneeId,
          approverId: userId,
        });
      }
    }
    // Moving a card back out of Done means its completion no longer stands —
    // any tokens it paid out are reversed so re-completing it later mints a
    // fresh payout instead of leaving the original one to stand unearned.
    const revokedUserIds = leavesDone ? await reverseCardTokens(tx, card.id) : [];
    return { updated: await tx.kanbanCard.findUniqueOrThrow({ where: { id: cardId } }), comment, payees, revokedUserIds };
  }).catch((e) => {
    if (e instanceof StaleCard) return null;
    throw e;
  });
  if (!result) {
    const now = await prisma.kanbanCard.findUnique({ where: { id: cardId }, select: { column: true } });
    return { error: now?.column === card.column ? "changed" : "gone" };
  }
  const { updated, comment, payees, revokedUserIds } = result;

  await updateStreak(userId, card.projectSlug);

  // Tokens mint the moment a card actually lands in Done — a lead moving it
  // there (directly, or approving it out of Review) is the approval act.
  if (landsInDone) {
    await closeFinishedAiHelp({ cardId }).catch((e) => logger.error("ai help: not closed", { cardId, error: String(e) }));
    // The last of a step's cards in Done: the step is done (#200).
    if (project) await markStepDoneIfCardsDone(project.id, card, userId);
    // An agent's share lands with Stiftelsen GoodTribes (payeeFor in
    // lib/tokens.ts): neither is a person who reads notices, so only people
    // hear about their tokens (Codex, a5b6dd08).
    const { isAgentEmail } = await import("@/lib/aiAgents");
    const payeeEmails = new Map(
      (await prisma.user.findMany({ where: { id: { in: payees.map((p) => p.userId) } }, select: { id: true, email: true } })).map((u) => [u.id, u.email]),
    );
    for (const payee of payees.filter((p) => !isAgentEmail(payeeEmails.get(p.userId)))) {
      await createNotification({
        userId: payee.userId,
        type: "card_tokens_awarded",
        title: `Du fick Tribe Tokens för ”${card.title}”`,
        url: `/projects/${card.projectSlug}/tokens`,
      });
    }
    if (card.openToPublic) await joinAfterFirstTask(project.id, card.id);
  }

  for (const revokedUserId of revokedUserIds) {
    await createNotification({
      userId: revokedUserId,
      type: "card_tokens_revoked",
      title: `Tribe Tokens för ”${card.title}” togs tillbaka när kortet lämnade Klart`,
      url: `/projects/${card.projectSlug}/tokens`,
    });
  }

  // Handed in: the leads are the ones who can approve it, so tell them.
  // Best-effort — never undoes the move.
  if (targetColumn === "REVIEW" && card.column !== "REVIEW" && card.column !== "DONE") {
    await notifyHandedIn(project.id, card, userId).catch(() => {});
  }

  if (targetColumn !== card.column) {
    if (project) {
      if (targetColumn === "DONE") {
        await logActivity(project.id, userId, "task_completed", { title: card.title, cardId: card.id, description: card.description, subtasks });
      } else {
        await logActivity(project.id, userId, "task_moved", { title: card.title, cardId: card.id, fromColumn: card.column, toColumn: targetColumn });
      }
    }
  }

  publishToKanban(card.projectSlug, { action: "moved", card: updated });

  revalidatePath(`/projects/${card.projectSlug}/kanban`);
  revalidatePath(`/projects/${card.projectSlug}/tasks`);
  revalidatePath(`/projects/${card.projectSlug}/tokens`);

  return { ok: true, card: updated, comment };
}

// The words and the ticked steps go in with the move, so a hand-in that
// loses to another leaves nothing behind.
async function writeHandIn(tx: Prisma.TransactionClient, cardId: string, userId: string, text: string, stepIds: string[], entersReview: boolean) {
  await tx.kanbanCardSubtask.updateMany({ where: { cardId, id: { in: stepIds } }, data: { done: true, completedById: userId, completedAt: new Date() } });
  if (!text) return null;
  const comment = await tx.kanbanCardComment.create({ data: { cardId, authorId: userId, body: text }, include: { author: { select: { id: true, name: true } } } });
  if (entersReview) await tx.kanbanCard.update({ where: { id: cardId }, data: { handInCommentId: comment.id } });
  return comment;
}

// The text is Swedish like the board's other notices (cardHelp.ts): the move
// runs in an API route, which has no language of its own.
async function notifyHandedIn(projectId: string, card: { id: string; title: string; projectSlug: string }, userId: string) {
  const [leads, sender] = await Promise.all([
    prisma.projectMember.findMany({
      where: { projectId, role: { in: PROJECT_LEAD_ROLES }, userId: { not: userId } },
      select: { userId: true },
    }),
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
  ]);
  for (const lead of leads) {
    await createNotification({
      userId: lead.userId,
      type: "card_handed_in",
      title: `${sender?.name ?? "Någon"} har skickat in ”${card.title}”. Titta och godkänn.`,
      url: `/projects/${card.projectSlug}/tasks?card=${card.id}`,
    });
  }
}

// A helper's first task landed in Done: they are in the team from then on
// (Niklas, 2026-12-30). A lead approved it, which is the yes. Someone who has
// been in the team before, or was told no, isn't let in again by a task: then
// the leads are asked (#284). Best-effort, never undoes the move.
async function joinAfterFirstTask(projectId: string, cardId: string) {
  try {
    const card = await prisma.kanbanCard.findUnique({ where: { id: cardId }, select: { assigneeId: true, projectSlug: true } });
    const helperId = card?.assigneeId;
    if (!helperId || (await isRealMember(projectId, helperId)) || (await isExcludedFromProject(helperId, projectId))) return;
    const [before, refused] = await Promise.all([
      prisma.activityEvent.findFirst({ where: { projectId, userId: helperId, type: "member_joined" }, select: { id: true } }),
      prisma.projectJoinRequest.findFirst({ where: { projectId, userId: helperId, status: "rejected" }, select: { id: true } }),
    ]);
    if (before || refused) return await suggestInvite(projectId, card.projectSlug, helperId);

    const followed = await prisma.projectMember.updateMany({ where: { projectId, userId: helperId, role: "FOLLOWER" }, data: { role: "MEMBER" } });
    if (!followed.count && !(await prisma.projectMember.createMany({ data: { projectId, userId: helperId, role: "MEMBER" }, skipDuplicates: true })).count) return;
    // A request to join that was waiting has got its answer.
    await prisma.projectJoinRequest.updateMany({ where: { projectId, userId: helperId, status: "pending" }, data: { status: "approved" } });
    invalidateListCache(PROJECTS_LIST_TAG);
    await logActivity(projectId, helperId, "member_joined");
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { title: true } });
    const { getTranslations } = await import("next-intl/server");
    const t = await getTranslations("FirstTasks");
    await createNotification({ userId: helperId, type: "added_to_project", title: t("notifyJoinedByTask", { project: project?.title ?? "" }), url: `/projects/${card.projectSlug}` });
  } catch (e) {
    logger.error("first task: helper not added to the team", { cardId, error: String(e) });
  }
}

// Once per helper and project.
async function suggestInvite(projectId: string, projectSlug: string, helperId: string) {
  const url = `/projects/${projectSlug}/members?helper=${helperId}`;
  if (await prisma.notification.findFirst({ where: { type: "first_task_invite", url }, select: { id: true } })) return;
  const [helper, project, leads] = await Promise.all([
    prisma.user.findUnique({ where: { id: helperId }, select: { name: true } }),
    prisma.project.findUnique({ where: { id: projectId }, select: { title: true } }),
    prisma.projectMember.findMany({ where: { projectId, role: { in: [...PROJECT_LEAD_ROLES] } }, select: { userId: true } }),
  ]);
  const { getTranslations } = await import("next-intl/server");
  const t = await getTranslations("FirstTasks");
  const title = t("notifyInvite", { name: helper?.name ?? t("someone"), project: project?.title ?? "" });
  await Promise.all(leads.map((l) => createNotification({ userId: l.userId, type: "first_task_invite", title, url })));
}
