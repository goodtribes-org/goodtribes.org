import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import DocumentComments from "@/components/DocumentComments";
import PageReviewRow from "@/components/PageReviewRow";
import ProposeChange from "@/components/ProposeChange";
import { LEAD, TITLE } from "@/components/resan/styles";
import RevisionItem from "@/app/[locale]/projects/[slug]/(workspace)/changes/RevisionItem";
import { agentUserIds } from "@/lib/aiAgents";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { canCommentOnFields, loadFieldThreads } from "@/lib/fieldComments";
import { proposalsFor, threadsFor, workReader } from "@/lib/openWork";
import { isTeamOnlyField } from "@/lib/outsideTeam";
import type { PageReviewView } from "@/lib/pageReviews";
import { prisma } from "@/lib/prisma";
import { revisionFieldLabels } from "@/lib/projectRevisionLabels";
import { parseRevisionField } from "@/lib/projectRevisions";
import { PROPOSABLE_DOCUMENTS, type DocumentEntity } from "@/lib/proposableFields";
import { loadProposableValues } from "@/lib/proposableFieldStore";
import DocHistory, { type DocVersion } from "./DocHistory";
import DocTools, { type DocPanel } from "./DocTools";

// A document's heading in one place (#1073): what it is, who looks after it,
// and its comments, proposals and earlier versions a press away, where they
// used to lie at the foot of the page. What was written in the open is read by
// everyone, the rest as before (lib/openWork.ts).
// hideAgents: the page itself shows GoodTribes' own suggestions by the fields.
export default async function DocTop({ slug, entity, title, lead, review, hideAgents = false, history, talk }: {
  slug: string; entity: DocumentEntity; title?: string; lead?: string; review?: PageReviewView | null; hideAgents?: boolean;
  history?: { load: () => Promise<DocVersion[]>; fields: { key: string; label: string }[] };
  /** Comments on the document as a whole, where it has such. */
  talk?: { count: number; body: ReactNode };
}) {
  const [session, project, locale] = await Promise.all([auth(), prisma.project.findUnique({ where: { slug }, select: { id: true, publishedAt: true, hiddenAt: true } }), getLocale()]);
  if (!project) return null;
  const userId = session?.user?.id ?? null;
  const t = await getTranslations({ locale, namespace: "OnePlace.docs" });
  const [lead_, admin, comments] = userId
    ? await Promise.all([hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES), isSiteAdmin(userId), canCommentOnFields(project.id, userId, entity)])
    : [false, false, false];
  const decides = lead_ || admin;
  const canPropose = !!userId && !lead_ && !!project.publishedAt && !project.hiddenAt;
  const reader = await workReader(project.id, userId);
  const threadsWhere = threadsFor(reader, comments);
  const [threads, agents, labelOf] = await Promise.all([threadsWhere ? loadFieldThreads(project.id, entity, threadsWhere) : [], agentUserIds(), revisionFieldLabels(locale)]);
  const proposals = userId || reader.openFrom
    ? await prisma.projectRevision.findMany({
        where: { projectId: project.id, status: "PENDING", field: { startsWith: `${entity}.` }, ...(hideAgents ? { authorId: { notIn: [...agents] } } : {}), AND: [proposalsFor(reader, userId, decides)] },
        orderBy: { createdAt: "asc" },
        include: { author: { select: { id: true, name: true } } },
      })
    : [];
  const current = canPropose || proposals.length ? await loadProposableValues(project.id) : null;
  const short = (field: string) => labelOf(field).split(" · ").pop() ?? field;

  const panels: DocPanel[] = [];
  const open = threads.filter((th) => !th.resolved).length;
  if (comments || threads.length > 0 || talk) panels.push({ key: "comments", count: open + (talk?.count ?? 0), body: <>{(comments || threads.length > 0) && <DocumentComments slug={slug} entity={entity} />}{talk && <div data-doc-talk className="mt-6 border-t border-dark-slate/15 pt-4"><h3 className="m-0 text-[18px] font-bold text-dark-slate">{t("whole")}</h3>{talk.body}</div>}</> });
  if (decides || canPropose || proposals.length > 0) panels.push({
    key: "proposals",
    count: proposals.length,
    body: (
      <>
        <p className="m-0 mt-2 text-[16px] text-dark-slate/85">{t(decides ? "proposalsLead" : reader.openFrom ? "proposalsOpen" : "proposalsOwn")}</p>
        {canPropose && current && <div className="mt-3"><ProposeChange slug={slug} variant="button" fields={(PROPOSABLE_DOCUMENTS[entity].fields as readonly string[]).filter((f) => reader.inside || !isTeamOnlyField(`${entity}.${f}`)).map((f) => ({ field: `${entity}.${f}`, label: short(`${entity}.${f}`), current: current(`${entity}.${f}`) }))} /></div>}
        {proposals.length === 0
          ? <p className="m-0 mt-4 text-[16px] text-dark-slate/80">{t("noProposals")}</p>
          : <ul className="m-0 mt-4 list-none p-0">{proposals.map((r) => {
              const target = parseRevisionField(r.field);
              return target && <RevisionItem key={r.id} r={r} target={target} label={short(r.field)} now={current?.(r.field) ?? null} isLead={decides} userId={userId} byAgent={agents.has(r.author.id)} locale={locale} />;
            })}</ul>}
      </>
    ),
  });
  if (history) panels.push({ key: "history", body: <DocHistory {...history} /> });

  return (
    <header className="mb-6" data-doc-top>
      {title && <h1 className={TITLE}>{title}</h1>}
      {lead && <p className={LEAD}>{lead}</p>}
      {review && userId && <PageReviewRow slug={slug} review={review} userId={userId} isLead={lead_} className="mt-2" />}
      <div className={title ? "mt-4" : ""}><DocTools panels={panels} /></div>
    </header>
  );
}
