import { prisma } from "@/lib/prisma";
import { hasOrgRole, ORG_LEAD_ROLES } from "@/lib/org-authz";
import { offerChain, publicProjectLink, type DeliveryKind } from "@/lib/resourceOfferRules";

// L6 (#882): an organisation follows the resources it offered to projects.
// Who may: the organisation's owners and admins, checked on every request
// (a representative who has left sees nothing). Not site admins: following
// and confirming ("Stämmer") is acting for the organisation, which an
// administrator without a role in it can't do (Codex, c51ae719). Following
// an offer never gives access to the project: the view shows the project's
// name and public page only while it is public, and only the organisation's
// own offers (never which of its people take part in the project).

export async function representsOrganisation(organisationId: string, userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  if (await hasOrgRole(organisationId, userId, ORG_LEAD_ROLES)) return true;
  // The owner, also without a member row (as organisationsToOfferFor lists them).
  return !!(await prisma.organisation.findFirst({ where: { id: organisationId, ownerId: userId }, select: { id: true } }));
}

/** The organisations a person may offer for (owner or admin). */
export async function organisationsToOfferFor(userId: string): Promise<{ id: string; name: string; slug: string }[]> {
  const rows = await prisma.organisationMember.findMany({
    where: { userId, role: { in: ORG_LEAD_ROLES } },
    select: { organisation: { select: { id: true, name: true, slug: true } } },
    orderBy: { joinedAt: "asc" },
  });
  const owned = await prisma.organisation.findMany({ where: { ownerId: userId }, select: { id: true, name: true, slug: true } });
  const seen = new Map<string, { id: string; name: string; slug: string }>();
  for (const o of [...rows.map((r) => r.organisation), ...owned]) seen.set(o.id, o);
  return [...seen.values()];
}

export type OrgOfferView = {
  id: string;
  /** Null while the project isn't public: nothing of it is shared then. */
  needTitle: string | null;
  project: { slug: string; title: string } | null;
  quantity: number | null;
  offeredAt: Date;
  chain: ReturnType<typeof offerChain>;
  steps: { id: string; kind: DeliveryKind; quantity: number | null; note: string | null; at: Date; confirmedAt: Date | null }[];
};

export async function listOrganisationOffers(organisationId: string): Promise<OrgOfferView[]> {
  const offers = await prisma.projectResourceOffer.findMany({
    where: { organisationId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      quantity: true,
      createdAt: true,
      need: { select: { title: true, project: { select: { slug: true, title: true, publishedAt: true, hiddenAt: true, removedAt: true } } } },
      deliveries: { orderBy: { createdAt: "asc" }, select: { id: true, kind: true, quantity: true, note: true, createdAt: true, orgConfirmedAt: true } },
    },
  });
  // Only what the project shares: while it is a draft, hidden or removed, the
  // organisation keeps its own numbers but sees no new text from the project
  // (the need's title and the notes, which are marked "Delas med …" when
  // written). Codex, c51ae719.
  return offers.map((o) => {
    const project = publicProjectLink(o.need.project);
    return {
      id: o.id,
      needTitle: project ? o.need.title : null,
      project,
      quantity: o.quantity,
      offeredAt: o.createdAt,
      chain: offerChain(o.quantity, o.deliveries),
      steps: o.deliveries.map((d) => ({ id: d.id, kind: d.kind, quantity: d.quantity, note: project ? d.note : null, at: d.createdAt, confirmedAt: d.orgConfirmedAt })),
    };
  });
}
