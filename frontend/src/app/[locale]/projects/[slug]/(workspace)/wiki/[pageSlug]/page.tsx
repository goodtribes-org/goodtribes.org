import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth";
import { getTranslations } from "next-intl/server";
import WikiSwitch from "@/components/dokument/WikiSwitch";
import WorkspaceAside from "@/components/workspace/WorkspaceAside";
import { DISPLAY } from "@/components/resan/styles";
import { isOnePlace } from "@/lib/featureFlags";
import { updateWikiPage, deleteWikiPage, getDescendantIds } from "../actions";
import WikiEditor from "./WikiEditor";
import WikiSidebar from "../WikiSidebar";
import type { Metadata } from "next";
import { isLeadRole } from "@/lib/authz";
import { buildMetadata, APP_URL } from "@/lib/metadata";
import ShareButton from "@/components/ShareButton";
import FlagContentButton from "@/components/FlagContentButton";
import LikeCommentBlock from "@/components/LikeCommentBlock";
import HelpButton from "@/components/HelpButton";
import { getLikeCommentData } from "@/lib/socialInteractions";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { escapeHtml } from "@/lib/renderBody";
import PageReviewRow from "@/components/PageReviewRow";
import { loadPageReview } from "@/lib/pageReviews";


export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string; pageSlug: string }> }): Promise<Metadata> {
  const { locale, slug, pageSlug } = await params;
  await notFoundUnlessVisible(slug);
  const [page, project, t] = await Promise.all([
    prisma.wikiPage.findUnique({ where: { projectSlug_slug: { projectSlug: slug, slug: pageSlug } } }),
    prisma.project.findUnique({ where: { slug }, select: { title: true } }),
    getTranslations({ locale, namespace: "WikiPageDetail" }),
  ]);
  if (!page || page.hiddenAt || !project) return {};
  return buildMetadata({
    locale,
    path: `/projects/${slug}/wiki/${pageSlug}`,
    title: t("pageTitle", { pageTitle: page.title, projectTitle: project.title }),
    description: page.content.slice(0, 160),
  });
}

// Pages written with the WYSIWYG editor store real HTML; older pages were
// written in a plain-text/markdown-lite format and still need the line-based
// renderer below.
function renderWikiContent(content: string): string {
  if (content.trimStart().startsWith("<")) return sanitizeHtml(content);
  return renderMarkdown(content);
}

// Escaped defensively here too, not just relied on upstream — this function
// itself has no way to know whether the content it's given was ever run
// through sanitizeHtml() by whatever write path produced it.
function renderMarkdown(content: string): string {
  return content
    .split("\n")
    .map((line) => {
      if (line.startsWith("### ")) return `<h3 class="text-base font-bold mt-4 mb-1">${escapeHtml(line.slice(4))}</h3>`;
      if (line.startsWith("## ")) return `<h2 class="text-lg font-bold mt-5 mb-2">${escapeHtml(line.slice(3))}</h2>`;
      if (line.startsWith("# ")) return `<h1 class="text-xl font-bold mt-6 mb-2">${escapeHtml(line.slice(2))}</h1>`;
      if (line.startsWith("- ") || line.startsWith("* ")) return `<li class="ml-4 list-disc text-sm">${escapeHtml(line.slice(2))}</li>`;
      if (line.trim() === "") return `<div class="h-3"></div>`;
      return `<p class="text-sm leading-relaxed text-dark-slate/80">${escapeHtml(line)}</p>`;
    })
    .join("");
}

export default async function WikiPageView({ params }: { params: Promise<{ locale: string; slug: string; pageSlug: string }> }) {
  const { locale, slug, pageSlug } = await params;
  await notFoundUnlessVisible(slug);

  const [project, page, session, t] = await Promise.all([
    prisma.project.findUnique({
      where: { slug },
      include: { wikiPages: { where: { hiddenAt: null }, orderBy: { order: "asc" }, select: { id: true, slug: true, title: true, parentId: true } } },
    }),
    prisma.wikiPage.findUnique({
      where: { projectSlug_slug: { projectSlug: slug, slug: pageSlug } },
      include: { updatedBy: { select: { name: true } } },
    }),
    auth(),
    getTranslations({ locale, namespace: "WikiPageDetail" }),
  ]);

  if (!project || !page) notFound();

  const member = session?.user?.id
    ? await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: project.id, userId: session.user.id } },
      })
    : null;
  const isMember = !!member && member.role !== "FOLLOWER";
  const isOwnerOrAdmin = isLeadRole(member?.role);

  // A moderation-hidden page (see ContentFlag/contentModeration.ts) stays
  // visible to project leads, 404s for everyone else.
  if (page.hiddenAt && !isOwnerOrAdmin) notFound();

  const { comments } = await getLikeCommentData("wikiPage", page.id, session?.user?.id ?? null);
  // Sidor som hålls aktuella (#487): real members see who answers for the page.
  const review = session?.user?.id && member && member.role !== "FOLLOWER" && !page.hiddenAt
    ? await loadPageReview(project.id, { kind: "wiki", pageId: page.id }, page.updatedAt)
    : null;

  // A page can't be re-parented under itself or one of its own descendants.
  const excludedIds = new Set([page.id, ...(await getDescendantIds(page.id, slug))]);
  const parentOptions = project.wikiPages
    .filter((p) => !excludedIds.has(p.id))
    .map((p) => ({ id: p.id, title: p.title }));

  // Ett projekt, en plats (#1073): the page is what one reads; the other pages
  // and what is said about it stand beside, or below it where there is no room.
  if (await isOnePlace(session?.user?.id)) {
    const tDocs = await getTranslations({ locale, namespace: "OnePlace.docs" });
    return (
      <div data-plain className="pb-4 pt-3 sm:px-2 sm:pt-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <p className="m-0 text-[16px] text-dark-slate/85">{tDocs("wikiWhat")}</p>
          <WikiSwitch slug={slug} current={pageSlug} pages={project.wikiPages} />
        </div>
        <WikiEditor
          key={page.id}
          page={{ id: page.id, title: page.title, content: page.content, parentId: page.parentId }}
          projectSlug={slug}
          canEdit={isMember}
          canDelete={!!isOwnerOrAdmin}
          renderedHtml={renderWikiContent(page.content)}
          updateAction={updateWikiPage}
          deleteAction={deleteWikiPage}
          parentOptions={parentOptions}
        />
        <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-dark-slate/15 pt-4 text-[15px] text-dark-slate/80">
          {page.updatedBy && <span className="min-w-0 flex-1">{t("lastEditedBy", { name: page.updatedBy.name ?? t("unknownUser") })}</span>}
          <ShareButton url={`${APP_URL}/${locale}/projects/${slug}/wiki/${pageSlug}`} title={`${page.title} — ${project.title} Wiki`} variant="icon" />
          {session?.user?.id && <FlagContentButton targetType="WikiPage" targetId={page.id} />}
        </div>
        {review && session?.user?.id && <PageReviewRow slug={slug} review={review} userId={session.user.id} isLead={!!isOwnerOrAdmin} className="mt-2" />}
        <div className="mt-8 xl:mt-0">
          <WorkspaceAside title={tDocs("wikiPages")} orInline>
            <div data-plain className="grid gap-8">
              <section aria-label={tDocs("wikiPages")}>
                <h2 className={`${DISPLAY} mb-2 text-[21px] xl:hidden`}>{tDocs("wikiPages")}</h2>
                <WikiSidebar projectSlug={slug} pages={project.wikiPages} currentSlug={pageSlug} canCreate={isOwnerOrAdmin} />
              </section>
              <section aria-labelledby="wiki-comments">
                <h2 id="wiki-comments" className={`${DISPLAY} text-[21px]`}>{tDocs("wikiComments")}</h2>
                <LikeCommentBlock key={page.id} open targetType="wikiPage" targetId={page.id} hideLike isLoggedIn={!!session?.user?.id} initialLikeCount={0} initialLiked={false} initialComments={comments} />
              </section>
            </div>
          </WorkspaceAside>
        </div>
      </div>
    );
  }

  return (
    // On a phone the page list sits above the page, so the text gets the full
    // width instead of a 110 px column (sidgranskningen wiki#1).
    <div className="flex flex-col gap-6 md:flex-row md:gap-8">
      {/* Sidebar */}
      <aside className="rounded-xl border border-[#E4E4DF] bg-white p-3 md:w-44 md:shrink-0 md:rounded-none md:border-0 md:bg-transparent md:p-0">
        <div className="mb-3">
          <div className="flex items-center gap-2 mb-2">
            <h1 className="text-xl font-bold text-dark-slate">{t("sidebarHeading")}</h1>
            <HelpButton text={t("helpText")} />
          </div>
        </div>
        <WikiSidebar
          projectSlug={slug}
          pages={project.wikiPages}
          currentSlug={pageSlug}
          canCreate={isOwnerOrAdmin}
        />
      </aside>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-end gap-3 mb-2">
          <ShareButton
            url={`${APP_URL}/${locale}/projects/${slug}/wiki/${pageSlug}`}
            title={`${page.title} — ${project.title} Wiki`}
            variant="icon"
          />
          {session?.user?.id && (
            <FlagContentButton targetType="WikiPage" targetId={page.id} />
          )}
        </div>
        <WikiEditor
          page={{ id: page.id, title: page.title, content: page.content, parentId: page.parentId }}
          projectSlug={slug}
          canEdit={isMember}
          canDelete={!!isOwnerOrAdmin}
          renderedHtml={renderWikiContent(page.content)}
          updateAction={updateWikiPage}
          deleteAction={deleteWikiPage}
          parentOptions={parentOptions}
        />
        {review && session?.user?.id && (
          <PageReviewRow slug={slug} review={review} userId={session.user.id} isLead={!!isOwnerOrAdmin} className="mt-6" />
        )}
        {page.updatedBy && (
          <p className="text-xs text-dark-slate/30 mt-6">
            {t("lastEditedBy", { name: page.updatedBy.name ?? t("unknownUser") })}
          </p>
        )}

        <div className="bg-white border border-muted-teal/30 rounded-xl p-6 mt-6">
          <LikeCommentBlock
            targetType="wikiPage"
            targetId={page.id}
            hideLike
            isLoggedIn={!!session?.user?.id}
            initialLikeCount={0}
            initialLiked={false}
            initialComments={comments}
          />
        </div>
      </div>
    </div>
  );
}
