import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasProjectRole, isRealMember, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { PROPOSABLE_DOCUMENTS, type DocumentEntity } from "@/lib/proposableFields";
import { loadProposableValues } from "@/lib/proposableFieldStore";
import { revisionFieldLabels } from "@/lib/projectRevisionLabels";
import { Link } from "@/i18n/navigation";
import ProposeChange from "@/components/ProposeChange";
import { agentUserIds } from "@/lib/aiAgents";

// Förslag på ett av projektets dokument (#594): which fields have proposed
// changes waiting (leads see all, others their own, each linking to /changes),
// and "Föreslå en ändring" for logged-in people who can't edit the document,
// like the canvas's blocks (#290/#592). Renders nothing when there's nothing
// to show.
// hideAgents: the page shows GoodTribes' own suggestions (#596) in a box next
// to each field, so they aren't counted here too.
export default async function DocumentProposals({ slug, entity, hideAgents = false }: { slug: string; entity: Exclude<DocumentEntity, "leanCanvas">; hideAgents?: boolean }) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, publishedAt: true, hiddenAt: true } });
  if (!project) return null;

  const isLead = await hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES);
  const seeAll = isLead || (await isSiteAdmin(userId));
  const canPropose = !isLead && !!project.publishedAt && !project.hiddenAt;
  if (!seeAll && !canPropose && !(await isRealMember(project.id, userId))) return null;

  const locale = await getLocale();
  const [rows, labelOf, t, current] = await Promise.all([
    prisma.projectRevision.findMany({
      where: { projectId: project.id, status: "PENDING", field: { startsWith: `${entity}.` }, ...(hideAgents ? { authorId: { notIn: [...(await agentUserIds())] } } : {}), ...(seeAll ? {} : { authorId: userId }) },
      orderBy: { createdAt: "asc" },
      select: { id: true, field: true },
    }),
    revisionFieldLabels(locale),
    getTranslations("ProjectRevisions"),
    canPropose ? loadProposableValues(project.id) : null,
  ]);

  const waiting = new Map<string, { count: number; firstId: string }>();
  for (const r of rows) {
    const w = waiting.get(r.field);
    waiting.set(r.field, w ? { ...w, count: w.count + 1 } : { count: 1, firstId: r.id });
  }
  if (!waiting.size && !canPropose) return null;

  // The field's own name, without the document's ("Lanseringsplan · Målgrupp" → "Målgrupp").
  const shortLabel = (field: string) => labelOf(field).split(" · ").pop() ?? field;
  const fields = current
    ? (PROPOSABLE_DOCUMENTS[entity].fields as readonly string[]).map((f) => ({ field: `${entity}.${f}`, label: shortLabel(`${entity}.${f}`), current: current(`${entity}.${f}`) }))
    : [];

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" data-document-proposals={entity}>
      {[...waiting.entries()].map(([field, w]) => (
        <Link
          key={field}
          href={`/projects/${slug}/changes#r-${w.firstId}`}
          title={t("blockPendingHelp")}
          className="rounded-full bg-coral/10 px-2.5 py-0.5 text-xs font-semibold text-coral hover:bg-coral/20"
        >
          {shortLabel(field)} · {t("blockPending", { count: w.count })}
        </Link>
      ))}
      {canPropose && fields.length > 0 && <ProposeChange slug={slug} fields={fields} variant="button" />}
    </div>
  );
}
