import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { parseRevisionField } from "@/lib/projectRevisions";
import { revisionFieldLabels } from "@/lib/projectRevisionLabels";
import { loadProposableValues } from "@/lib/proposableFieldStore";
import { agentUserIds } from "@/lib/aiAgents";
import { loadPendingWork } from "@/lib/pendingWork";
import { proposalsFor, workReader } from "@/lib/openWork";
import { groupByPhase, phaseOfEntity } from "@/lib/pendingWorkRules";
import { documentPage, type ProposableEntity } from "@/lib/proposableFields";
import PendingMarker from "@/components/PendingMarker";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import { Link } from "@/i18n/navigation";
import RevisionItem from "./RevisionItem";

export const dynamic = "force-dynamic";

const RECENT_DECIDED = 20;

// Föreslå en ändring (#290): the leads review proposed changes here — a
// word diff against the text as it was when the proposal was written, and a
// warning if it has changed since. Everyone else sees their own and the
// ones written in the open (#1073).
export default async function ChangesPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const session = await auth();
  const userId = session?.user?.id ?? null;
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) notFound();

  const [isLead, reader] = await Promise.all([userId ? hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES).then(async (lead) => lead || (await isSiteAdmin(userId))) : false, workReader(project.id, userId)]);
  if (!userId && !reader.openFrom) notFound();
  const readable = { AND: [proposalsFor(reader, userId, isLead)] };
  const [pending, decided, t, label, current, agents, work, tPhase, tDoc] = await Promise.all([
    prisma.projectRevision.findMany({
      where: { projectId: project.id, status: "PENDING", ...readable },
      orderBy: { createdAt: "asc" },
      include: { author: { select: { id: true, name: true } } },
    }),
    prisma.projectRevision.findMany({
      where: { projectId: project.id, status: { not: "PENDING" }, ...readable },
      orderBy: { decidedAt: "desc" },
      take: RECENT_DECIDED,
      include: { author: { select: { id: true, name: true } }, decidedBy: { select: { name: true } } },
    }),
    getTranslations({ locale, namespace: "ProjectRevisions" }),
    revisionFieldLabels(locale),
    loadProposableValues(project.id),
    agentUserIds(),
    loadPendingWork(project.id, userId),
    getTranslations({ locale, namespace: "ProjectPhase" }),
    getTranslations({ locale, namespace: "ProposableFields" }),
  ]);
  // Det som väntar per fas (#597): proposals and open comments, grouped by
  // phase and document, the project's own texts first.
  const groups = groupByPhase(work.byField);
  const phaseOf = (field: string) => {
    const target = parseRevisionField(field);
    return target ? phaseOfEntity(target.entity) : undefined;
  };
  const docName = (entity: ProposableEntity) => (entity === "project" ? t("projectTexts") : tDoc(`document.${entity}` as Parameters<typeof tDoc>[0]));
  const date = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short" });

  return (
    <div data-plain className="max-w-3xl sm:in-[[data-one]]:px-2">
      <WorkspacePageHeader title={t("pageHeading")} description={isLead ? t("pageBodyLead") : t(reader.openFrom ? "pageBodyOpen" : "pageBodyMine")} />

      {groups.length === 0 && decided.length === 0 && <p className="text-sm text-dark-slate/60">{t("empty")}</p>}

      {groups.map((g) => (
        <section key={g.phase ?? "project"} className="mb-10" data-phase-group={g.phase ?? "project"}>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-dark-slate/60">
            {g.phase ? tPhase(g.phase as Parameters<typeof tPhase>[0]) : t("projectTexts")}
          </h2>
          <ul className="mb-4 flex flex-wrap gap-2">
            {g.documents.map((d) => (
              <li key={d.entity} className="flex items-center gap-1.5 rounded-full border border-muted-teal/30 bg-white py-0.5 pl-3 pr-1 text-xs">
                <Link href={`/projects/${slug}${documentPage(d.entity)}`} className="font-medium text-dark-slate hover:underline">{docName(d.entity)}</Link>
                <PendingMarker slug={slug} pending={d} commentsOn={`/projects/${slug}${documentPage(d.entity)}`} />
              </li>
            ))}
          </ul>
          <ul className="space-y-5">
            {pending.filter((r) => phaseOf(r.field) === g.phase).map((r) => {
              const target = parseRevisionField(r.field);
              if (!target) return null;
              return <RevisionItem key={r.id} r={r} target={target} label={label(r.field)} now={current(r.field)} isLead={isLead} userId={userId} byAgent={agents.has(r.author.id)} locale={locale} />;
            })}
          </ul>
        </section>
      ))}

      {decided.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-dark-slate/50">{t("decidedHeading")}</h2>
          <ul data-flat className="divide-y divide-muted-teal/20 rounded-xl border border-muted-teal/30 bg-white">
            {decided.map((r) => (
              <li key={r.id} className="px-4 py-3 text-sm">
                <span className={`mr-2 font-semibold ${r.status === "ACCEPTED" ? "text-seagrass" : "text-dark-slate/50"}`}>
                  {r.status === "ACCEPTED" ? t("accepted") : t("declined")}
                </span>
                <span className="text-dark-slate">{label(r.field)}</span>
                <span className="text-dark-slate/50"> · {r.author.name ?? t("someone")}{r.decidedAt && ` · ${date(r.decidedAt)}`}</span>
                {r.decisionNote && <p className="mt-1 text-xs text-dark-slate/70">{r.decidedBy?.name ? `${r.decidedBy.name}: ` : ""}{r.decisionNote}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
