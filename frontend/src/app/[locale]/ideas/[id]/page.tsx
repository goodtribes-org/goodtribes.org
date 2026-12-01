export const dynamic = "force-dynamic";

import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth";
import { getTranslations } from "next-intl/server";
import { IdeaSidebar, CommentForm } from "./IdeaInteractions";
import ScrollToHash from "@/components/ScrollToHash";
import FlagContentButton from "@/components/FlagContentButton";
import { SdgIcon } from "@/components/SdgIcon";
import { SDG_LABELS_EN } from "@/lib/sdg";
import { buildMetadata, APP_URL } from "@/lib/metadata";
import IdeaRevisions from "./IdeaRevisions";
import { isSiteAdmin } from "@/lib/authz";
import IdeaOutcome from "./IdeaOutcome";
import IdeaHelp from "./IdeaHelp";
import IdeaArguments from "./IdeaArguments";
import { findSimilarIdeas } from "@/lib/similarIdeas";
import { resolveIdeaContent } from "@/lib/contentTranslation";
import { routing } from "@/i18n/routing";
import type { Locale } from "next-intl";

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  draft:       { bg: "bg-gray-100", text: "text-gray-600" },
  open:        { bg: "bg-teal-50", text: "text-teal-700" },
  review:      { bg: "bg-amber-100", text: "text-amber-700" },
  shortlisted: { bg: "bg-purple-100", text: "text-purple-700" },
  approved:    { bg: "bg-green-100", text: "text-green-700" },
  converted:   { bg: "bg-coral/10", text: "text-coral" },
};

function formatReach(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return `${n}`;
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }): Promise<Metadata> {
  const { locale, id } = await params;
  const idea = await prisma.idea.findUnique({
    where: { id },
    select: {
      title: true,
      problem: true,
      description: true,
      solution: true,
      hiddenAt: true,
      translations: locale !== routing.defaultLocale ? { where: { locale } } : false,
    },
  });
  if (!idea || idea.hiddenAt) return {};
  const content = resolveIdeaContent(idea, idea.translations, locale as Locale);
  const desc = content.problem ?? content.description ?? "An idea on GoodTribes.org";
  return buildMetadata({ locale, path: `/ideas/${id}`, title: content.title, description: desc });
}

export default async function IdeaDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const t = await getTranslations("IdeaDetailPage");

  const statusLabels: Record<string, string> = {
    draft: t("statusDraft"),
    open: t("statusOpen"),
    review: t("statusReview"),
    shortlisted: t("statusShortlisted"),
    approved: t("statusApproved"),
    converted: t("statusConverted"),
  };

  const regionLabels: Record<string, string> = {
    local: t("regionLocal"),
    regional: t("regionRegional"),
    national: t("regionNational"),
    global: t("regionGlobal"),
  };

  function timeAgo(date: Date): string {
    const s = Math.floor((Date.now() - date.getTime()) / 1000);
    if (s < 60) return t("timeJustNow");
    const m = Math.floor(s / 60);
    if (m < 60) return t("timeMinutesAgo", { minutes: m });
    const h = Math.floor(m / 60);
    if (h < 24) return t("timeHoursAgo", { hours: h });
    return t("timeDaysAgo", { days: Math.floor(h / 24) });
  }

  const [session, idea] = await Promise.all([
    auth(),
    prisma.idea.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, name: true, image: true } },
        votes: { select: { userId: true } },
        endorsements: { select: { userId: true, roles: true } },
        followers: { select: { userId: true } },
        arguments: {
          where: { hiddenAt: null },
          orderBy: { createdAt: "asc" },
          select: { id: true, side: true, text: true, authorId: true, author: { select: { name: true } }, helpful: { select: { userId: true } } },
        },
        comments: {
          where: { hiddenAt: null },
          orderBy: { createdAt: "asc" },
          include: { author: { select: { name: true, image: true } } },
        },
        contributors: {
          include: { user: { select: { id: true, name: true, image: true } } },
          orderBy: { addedAt: "asc" },
        },
        revisions: {
          include: { proposedBy: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
        },
        challenge: { select: { slug: true, title: true, publishedAt: true, organisation: { select: { name: true } } } },
        fundingCall: { select: { slug: true, title: true, publishedAt: true, fundingSource: { select: { name: true } } } },
        basedProjects: {
          where: { ...PUBLIC_PROJECT_WHERE, archivedAt: null },
          orderBy: { createdAt: "asc" },
          select: { id: true, slug: true, title: true, phase: true, owner: { select: { name: true } } },
        },
        translations: locale !== routing.defaultLocale ? { where: { locale } } : false,
      },
    }),
  ]);

  if (!idea) notFound();

  const content = resolveIdeaContent(idea, idea.translations, locale as Locale);
  const userId = session?.user?.id;
  const hasVoted = userId ? idea.votes.some((v) => v.userId === userId) : false;
  const hasEndorsed = userId ? idea.endorsements.some((e) => e.userId === userId) : false;
  const hasFollowed = userId ? idea.followers.some((f) => f.userId === userId) : false;
  const isAuthor = userId === idea.author.id;

  // Site admins moderate (ContentFlag); no e-mail-domain check (#233).
  const isModerator = userId ? await isSiteAdmin(userId) : false;

  // A moderation-hidden idea (see ContentFlag/contentModeration.ts) stays
  // visible to its author and moderators, 404s for everyone else — same
  // as academy/[id]'s !published gate.
  if (idea.hiddenAt && !isAuthor && !isModerator) notFound();

  // Increment view count (best effort)
  prisma.idea.update({ where: { id }, data: { viewCount: { increment: 1 } } }).catch(() => {});

  const statusInfo = STATUS_COLORS[idea.status] ?? STATUS_COLORS.open;
  // #236: ideas that look like this one (Meilisearch, no AI); [] if search is down.
  const similar = await findSimilarIdeas([content.title, content.problem ?? content.description ?? ""].join(" "), { excludeId: idea.id, locale });

  return (
    <div className="max-w-4xl mx-auto">
      <ScrollToHash />
      {/* Breadcrumb */}
      <nav className="mb-6 text-sm text-dark-slate/50 flex items-center gap-2">
        <Link href="/ideas" className="hover:text-dark-slate transition-colors">{t("breadcrumbIdeas")}</Link>
        <span>/</span>
        <span className="text-dark-slate truncate max-w-xs">{content.title}</span>
      </nav>

      {/* Cover image */}
      {idea.imageUrl && (
        <div className="relative w-full h-48 rounded-2xl overflow-hidden mb-6 bg-dry-sage">
          <Image src={idea.imageUrl} alt={content.title} fill unoptimized className="object-cover" />
        </div>
      )}

      {/* Main layout */}
      {/* On a phone the vote/endorse/follow column becomes a row above the
          content, so the content gets the full width (sidgranskningen idea#1). */}
      <div className="flex flex-col gap-6 sm:flex-row sm:gap-8">
        {/* Sidebar — vote/endorse/follow */}
        <div className="sm:flex-shrink-0 sm:w-24">
          <IdeaSidebar
            ideaId={idea.id}
            voteCount={idea.votes.length}
            hasVoted={hasVoted}
            endorseCount={idea.endorsements.length}
            hasEndorsed={hasEndorsed}
            followCount={idea.followers.length}
            hasFollowed={hasFollowed}
            isLoggedIn={!!userId}
            isAuthor={isAuthor}
            currentStatus={idea.status}
            shareUrl={`${APP_URL}/${locale}/ideas/${id}`}
            shareTitle={content.title}
          />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* Header */}
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${statusInfo.bg} ${statusInfo.text}`}>
              {statusLabels[idea.status] ?? idea.status}
            </span>
            {idea.category && (
              <span className="text-xs font-medium text-dark-slate/50 uppercase tracking-wider">{idea.category}</span>
            )}
            {idea.targetRegion && (
              <span className="text-xs px-2 py-0.5 border border-muted-teal rounded-full text-dark-slate/50">
                {regionLabels[idea.targetRegion] ?? idea.targetRegion}
              </span>
            )}
          </div>

          {idea.challenge?.publishedAt && (
            <Link
              href={`/challenges/${idea.challenge.slug}`}
              className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-seagrass/10 px-3 py-1 text-xs font-medium text-seagrass hover:bg-seagrass/15"
            >
              🎯 {t("answersChallenge", { organisation: idea.challenge.organisation.name, title: idea.challenge.title })}
            </Link>
          )}
          {idea.fundingCall?.publishedAt && idea.fundingCall.slug && (
            <Link
              href={`/utlysningar/${idea.fundingCall.slug}`}
              className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-coral/10 px-3 py-1 text-xs font-medium text-coral hover:bg-coral/15"
            >
              💰 {t("forFundingCall", { funder: idea.fundingCall.fundingSource.name, title: idea.fundingCall.title })}
            </Link>
          )}
          <h1 className="text-2xl font-bold text-dark-slate mb-3 leading-snug">{content.title}</h1>

          <div className="flex items-center gap-3 mb-6 text-sm text-dark-slate/50">
            {idea.author.image ? (
              <img src={idea.author.image} alt={idea.author.name ?? ""} className="w-6 h-6 rounded-full object-cover" />
            ) : (
              <div className="w-6 h-6 rounded-full bg-dry-sage flex items-center justify-center text-xs font-bold text-dark-slate">
                {(idea.author.name ?? "?")[0].toUpperCase()}
              </div>
            )}
            <span>{idea.author.name ?? t("unknownAuthor")}</span>
            <span>·</span>
            <span>{timeAgo(idea.createdAt)}</span>
            <span>·</span>
            <span>{t("viewsCount", { count: idea.viewCount })}</span>
          </div>

          {/* Contributors */}
          {idea.contributors.filter((c) => c.userId !== idea.author.id).length > 0 && (
            <div className="flex items-center gap-2 mb-6 -mt-3">
              <span className="text-[10px] font-semibold text-dark-slate/40 uppercase tracking-wider">{t("coAuthorsLabel")}</span>
              <div className="flex flex-wrap gap-1.5">
                {idea.contributors
                  .filter((c) => c.userId !== idea.author.id)
                  .map((c) => (
                    <span key={c.id} className="text-xs bg-dry-sage text-dark-slate/60 px-2.5 py-1 rounded-full">
                      {c.user.name ?? t("unknownAuthor")}
                    </span>
                  ))}
              </div>
            </div>
          )}

          {/* Tags */}
          {idea.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-6">
              {idea.tags.map((tag) => (
                <span key={tag} className="text-xs bg-dry-sage text-dark-slate/60 px-2.5 py-1 rounded-full">{tag}</span>
              ))}
            </div>
          )}

          {/* Problem */}
          {(content.problem || (!content.solution && content.description)) && (
            <section className="mb-6">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-dark-slate uppercase tracking-wider mb-3">
                <span className="w-6 h-6 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-xs">!</span>
                {t("problemHeading")}
              </h2>
              <div className="bg-red-50/50 border border-red-100 rounded-xl p-4">
                <p className="text-sm text-dark-slate/80 leading-relaxed whitespace-pre-wrap">
                  {content.problem ?? content.description}
                </p>
              </div>
            </section>
          )}

          {/* Solution */}
          {content.solution && (
            <section className="mb-6">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-dark-slate uppercase tracking-wider mb-3">
                <span className="w-6 h-6 rounded-full bg-green-100 text-green-600 flex items-center justify-center text-xs">✓</span>
                {t("solutionHeading")}
              </h2>
              <div className="bg-green-50/50 border border-green-100 rounded-xl p-4">
                <p className="text-sm text-dark-slate/80 leading-relaxed whitespace-pre-wrap">{content.solution}</p>
              </div>
            </section>
          )}

          <IdeaRevisions
            ideaId={idea.id}
            revisions={idea.revisions.map((r) => ({
              id: r.id,
              proposedDescription: r.proposedDescription,
              status: r.status,
              createdAt: r.createdAt.toISOString(),
              proposedBy: { name: r.proposedBy.name },
            }))}
            isLoggedIn={!!userId}
            canDecide={isAuthor || isModerator}
          />

          {/* Impact */}
          {(idea.sdgGoals.length > 0 || idea.estimatedReach) && (
            <section className="mb-6">
              <h2 className="text-sm font-semibold text-dark-slate uppercase tracking-wider mb-3">{t("impactHeading")}</h2>
              <div className="flex flex-wrap gap-4 items-start">
                {idea.estimatedReach && (
                  <div className="bg-dry-sage rounded-xl px-4 py-3 text-center">
                    <p className="text-2xl font-bold text-dark-slate">{formatReach(idea.estimatedReach)}</p>
                    <p className="text-xs text-dark-slate/50 mt-0.5">{t("peopleReachedLabel")}</p>
                  </div>
                )}
                {idea.sdgGoals.length > 0 && (
                  <div>
                    <p className="text-[10px] font-semibold text-dark-slate/40 uppercase tracking-wider mb-2">{t("agenda2030Label")}</p>
                    <div className="flex flex-wrap gap-2">
                      {idea.sdgGoals.map((n) => (
                        <div key={n} className="flex items-center gap-1.5">
                          <SdgIcon n={n} size={32} />
                          <span className="text-xs font-medium text-dark-slate">{SDG_LABELS_EN[n]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* #233: anyone logged in can drive an open idea, as many times as
              it takes; each project links back and the idea stays open. */}
          <IdeaOutcome projects={idea.basedProjects} locale={locale} />

          {idea.status === "open" && (
            <IdeaArguments
              ideaId={idea.id}
              isLoggedIn={!!userId}
              rows={idea.arguments.map((a) => ({
                id: a.id,
                side: a.side,
                text: a.text,
                authorName: a.author.name,
                helpful: a.helpful.length,
                markedByMe: !!userId && a.helpful.some((h) => h.userId === userId),
                mine: a.authorId === userId,
              }))}
            />
          )}

          {similar.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-dark-slate">{t("similarHeading")}</h2>
              <ul className="flex flex-col gap-1">
                {similar.map((s) => (
                  <li key={s.id}>
                    <Link href={`/ideas/${s.id}`} className="text-sm text-seagrass hover:underline">
                      {s.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {idea.status === "open" && (
            <IdeaHelp
              ideaId={idea.id}
              isLoggedIn={!!userId}
              myRoles={idea.endorsements.find((e) => e.userId === userId)?.roles ?? null}
              helperCount={idea.endorsements.length}
              roleCounts={Object.fromEntries(
                [...new Set(idea.endorsements.flatMap((e) => e.roles))].map((r) => [r, idea.endorsements.filter((e) => e.roles.includes(r)).length]),
              )}
            />
          )}

          {idea.status === "open" && (
            <div className="mb-8 rounded-xl border-2 border-dashed border-seagrass/40 bg-seagrass/5 p-5">
              <p className="text-sm font-semibold text-dark-slate">{t("driveHeading")}</p>
              <p className="mb-3 mt-1 text-sm text-dark-slate/60">{idea.basedProjects.length > 0 ? t("driveTextMore") : t("driveText")}</p>
              {userId ? (
                <Link
                  href={`/projects/new?from=${idea.id}`}
                  className="inline-flex items-center gap-2 rounded-lg bg-seagrass px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
                >
                  {t("driveButton")}
                </Link>
              ) : (
                <Link href={`/login?callbackUrl=${encodeURIComponent(`/projects/new?from=${idea.id}`)}`} className="inline-flex items-center gap-2 rounded-lg bg-seagrass px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90">
                  {t("driveButton")}
                </Link>
              )}
            </div>
          )}

          {!userId && (
            <div className="mb-8 p-5 border-2 border-dashed border-muted-teal/40 rounded-xl bg-muted-teal/5">
              <p className="text-sm text-dark-slate/60 mb-3">
                {t("loggedOutPrompt")}
              </p>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-4 py-2 bg-coral text-white text-sm font-medium rounded-lg hover:bg-watermelon transition-colors"
              >
                {t("logInToParticipateLink")}
              </Link>
            </div>
          )}

          {/* Comments */}
          <section>
            <h2 className="text-base font-semibold text-dark-slate mb-4">
              {t("commentsHeading", { count: idea.comments.length })}
            </h2>

            <div className="flex flex-col gap-5 mb-6">
              {idea.comments.map((comment) => (
                <div key={comment.id} id={`comment-${comment.id}`} className="flex gap-3">
                  {comment.author.image ? (
                    <img src={comment.author.image} alt={comment.author.name ?? ""} className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-dry-sage flex items-center justify-center text-xs font-semibold text-dark-slate flex-shrink-0">
                      {(comment.author.name ?? "?")[0].toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-medium text-dark-slate">{comment.author.name ?? t("unknownAuthor")}</span>
                      <span className="text-xs text-dark-slate/40">{timeAgo(comment.createdAt)}</span>
                    </div>
                    <p className="text-sm text-dark-slate/80 leading-relaxed">{comment.content}</p>
                    {userId && <FlagContentButton targetType="IdeaComment" targetId={comment.id} />}
                  </div>
                </div>
              ))}
            </div>

            {userId ? (
              <CommentForm ideaId={idea.id} />
            ) : (
              <p className="text-sm text-dark-slate/50">
                <Link href="/login" className="text-coral hover:underline">{t("logInLinkText")}</Link> {t("toLeaveCommentSuffix")}
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
