"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { guardSocialAction } from "@/lib/socialActionGuard";
import { createNotification } from "@/lib/notify";
import { projectLeadIds } from "@/lib/projectConversation";
import { MAX_RESOURCE_DETAIL, MAX_RESOURCE_OFFER, MAX_RESOURCE_TITLE, MAX_RESOURCE_WHEN } from "@/lib/projectResources";
import { MAX_DELIVERY_NOTE, parseQuantity, type DeliveryKind } from "@/lib/resourceOfferRules";
import { representsOrganisation } from "@/lib/resourceOffers";

// Resurser under Stöd (#400). Leads write the needs; anyone logged in offers
// something on an open one, and the leads are told.

type Result = { ok: true } | { error: string };

async function projectFor(slug: string) {
  return prisma.project.findUnique({ where: { slug }, select: { id: true, title: true, publishedAt: true, hiddenAt: true } });
}

async function requireLead(slug: string) {
  const session = await auth();
  const userId = session?.user?.id;
  const project = await projectFor(slug);
  if (!userId || !project) return null;
  const lead = isLeadRole(await getProjectRole(project.id, userId)) || (await isSiteAdmin(userId));
  return lead ? { userId, project } : null;
}

function revalidate(slug: string) {
  revalidatePath(`/projects/${slug}/stod`);
  revalidatePath(`/projects/${slug}`);
}

export async function saveResourceNeed(slug: string, input: { id: string | null; title: string; detail: string; when: string }): Promise<Result> {
  const ctx = await requireLead(slug);
  if (!ctx) return { error: "forbidden" };
  const title = input.title.trim();
  const detail = input.detail.trim() || null;
  const when = input.when.trim() || null;
  if (!title) return { error: "empty" };
  if (title.length > MAX_RESOURCE_TITLE || (detail?.length ?? 0) > MAX_RESOURCE_DETAIL || (when?.length ?? 0) > MAX_RESOURCE_WHEN) return { error: "tooLong" };

  if (input.id) {
    const res = await prisma.projectResourceNeed.updateMany({ where: { id: input.id, projectId: ctx.project.id }, data: { title, detail, when } });
    if (res.count === 0) return { error: "notFound" };
  } else {
    const last = await prisma.projectResourceNeed.aggregate({ where: { projectId: ctx.project.id }, _max: { order: true } });
    await prisma.projectResourceNeed.create({ data: { projectId: ctx.project.id, title, detail, when, order: (last._max.order ?? 0) + 1 } });
  }
  revalidate(slug);
  return { ok: true };
}

export async function deleteResourceNeed(slug: string, id: string): Promise<Result> {
  const ctx = await requireLead(slug);
  if (!ctx) return { error: "forbidden" };
  const res = await prisma.projectResourceNeed.deleteMany({ where: { id, projectId: ctx.project.id } });
  if (res.count === 0) return { error: "notFound" };
  revalidate(slug);
  return { ok: true };
}

// "Löst" closes a need (it leaves the public list, offers are kept); it can be opened again.
export async function setResourceNeedFulfilled(slug: string, id: string, fulfilled: boolean): Promise<Result> {
  const ctx = await requireLead(slug);
  if (!ctx) return { error: "forbidden" };
  const res = await prisma.projectResourceNeed.updateMany({ where: { id, projectId: ctx.project.id }, data: { fulfilledAt: fulfilled ? new Date() : null } });
  if (res.count === 0) return { error: "notFound" };
  revalidate(slug);
  return { ok: true };
}

// ↑/↓ among the open needs, like the FAQ.
export async function moveResourceNeed(slug: string, id: string, dir: -1 | 1): Promise<Result> {
  const ctx = await requireLead(slug);
  if (!ctx) return { error: "forbidden" };
  const list = await prisma.projectResourceNeed.findMany({ where: { projectId: ctx.project.id, fulfilledAt: null }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { id: true } });
  const i = list.findIndex((n) => n.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return { ok: true };
  [list[i], list[j]] = [list[j], list[i]];
  await prisma.$transaction(list.map((n, k) => prisma.projectResourceNeed.update({ where: { id: n.id }, data: { order: k } })));
  revalidate(slug);
  return { ok: true };
}

// "Jag kan bidra": anyone logged in offers something on an open need. Only
// the leads (and the person offering) ever see it.
// L6 (#882): an owner or admin of an organisation may offer for it, with a
// quantity if they like; the organisation then follows it at /org/[slug]/resurser.
export async function offerResource(slug: string, needId: string, message: string, opts: { organisationId?: string | null; quantity?: string | null } = {}): Promise<Result> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "login" };
  const text = message.trim();
  if (!text) return { error: "empty" };
  if (text.length > MAX_RESOURCE_OFFER) return { error: "tooLong" };
  const quantity = parseQuantity(opts.quantity);
  if (quantity === "bad") return { error: "quantity" };
  const organisationId = opts.organisationId || null;
  if (organisationId && !(await representsOrganisation(organisationId, userId))) return { error: "notRepresentative" };
  const project = await projectFor(slug);
  if (!project) return { error: "notFound" };
  if (!project.publishedAt || project.hiddenAt) {
    const role = await getProjectRole(project.id, userId);
    if (!role && !(await isSiteAdmin(userId))) return { error: "notFound" };
  }
  const need = await prisma.projectResourceNeed.findFirst({ where: { id: needId, projectId: project.id, fulfilledAt: null }, select: { id: true, title: true } });
  if (!need) return { error: "notFound" };
  const guard = await guardSocialAction(userId, "comment");
  if (!guard.ok) return { error: guard.error };

  await prisma.projectResourceOffer.create({ data: { needId: need.id, userId, message: text, organisationId, quantity } });
  const name = session.user?.name ?? "Någon";
  for (const to of await projectLeadIds(project.id)) {
    if (to === userId) continue;
    await createNotification({ userId: to, type: "project_resource_offer", title: `${name} kan bidra med ${need.title}`, body: text.slice(0, 140), url: `/projects/${slug}/stod#resurs-${need.id}` });
  }
  revalidate(slug);
  return { ok: true };
}

// L6 (#882): a lead records what the project received or passed on from an
// offer, with a quantity or "unknown". A wrong row is removed and recorded
// again; the organisation's confirmation goes with the row.
export async function recordResourceDelivery(slug: string, offerId: string, input: { kind: DeliveryKind; quantity: string; note: string }): Promise<Result> {
  const ctx = await requireLead(slug);
  if (!ctx) return { error: "forbidden" };
  if (input.kind !== "RECEIVED" && input.kind !== "DISTRIBUTED") return { error: "notFound" };
  const quantity = parseQuantity(input.quantity);
  if (quantity === "bad") return { error: "quantity" };
  const note = input.note.trim() || null;
  if ((note?.length ?? 0) > MAX_DELIVERY_NOTE) return { error: "tooLong" };
  const offer = await prisma.projectResourceOffer.findFirst({ where: { id: offerId, need: { projectId: ctx.project.id } }, select: { id: true } });
  if (!offer) return { error: "notFound" };
  await prisma.projectResourceDelivery.create({ data: { offerId: offer.id, kind: input.kind, quantity, note, recordedById: ctx.userId } });
  revalidate(slug);
  return { ok: true };
}

export async function removeResourceDelivery(slug: string, deliveryId: string): Promise<Result> {
  const ctx = await requireLead(slug);
  if (!ctx) return { error: "forbidden" };
  const res = await prisma.projectResourceDelivery.deleteMany({ where: { id: deliveryId, offer: { need: { projectId: ctx.project.id } } } });
  if (res.count === 0) return { error: "notFound" };
  revalidate(slug);
  return { ok: true };
}
