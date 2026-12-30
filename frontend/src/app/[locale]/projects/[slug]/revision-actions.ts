"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notify";
import { hasProjectRole, isExcludedFromProject, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { publishToKanban } from "@/lib/redis";
import { moveKanbanCard } from "@/lib/kanbanMove";
import { toDisplayPhase, type ProjectPhaseValue } from "@/lib/projectPhase";
import { revisionFieldLabels } from "@/lib/projectRevisionLabels";
import { checkProposal, diffForReview, MAX_PENDING_PER_PROJECT, parseRevisionField } from "@/lib/projectRevisions";
import { loadProposableValues, writeProposableField } from "@/lib/proposableFieldStore";
import { isOnePlace } from "@/lib/featureFlags";
import { runProactiveModeration } from "@/lib/proactiveModeration";
import { isTeamOnlyField } from "@/lib/outsideTeam";
import { canViewDraft } from "@/lib/projectVisibility";
import { isAgentRevision, writeAgentRevision } from "@/lib/agentRevisions";

// Föreslå en ändring (#290). Anyone logged in who isn't a lead proposes; a
// lead accepts (the field is written like their own edit) or declines. An
// accepted proposal can be credited with a card, paid through
// moveKanbanCard like every card — there is no other way to mint here.

type Result = { ok: true } | { error: string };

const MAX_REASON = 1_000;

async function sessionUser() {
  const session = await auth();
  return session?.user?.id ? { id: session.user.id, name: session.user.name ?? null } : null;
}

async function projectForRevision(where: { slug: string } | { id: string }) {
  return prisma.project.findUnique({
    where,
    select: {
      id: true, slug: true, title: true, phase: true, publishedAt: true, hiddenAt: true,
      members: { where: { role: { in: PROJECT_LEAD_ROLES } }, select: { userId: true } },
    },
  });
}


async function fieldLabel(field: string): Promise<string> {
  return (await revisionFieldLabels(await getLocale()))(field);
}

export async function proposeRevision(slug: string, field: string, value: unknown, reason: unknown): Promise<Result> {
  const user = await sessionUser();
  if (!user) return { error: "not_logged_in" };
  const target = parseRevisionField(field);
  if (!target || typeof value !== "string") return { error: "invalid" };
  const project = await projectForRevision({ slug });
  if (!project || !project.publishedAt || project.hiddenAt) return { error: "not_found" };
  // Leads edit directly; someone banned from the project doesn't propose.
  if (await hasProjectRole(project.id, user.id, PROJECT_LEAD_ROLES)) return { error: "is_lead" };
  if (await isExcludedFromProject(user.id, project.id)) return { error: "not_allowed" };
  if (isTeamOnlyField(field) && !(await canViewDraft(project.id, user.id))) return { error: "not_allowed" };
  const pending = await prisma.projectRevision.count({ where: { projectId: project.id, authorId: user.id, status: "PENDING" } });
  if (pending >= MAX_PENDING_PER_PROJECT) return { error: "too_many" };

  const current = (await loadProposableValues(project.id))(field);
  const check = checkProposal(target, value, current);
  if (!check.ok) return { error: check.error };
  const why = typeof reason === "string" && reason.trim() ? reason.trim().slice(0, MAX_REASON) : null;

  const made = await prisma.projectRevision.create({
    data: { projectId: project.id, authorId: user.id, field, baseValue: current, proposedValue: check.value, reason: why },
  });
  // Where everyone may read it (#1073), what is new in it is looked at like other open words.
  const added = diffForReview(target, current, check.value).filter((p) => p.type === "add").map((p) => p.text).join(" ");
  if (await isOnePlace(user.id)) await runProactiveModeration({ targetType: "ProjectRevision", targetId: made.id, authorId: user.id, text: `${added} ${why ?? ""}` });

  const t = await getTranslations("ProjectRevisions");
  const label = await fieldLabel(field);
  await Promise.all(
    project.members.map((m) =>
      createNotification({
        userId: m.userId,
        type: "project_revision",
        title: t("notifyNew", { name: user.name ?? t("someone"), field: label, project: project.title }),
        body: why ?? undefined,
        url: `/projects/${project.slug}/changes`,
      }),
    ),
  );
  revalidatePath(`/projects/${project.slug}/changes`);
  return { ok: true };
}

async function revisionForLead(revisionId: string, userId: string) {
  const revision = await prisma.projectRevision.findUnique({ where: { id: revisionId } });
  if (!revision || revision.status !== "PENDING") return null;
  const project = await projectForRevision({ id: revision.projectId });
  // Site admins get a founder's controls here too (requireProjectRole's allowSiteAdmin precedent).
  if (!project || !((await hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES)) || (await isSiteAdmin(userId)))) return null;
  return { revision, project };
}

// confirmChanged: the lead has seen that the text changed after the proposal
// was written (#592) — without it, a stale proposal isn't written over the
// newer text.
export async function acceptRevision(revisionId: string, note: unknown, credit: boolean, confirmChanged = false): Promise<Result> {
  const user = await sessionUser();
  if (!user) return { error: "not_logged_in" };
  const found = await revisionForLead(revisionId, user.id);
  if (!found) return { error: "not_allowed" };
  const { revision, project } = found;
  const target = parseRevisionField(revision.field);
  if (!target) return { error: "invalid" };
  if (!confirmChanged && ((await loadProposableValues(project.id))(revision.field) ?? "") !== (revision.baseValue ?? "")) return { error: "changed_since" };
  // Nobody credits themselves: accepting your own proposal (your own
  // assistant's, #592 — or a site admin's own) writes the text, no card.
  if (revision.authorId === user.id) credit = false;
  // An agent's proposal (#596) never pays anyone: no card, no tokens (#526).
  const byAgent = await isAgentRevision(revision.authorId);
  if (byAgent) credit = false;

  // Claim it first, so two leads accepting at once can't both write.
  const claimed = await prisma.projectRevision.updateMany({
    where: { id: revision.id, status: "PENDING" },
    data: { status: "ACCEPTED", decidedById: user.id, decidedAt: new Date(), decisionNote: typeof note === "string" && note.trim() ? note.trim().slice(0, MAX_REASON) : null },
  });
  if (claimed.count === 0) return { error: "already_decided" };

  if (byAgent) await writeAgentRevision(project, target, revision.proposedValue, user.id);
  else await writeProposableField(project, target, revision.proposedValue, user.id);

  const t = await getTranslations("ProjectRevisions");
  const label = await fieldLabel(revision.field);

  if (credit) {
    // The proposer wrote the improvement and did it: creator and assignee.
    // The lead approves by moving it to Done, which pays out as for any card.
    const card = await prisma.kanbanCard.create({
      data: {
        projectSlug: project.slug,
        title: t("cardTitle", { field: label }),
        description: revision.reason ?? null,
        column: "REVIEW",
        createdById: revision.authorId,
        assigneeId: revision.authorId,
        viaAssistantUserId: revision.viaAssistant ? revision.authorId : null,
        phase: toDisplayPhase(project.phase as ProjectPhaseValue),
      },
    });
    publishToKanban(project.slug, { action: "created", card });
    await prisma.projectRevision.update({ where: { id: revision.id }, data: { cardId: card.id } });
    await moveKanbanCard(card.id, "DONE", user.id);
  }

  if (!byAgent) await createNotification({
    userId: revision.authorId,
    type: "project_revision_accepted",
    title: t("notifyAccepted", { field: label, project: project.title }),
    url: `/projects/${project.slug}/changes`,
  });
  revalidatePath(`/projects/${project.slug}`, "layout");
  return { ok: true };
}

export async function declineRevision(revisionId: string, note: unknown): Promise<Result> {
  const user = await sessionUser();
  if (!user) return { error: "not_logged_in" };
  const found = await revisionForLead(revisionId, user.id);
  if (!found) return { error: "not_allowed" };
  const { revision, project } = found;
  const why = typeof note === "string" && note.trim() ? note.trim().slice(0, MAX_REASON) : null;
  const claimed = await prisma.projectRevision.updateMany({
    where: { id: revision.id, status: "PENDING" },
    data: { status: "DECLINED", decidedById: user.id, decidedAt: new Date(), decisionNote: why },
  });
  if (claimed.count === 0) return { error: "already_decided" };

  const t = await getTranslations("ProjectRevisions");
  if (!(await isAgentRevision(revision.authorId))) await createNotification({
    userId: revision.authorId,
    type: "project_revision_declined",
    title: t("notifyDeclined", { field: await fieldLabel(revision.field), project: project.title }),
    body: why ?? undefined,
    url: `/projects/${project.slug}/changes`,
  });
  revalidatePath(`/projects/${project.slug}/changes`);
  return { ok: true };
}
