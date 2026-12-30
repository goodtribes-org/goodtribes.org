import { getLocale } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { PROPOSABLE_DOCUMENTS, type DocumentEntity } from "@/lib/proposableFields";
import { loadProposableValues } from "@/lib/proposableFieldStore";
import { revisionFieldLabels } from "@/lib/projectRevisionLabels";
import ProposeChange from "@/components/ProposeChange";
import { loadPendingWork } from "@/lib/pendingWork";
import { isTeamOnlyField } from "@/lib/outsideTeam";
import { canViewDraft } from "@/lib/projectVisibility";
import PendingMarker from "@/components/PendingMarker";

// Förslag på ett av projektets dokument (#594): which fields have proposed
// changes waiting (leads see all, others their own and the open ones, each linking to
// /changes) and open comment threads (#597),
// and "Föreslå en ändring" for logged-in people who can't edit the document,
// like the canvas's blocks (#290/#592). Renders nothing when there's nothing
// to show.
// hideAgents: the page shows GoodTribes' own suggestions (#596) in a box next
// to each field, so they aren't counted here too.
export default async function DocumentProposals({ slug, entity, hideAgents = false }: { slug: string; entity: Exclude<DocumentEntity, "leanCanvas">; hideAgents?: boolean }) {
  const session = await auth();
  const userId = session?.user?.id ?? null;
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, publishedAt: true, hiddenAt: true } });
  if (!project) return null;

  const { byField } = await loadPendingWork(project.id, userId, { entity, hideAgents });
  const canPropose = !!userId && !(await hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES)) && !!project.publishedAt && !project.hiddenAt;
  if (!byField.size && !canPropose) return null;
  const inside = canPropose && (await canViewDraft(project.id, userId));

  const locale = await getLocale();
  const [labelOf, current] = await Promise.all([revisionFieldLabels(locale), canPropose ? loadProposableValues(project.id) : null]);

  // The field's own name, without the document's ("Lanseringsplan · Målgrupp" → "Målgrupp").
  const shortLabel = (field: string) => labelOf(field).split(" · ").pop() ?? field;
  const fields = current
    ? (PROPOSABLE_DOCUMENTS[entity].fields as readonly string[]).filter((f) => !isTeamOnlyField(`${entity}.${f}`) || inside).map((f) => ({ field: `${entity}.${f}`, label: shortLabel(`${entity}.${f}`), current: current(`${entity}.${f}`) }))
    : [];

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" data-document-proposals={entity}>
      {[...byField.entries()].map(([field, pending]) => (
        <span key={field} className="rounded-full border border-muted-teal/20 bg-white py-0.5 pl-2.5 pr-1">
          <PendingMarker slug={slug} pending={pending} label={shortLabel(field)} />
        </span>
      ))}
      {canPropose && fields.length > 0 && <ProposeChange slug={slug} fields={fields} variant="button" />}
    </div>
  );
}
