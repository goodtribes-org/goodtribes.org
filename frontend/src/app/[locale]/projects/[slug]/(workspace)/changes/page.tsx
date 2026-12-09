import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { diffForReview, isRichField, parseRevisionField } from "@/lib/projectRevisions";
import { revisionFieldLabels } from "@/lib/projectRevisionLabels";
import { loadProposableValues } from "@/lib/proposableFieldStore";
import { agentUserIds } from "@/lib/aiAgents";
import { loadPendingWork } from "@/lib/pendingWork";
import { groupByPhase, phaseOfEntity } from "@/lib/pendingWorkRules";
import { documentPage, type ProposableEntity } from "@/lib/proposableFields";
import PendingMarker from "@/components/PendingMarker";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import { Link } from "@/i18n/navigation";
import RevisionDecision from "./RevisionDecision";

export const dynamic = "force-dynamic";

const RECENT_DECIDED = 20;

// Föreslå en ändring (#290): the leads review proposed changes here — a
// word diff against the text as it was when the proposal was written, and a
// warning if it has changed since. Anyone else sees only their own.
export default async function ChangesPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) notFound();
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) notFound();

  const isLead = (await hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES)) || (await isSiteAdmin(userId));
  const mine = isLead ? {} : { authorId: userId };
  const [pending, decided, t, label, current, agents, work, tPhase, tDoc] = await Promise.all([
    prisma.projectRevision.findMany({
      where: { projectId: project.id, status: "PENDING", ...mine },
      orderBy: { createdAt: "asc" },
      include: { author: { select: { id: true, name: true } } },
    }),
    prisma.projectRevision.findMany({
      where: { projectId: project.id, status: { not: "PENDING" }, ...mine },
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
    <div className="max-w-3xl">
      <WorkspacePageHeader title={t("pageHeading")} description={isLead ? t("pageBodyLead") : t("pageBodyMine")} />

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
              const now = current(r.field);
              const changedSince = (now ?? "") !== (r.baseValue ?? "");
              const diff = diffForReview(target, r.baseValue, r.proposedValue);
              return (
                <li key={r.id} id={`r-${r.id}`} className="scroll-mt-24 rounded-xl border border-muted-teal/30 bg-white p-5 target:ring-2 target:ring-coral/40">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-dark-slate">
                      {label(r.field)}
                      {agents.has(r.author.id) && (
                        <span title={t("byAgentHelp")} className="rounded-full bg-muted-teal/15 px-2 py-0.5 text-[11px] font-medium text-muted-teal">{t("byAgent")}</span>
                      )}
                      {r.viaAssistant && (
                        <span title={t("viaAssistantHelp")} className="rounded-full bg-muted-teal/15 px-2 py-0.5 text-[11px] font-medium text-muted-teal">{t("viaAssistant")}</span>
                      )}
                    </p>
                    <p className="text-xs text-dark-slate/60">
                      {t("proposedBy", { date: date(r.createdAt) })}{" "}
                      <Link href={`/members/${r.author.id}`} className="font-medium text-dark-slate hover:underline">{r.author.name ?? t("someone")}</Link>
                    </p>
                  </div>
                  {r.reason && <p className="mt-2 rounded-lg bg-dry-sage/40 px-3 py-2 text-sm text-dark-slate">&ldquo;{r.reason}&rdquo;</p>}
                  {changedSince && (
                    <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
                      <p className="text-xs font-medium text-amber-800">{t("changedSince")}</p>
                      <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-amber-800/70">{t("currentHeading")}</p>
                      {isRichField(target)
                        ? <div className="prose mt-1 max-w-none text-sm text-dark-slate" dangerouslySetInnerHTML={{ __html: sanitizeHtml(now ?? "") }} />
                        : <p className="mt-1 whitespace-pre-wrap text-sm text-dark-slate">{now}</p>}
                    </div>
                  )}
                  <p className="mt-3 whitespace-pre-wrap rounded-lg border border-muted-teal/20 bg-gray-50 p-3 text-sm leading-relaxed text-dark-slate">
                    {diff.map((part, i) =>
                      part.type === "same" ? <span key={i}>{part.text}</span>
                        : part.type === "add" ? <ins key={i} className="bg-green-100 text-green-900 no-underline">{part.text}</ins>
                          : <del key={i} className="bg-red-100 text-red-900">{part.text}</del>,
                    )}
                  </p>
                  {isRichField(target) && (
                    <details className="mt-2 text-sm">
                      <summary className="cursor-pointer text-xs text-dark-slate/60">{t("showFormatted")}</summary>
                      <div className="prose mt-2 max-w-none text-dark-slate" dangerouslySetInnerHTML={{ __html: sanitizeHtml(r.proposedValue) }} />
                    </details>
                  )}
                  {isLead ? <RevisionDecision revisionId={r.id} changedSince={changedSince} ownProposal={r.author.id === userId} byAgent={agents.has(r.author.id)} /> : <p className="mt-3 text-xs text-dark-slate/50">{t("waiting")}</p>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {decided.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-dark-slate/50">{t("decidedHeading")}</h2>
          <ul className="divide-y divide-muted-teal/20 rounded-xl border border-muted-teal/30 bg-white">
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
