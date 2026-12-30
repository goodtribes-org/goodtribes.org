import { getTranslations } from "next-intl/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isOnePlace } from "@/lib/featureFlags";
import { runProactiveModeration } from "@/lib/proactiveModeration";
import { createNotification } from "@/lib/notify";
import { isRealMember, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { documentPage, fieldKey, parseProposableField, type ProposableEntity } from "@/lib/proposableFields";
import { revisionFieldLabels } from "@/lib/projectRevisionLabels";
import { isDreamGuest } from "@/lib/projectGuests";
import { isDreamDocument } from "@/lib/projectGuestRules";
import { isOpenDream } from "@/lib/openDreamRules";
import { buildThreads, checkCommentBody, commentRecipients, reviewTargetFor, type Thread } from "@/lib/fieldCommentRules";

// Kommentarer på varje fält (#595): comments on a field of a project's
// documents, threaded, resolvable. Real members (and site admins) comment;
// whether others may on published projects is still open (epic #599).
// Guests through the guest link (#617) comment on the Dröm phase's documents
// only, and never resolve a thread. So does anyone logged in on an open
// dream (#619): that's what "Öppen för hjälp" means.

export class FieldCommentError extends Error {
  constructor(public code: "invalid" | "empty" | "too_long" | "not_allowed" | "not_found") {
    super(code);
  }
}

// Resolving, and commenting anywhere: real members and site admins.
export async function canResolveFieldThreads(projectId: string, userId: string): Promise<boolean> {
  return (await isRealMember(projectId, userId)) || (await isSiteAdmin(userId));
}

// entity given: may comment on that document's fields (a guest only on the
// Dröm phase's). Without it: on the project's documents in general.
export async function canCommentOnFields(projectId: string, userId: string, entity?: ProposableEntity): Promise<boolean> {
  if (await canResolveFieldThreads(projectId, userId)) return true;
  if (!entity || !isDreamDocument(entity)) return false;
  if (await isDreamGuest(projectId, userId)) return true;
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { openForHelpAt: true, publishedAt: true, removedAt: true, hiddenAt: true, phase: true },
  });
  return !!project && isOpenDream(project);
}

const authorSelect = { author: { select: { id: true, name: true, image: true } } } as const;

export type FieldThread = Thread<Awaited<ReturnType<typeof loadRows>>[number]>;

function loadRows(projectId: string, prefix?: string, where: Prisma.FieldCommentWhereInput = {}) {
  return prisma.fieldComment.findMany({
    where: { AND: [{ projectId, hiddenAt: null, ...(prefix ? { field: { startsWith: prefix } } : {}) }, where] },
    orderBy: { createdAt: "asc" },
    include: authorSelect,
  });
}

// A document's threads (entity given) or the whole project's. where: what the
// reader may see (threadsFor); a reply without its first comment is left out.
export async function loadFieldThreads(projectId: string, entity?: string, where?: Prisma.FieldCommentWhereInput): Promise<FieldThread[]> {
  return buildThreads(await loadRows(projectId, entity ? `${entity}.` : undefined, where));
}

type Project = { id: string; slug: string; title: string; contentLocale?: string | null };

// accessChecked: the caller has already decided the author may comment here
// (an agent key, #635, in a project open to agents); anyone else is checked.
export async function addFieldComment(input: { project: Project; field: string; body: unknown; authorId: string; parentId?: string | null; viaAssistant?: boolean; accessChecked?: boolean }) {
  const { project, authorId } = input;
  const target = parseProposableField(input.field);
  // The documents' fields; the project's own texts have their comments elsewhere.
  if (!target || target.entity === "project") throw new FieldCommentError("invalid");
  const field = fieldKey(target);
  const check = checkCommentBody(input.body);
  if (!check.ok) throw new FieldCommentError(check.error);
  if (!input.accessChecked && !(await canCommentOnFields(project.id, authorId, target.entity))) throw new FieldCommentError("not_allowed");

  let parentId: string | null = null;
  if (input.parentId) {
    const parent = await prisma.fieldComment.findUnique({ where: { id: input.parentId }, select: { id: true, projectId: true, field: true, parentId: true } });
    if (!parent || parent.projectId !== project.id || parent.field !== field) throw new FieldCommentError("not_found");
    // Replies always hang on the thread's first comment.
    parentId = parent.parentId ?? parent.id;
  }

  const comment = await prisma.fieldComment.create({
    data: { projectId: project.id, field, parentId, authorId, body: check.value, viaAssistant: !!input.viaAssistant },
    include: authorSelect,
  });

  // Where everyone may read it (#1073), it is looked at like other open words.
  if (await isOnePlace(authorId)) await runProactiveModeration({ targetType: "FieldComment", targetId: comment.id, authorId, text: check.value });

  // Who hears about it: leads, whoever is responsible for the document, and
  // everyone already in the thread.
  const reviewTarget = reviewTargetFor(target.entity);
  const [leads, review, thread] = await Promise.all([
    prisma.projectMember.findMany({ where: { projectId: project.id, role: { in: PROJECT_LEAD_ROLES } }, select: { userId: true } }),
    reviewTarget ? prisma.pageReview.findUnique({ where: { projectId_target: { projectId: project.id, target: reviewTarget } }, select: { ownerId: true } }) : null,
    parentId ? prisma.fieldComment.findMany({ where: { OR: [{ id: parentId }, { parentId }] }, select: { authorId: true } }) : [],
  ]);
  const recipients = commentRecipients({ authorId, leadIds: leads.map((l) => l.userId), ownerId: review?.ownerId ?? null, participantIds: thread.map((c) => c.authorId) });
  if (recipients.length) {
    const locale = project.contentLocale ?? "sv";
    const [t, labelOf] = await Promise.all([getTranslations({ locale, namespace: "FieldComments" }), revisionFieldLabels(locale)]);
    const title = t(parentId ? "notifyReply" : "notifyNew", {
      name: comment.author.name ?? t("someone"),
      field: labelOf(field),
      project: project.title,
      via: input.viaAssistant ? t("viaAssistantSuffix") : "",
    });
    const url = `/projects/${project.slug}${documentPage(target.entity)}#c-${parentId ?? comment.id}`;
    await Promise.all(recipients.map((userId) => createNotification({ userId, type: "field_comment", title, body: check.value.slice(0, 280), url })));
  }
  return comment;
}

// Resolve or reopen a thread: any real member of the project.
export async function setFieldThreadResolved(commentId: string, userId: string, resolved: boolean) {
  const comment = await prisma.fieldComment.findUnique({ where: { id: commentId }, select: { id: true, parentId: true, projectId: true } });
  if (!comment) throw new FieldCommentError("not_found");
  if (!(await canResolveFieldThreads(comment.projectId, userId))) throw new FieldCommentError("not_allowed");
  const rootId = comment.parentId ?? comment.id;
  await prisma.fieldComment.update({
    where: { id: rootId },
    data: resolved ? { resolvedAt: new Date(), resolvedById: userId } : { resolvedAt: null, resolvedById: null },
  });
  return { rootId, projectId: comment.projectId };
}
