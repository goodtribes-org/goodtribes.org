import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notify";
import { PROJECT_LEAD_ROLES } from "@/lib/authz";
import { isAgentEmail } from "@/lib/aiAgents";
import { documentPage } from "@/lib/proposableFields";
import { revisionFieldLabels } from "@/lib/projectRevisionLabels";
import { commentRecipients, reviewTargetFor } from "@/lib/fieldCommentRules";

// Notis när en bekräftad ruta ändras (#913). A box that was Antagande or
// Testat becomes an Utkast when its text changes (#908); the people who
// stood behind it hear that the confirmation no longer holds: the leads,
// whoever is responsible for the document and whoever last confirmed or
// tested the box. Never the person who changed it, never an agent account.

export type UndoneConfirmation = {
  field: string;
  was: "assumption" | "tested";
  before: string;
  confirmedById: string | null;
};

type Entity = "leanCanvas" | "valueProposition" | "impactModel";

const QUOTE_MAX = 200;

function quote(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > QUOTE_MAX ? `${flat.slice(0, QUOTE_MAX - 1)}…` : flat;
}

export async function notifyConfirmationsUndone(projectId: string, entity: Entity, editorId: string, undone: UndoneConfirmation[]): Promise<void> {
  if (undone.length === 0) return;
  const reviewTarget = reviewTargetFor(entity);
  const [project, editor, leads, review] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId }, select: { slug: true, title: true, contentLocale: true } }),
    prisma.user.findUnique({ where: { id: editorId }, select: { name: true } }),
    prisma.projectMember.findMany({ where: { projectId, role: { in: PROJECT_LEAD_ROLES } }, select: { userId: true } }),
    reviewTarget ? prisma.pageReview.findUnique({ where: { projectId_target: { projectId, target: reviewTarget } }, select: { ownerId: true } }) : null,
  ]);
  if (!project) return;

  const candidates = commentRecipients({
    authorId: editorId,
    leadIds: leads.map((l) => l.userId),
    ownerId: review?.ownerId ?? null,
    participantIds: undone.flatMap((u) => (u.confirmedById ? [u.confirmedById] : [])),
  });
  if (candidates.length === 0) return;
  const people = await prisma.user.findMany({ where: { id: { in: candidates }, deletedAt: null }, select: { id: true, email: true } });
  const recipients = people.filter((p) => !isAgentEmail(p.email)).map((p) => p.id);
  if (recipients.length === 0) return;

  const locale = project.contentLocale ?? "sv";
  const [t, labelOf] = await Promise.all([getTranslations({ locale, namespace: "ConfirmedFieldChange" }), revisionFieldLabels(locale)]);
  const name = editor?.name ?? t("someone");
  const title =
    undone.length === 1
      ? t("titleOne", { name, field: labelOf(`${entity}.${undone[0].field}`), project: project.title })
      : t("titleMany", { name, count: undone.length, project: project.title });
  const body =
    undone.length === 1
      ? t(undone[0].was === "tested" ? "bodyTested" : "bodyAssumption", { before: quote(undone[0].before) })
      : t("bodyMany", { fields: undone.map((u) => labelOf(`${entity}.${u.field}`)).join(", ") });
  const url = `/projects/${project.slug}${documentPage(entity)}`;
  await Promise.all(recipients.map((userId) => createNotification({ userId, type: "field_confirmation_undone", title, body, url })));
}
