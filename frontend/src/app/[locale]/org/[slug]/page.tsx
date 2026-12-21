import { CHALLENGE_CARD_SELECT, canManageChallenges } from "@/lib/challenges";
import { representsOrganisation } from "@/lib/resourceOffers";
import { resolveOrgContent } from "@/lib/contentTranslation";
import ChallengeCard from "@/components/challenges/ChallengeCard";
import type { Locale } from "next-intl";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { auth } from "@/auth";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma"
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import { requestToJoin } from "./actions";
import OrgInviteForm from "./invite/OrgInviteForm";
import { OrgJoinRequestsPanel } from "./OrgJoinSection";
import OrgTeamManager from "./OrgTeamManager";
import OrgVerifiedBadge from "@/components/OrgVerifiedBadge";
import FlagContentButton from "@/components/FlagContentButton";
import OrgReviewButton from "@/components/OrgReviewButton";
import ResourceLibrary from "@/components/ResourceLibrary";
import ActivityTimeline, { type EventMeta } from "@/components/ActivityTimeline";
import OrgTourGate from "@/components/OrgTourGate";
import { buildMetadata, APP_URL } from "@/lib/metadata";
import ShareButton from "@/components/ShareButton";
import LikeCommentBlock from "@/components/LikeCommentBlock";
import { getLikeCommentData } from "@/lib/socialInteractions";
import { canManageOrgGoals, linkableProjects, loadOrgGoals } from "@/lib/orgGoals";
import OrgGoals from "./OrgGoals";
import OrgPeople from "./OrgPeople";

// Stiftelsen GoodTribes, which holds every project on the platform.
const FOUNDATION_ORG_SLUG = "stiftelsen-goodtribes";
import { loadMyOrgChoices, loadOrgContributors } from "@/lib/orgPeople";

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: "OrgDetailPage" });
  const org = await prisma.organisation.findUnique({
    where: { slug },
    select: { name: true, description: true, imageUrl: true, isPublic: true, translations: { select: { locale: true, description: true } } },
  });
  if (!org || !org.isPublic) return {};
  const story = resolveOrgContent(org, org.translations, locale).description.value;
  return buildMetadata({
    locale,
    path: `/org/${slug}`,
    title: org.name,
    description: story ?? t("metaDescriptionFallback"),
    imageUrl: org.imageUrl,
  });
}

function MemberAvatar({ name, href }: { name: string; href?: string }) {
  const initials = (name ?? "?")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const inner = (
    <div className="flex flex-col items-center gap-1">
      <div className="w-12 h-12 rounded-full bg-dry-sage flex items-center justify-center text-sm font-semibold text-dark-slate">
        {initials}
      </div>
      <span className="text-xs text-dark-slate/60 text-center leading-tight">
        {(name ?? "?").split(" ")[0]}
      </span>
    </div>
  );
  if (href) {
    return (
      <Link href={href} className="hover:opacity-75 transition-opacity" title={name}>
        {inner}
      </Link>
    );
  }
  return inner;
}

export default async function OrgDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: "OrgDetailPage" });
  const tPhase = await getTranslations({ locale, namespace: "ProjectPhase" });
  const ORG_EVENT_META: EventMeta = {
    member_joined: { icon: "👤", label: (_, a) => t("memberJoinedEvent", { actor: a }) },
    project_added: { icon: "📁", label: (p, a) => t("projectAddedEvent", { actor: a, title: String(p.title ?? "") }) },
  };
  const { tab } = await searchParams;
  const activeTab =
    tab === "projects" ? "projects" :
    tab === "resources" ? "resources" :
    tab === "activity" ? "activity" :
    "story";
  const session = await auth();
  const userId = session?.user?.id;

  const org = await prisma.organisation.findUnique({
    where: { slug },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      members: {
        include: { user: { select: { id: true, name: true, showProfile: true } } },
        orderBy: { joinedAt: "asc" },
      },
      _count: { select: { projects: { where: PUBLIC_PROJECT_WHERE } } },
      neededSkills: { include: { skill: { select: { id: true, name: true, slug: true } } } },
      translations: { select: { locale: true, description: true } },
    },
  });

  if (!org) notFound();
  if (!org.isPublic && org.ownerId !== userId) notFound();
  const story = resolveOrgContent(org, org.translations, locale as Locale).description;

  const isOwner = org.ownerId === userId;
  const isMember = org.members.some((m) => m.userId === userId);

  const joinRequest =
    userId && !isOwner && !isMember
      ? await prisma.organisationJoinRequest.findUnique({
          where: { organisationId_userId: { organisationId: org.id, userId } },
        })
      : null;

  const isMemberOrOwner = isOwner || isMember;
  // Join requests: the owner and the organisation's admins (as on /work
  // before it went into this page, målbilden steg B).
  const canAnswerJoins = isOwner || org.members.some((m) => m.userId === userId && m.role === "ADMIN");

  // L6 (#882): the owners and admins follow the resources the organisation
  // offered to projects on their own page.
  const representsOrg = await representsOrganisation(org.id, userId);
  const resourceOfferCount = representsOrg ? await prisma.projectResourceOffer.count({ where: { organisationId: org.id } }) : 0;

  // Utmaningar (#228): leads also see their drafts and can start a new one.
  const canStartChallenge = await canManageChallenges(org, userId);
  const orgChallenges = await prisma.challenge.findMany({
    where: { organisationId: org.id, ...(canStartChallenge ? {} : { publishedAt: { not: null } }) },
    orderBy: [{ closesAt: "desc" }],
    take: 6,
    select: CHALLENGE_CARD_SELECT,
  });
  const tChallenges = await getTranslations({ locale, namespace: "Challenges" });
  const tResources = await getTranslations({ locale, namespace: "OrgResources" });

  const [pendingJoinRequests, orgProjects, reviewAgg, recentReviews, orgFiles, orgActivity] = await Promise.all([
    canAnswerJoins
      ? prisma.organisationJoinRequest.findMany({
          where: { organisationId: org.id, status: "pending" },
          include: { user: { select: { id: true, name: true, image: true } } },
          orderBy: { createdAt: "asc" },
        })
      : Promise.resolve([]),
    activeTab === "projects"
      ? prisma.project.findMany({
          where: { orgId: org.id, ...PUBLIC_PROJECT_WHERE },
          select: { slug: true, title: true, phase: true, description: true, _count: { select: { members: true } } },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    prisma.organisationReview.aggregate({
      where: { organisationId: org.id },
      _avg: { rating: true },
      _count: true,
    }),
    prisma.organisationReview.findMany({
      where: { organisationId: org.id },
      include: { author: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    activeTab === "resources" && isMemberOrOwner
      ? prisma.file.findMany({
          where: { organisationId: org.id },
          select: { id: true, key: true, name: true, size: true, mimeType: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    activeTab === "activity" && isMemberOrOwner
      ? prisma.activityEvent.findMany({
          where: { organisationId: org.id },
          orderBy: { createdAt: "desc" },
          take: 50,
          include: { user: { select: { name: true } } },
        })
      : Promise.resolve([]),
  ]);

  // Projects the organisation supports (PRD 4g/4h): only partnerships the
  // project has accepted, and only public projects. The description is the
  // organisation's own words for what it gives — shown as given, never summed.
  const supported = await prisma.partnership.findMany({
    where: { organisationId: org.id, status: "active", project: PUBLIC_PROJECT_WHERE },
    orderBy: { respondedAt: "desc" },
    take: 12,
    select: {
      id: true, description: true, respondedAt: true,
      project: { select: { slug: true, title: true, phase: true, summary: true, org: { select: { name: true } } } },
    },
  });

  const { likeCount, liked, comments } = await getLikeCommentData("organisation", org.id, userId ?? null);

  // Goals (PRD 4g): what the organisation works toward, and the projects it
  // started or supports under each.
  const canManageGoals = await canManageOrgGoals(org, userId);
  const [goals, goalLinkable, contributors, myChoices] = await Promise.all([
    loadOrgGoals(org.id),
    canManageGoals ? linkableProjects(org.id) : Promise.resolve([]),
    // Våra medarbetare (PRD 4h): only those who chose to be shown.
    loadOrgContributors(org.id),
    userId && isMember ? loadMyOrgChoices(org.id, userId) : Promise.resolve(null),
  ]);
  const goalPeople = [
    { id: org.owner.id, name: org.owner.name ?? t("anonymousAuthor") },
    ...org.members.filter((m) => m.userId !== org.ownerId).map((m) => ({ id: m.userId, name: m.user.name ?? t("anonymousAuthor") })),
  ];

  const ownerName = org.owner.name ?? t("anonymousAuthor");
  const ownerInitials = ownerName
    .split(" ")
    .map((w: string) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="max-w-5xl">
      <OrgTourGate organisationId={org.id} show={isOwner && !org.tourDismissedAt} />

      {/* Breadcrumb */}
      <nav className="mb-6 text-sm text-dark-slate/50">
        <Link href="/org" className="hover:text-dark-slate transition-colors">{t("breadcrumbOrganisations")}</Link>
        <span className="mx-2">/</span>
        <span className="text-dark-slate">{org.name}</span>
      </nav>

      {/* TOP SECTION */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-8 mb-10">
        {/* Left: banner */}
        <div className="md:col-span-3">
          <div className="relative w-full aspect-video bg-dark-slate rounded overflow-hidden">
            {org.imageUrl ? (
              <img src={org.imageUrl} alt={org.name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-dark-slate/80 to-dark-slate text-white text-center px-8">
                <p className="text-2xl font-bold leading-snug">{org.name}</p>
              </div>
            )}
          </div>
        </div>

        {/* Right: info */}
        <div className="md:col-span-2 flex flex-col gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-2xl font-bold text-dark-slate">{org.name}</h1>
              {org.verified && <OrgVerifiedBadge />}
            </div>
            {!org.isPublic && (
              <span className="text-xs bg-dry-sage text-dark-slate px-2 py-1 rounded">{t("privateBadge")}</span>
            )}
            {reviewAgg._count > 0 && (
              <p className="text-sm text-dark-slate/60 mt-1">
                <span className="text-amber-400">★</span>{" "}
                {reviewAgg._avg.rating?.toFixed(1)} {t("reviewCount", { count: reviewAgg._count })}
              </p>
            )}
          </div>

          {/* Owner */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-sm bg-dry-sage flex-shrink-0 flex items-center justify-center text-sm font-semibold text-dark-slate">
              {ownerInitials}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-dark-slate">{ownerName}</p>
              <p className="text-xs text-dark-slate/50">{t("contactLabel")}</p>
            </div>
          </div>

          {/* Stats */}
          <div className={`grid gap-3 ${supported.length > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
            <div className="border border-muted-teal/30 rounded p-3 text-center">
              <p className="text-xl font-bold text-dark-slate">{org.members.length}</p>
              <p className="text-xs text-dark-slate/50 mt-0.5">{t("membersLabel")}</p>
            </div>
            <div className="border border-muted-teal/30 rounded p-3 text-center">
              <p className="text-xl font-bold text-dark-slate">{org._count.projects}</p>
              <p className="text-xs text-dark-slate/50 mt-0.5">{t("projectsLabel")}</p>
            </div>
            {supported.length > 0 && (
              <div className="border border-muted-teal/30 rounded p-3 text-center">
                <p className="text-xl font-bold text-dark-slate">{supported.length}</p>
                <p className="text-xs text-dark-slate/50 mt-0.5">{t("supportedLabel")}</p>
              </div>
            )}
          </div>

          {org.neededSkills.length > 0 && (
            <div className="flex flex-wrap gap-1">
              <span className="text-[10px] font-medium text-dark-slate/40 mr-0.5 self-center">{t("seekingLabel")}</span>
              {org.neededSkills.map(({ skill: s }) => (
                <span
                  key={s.id}
                  className="text-[10px] bg-seagrass/15 text-seagrass border border-seagrass/30 rounded px-1.5 py-0.5 font-medium"
                >
                  {s.name}
                </span>
              ))}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-3 mt-1">
            {userId && !isOwner && !isMember && (
              <form action={requestToJoin}>
                <input type="hidden" name="orgId" value={org.id} />
                <button
                  type="submit"
                  disabled={!!joinRequest}
                  className="px-5 py-2 rounded bg-coral text-white text-sm font-bold uppercase tracking-wide disabled:opacity-50 disabled:cursor-not-allowed hover:bg-watermelon transition-colors"
                >
                  {joinRequest ? t("requestSentButton") : t("requestToJoinButton")}
                </button>
              </form>
            )}
            {!userId && (
              <Link
                href="/login"
                className="px-5 py-2 rounded bg-coral text-white text-sm font-bold uppercase tracking-wide hover:bg-watermelon transition-colors"
              >
                {t("loginToJoinButton")}
              </Link>
            )}
            {isOwner && (
              <Link
                href={`/org/${slug}/edit`}
                data-tour="org-edit"
                className="px-3 py-1.5 rounded border border-muted-teal text-xs font-medium text-dark-slate/70 hover:text-dark-slate hover:border-dark-slate/40 transition-colors"
              >
                {t("editButton")}
              </Link>
            )}
            {isMemberOrOwner && (
              <Link
                href={`/messages?org=${slug}`}
                data-tour="org-workspace"
                className="px-3 py-1.5 rounded border border-muted-teal text-xs font-medium text-dark-slate/70 hover:text-dark-slate hover:border-dark-slate/40 transition-colors"
              >
                {t("workspaceButton")}
              </Link>
            )}
            {isMemberOrOwner && (
              <Link
                href={`/org/${slug}/partnerships`}
                className="px-3 py-1.5 rounded border border-muted-teal text-xs font-medium text-dark-slate/70 hover:text-dark-slate hover:border-dark-slate/40 transition-colors"
              >
                {t("partnershipsButton")}
              </Link>
            )}
            {userId && !isOwner && (
              <OrgReviewButton organisationId={org.id} orgName={org.name} />
            )}
            {org.isPublic && (
              <ShareButton
                url={`${APP_URL}/${locale}/org/${slug}`}
                title={org.name}
                text={story.value ?? undefined}
              />
            )}
          </div>

          {userId && !isOwner && (
            <div>
              <FlagContentButton targetType="Organisation" targetId={org.id} />
            </div>
          )}
        </div>
      </div>

      <p className="mb-8 rounded-lg bg-dry-sage/20 px-4 py-2.5 text-sm text-dark-slate/80">
        {/* The foundation holds every project, so the line about other
            organisations would contradict itself on its own page (Niklas, 19 Dec). */}
        {org.slug === FOUNDATION_ORG_SLUG ? t("ownershipLineFoundation") : t("ownershipLine", { name: org.name })}
      </p>

      {supported.length > 0 && (
        <section className="mb-10">
          <h2 className="text-sm font-semibold text-dark-slate">{t("supportedHeading")}</h2>
          <p className="mb-3 text-sm text-dark-slate/60">{t("supportedIntro")}</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {supported.map((s) => (
              <Link
                key={s.id}
                href={`/projects/${s.project.slug}`}
                className="flex flex-col rounded-lg border border-muted-teal/40 bg-white p-4 transition-all hover:border-muted-teal hover:shadow-md"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-dark-slate">{s.project.title}</p>
                  <span className="rounded bg-dry-sage px-2 py-0.5 text-xs text-dark-slate/60">{tPhase(s.project.phase)}</span>
                </div>
                {s.project.org && s.project.org.name !== org.name && (
                  <p className="mt-0.5 text-xs text-dark-slate/50">{t("supportedStartedBy", { name: s.project.org.name })}</p>
                )}
                {s.project.summary && <p className="mt-1.5 flex-1 text-sm text-dark-slate/70 line-clamp-3">{s.project.summary}</p>}
                {s.description && (
                  <p className="mt-2.5 rounded bg-[#EEF4FA] px-2.5 py-1.5 text-[13px] font-medium text-[#12486C]">♥ {s.description}</p>
                )}
                <p className="mt-1.5 text-[11px] text-dark-slate/40">{t("supportedConfirmed")}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {pendingJoinRequests.length > 0 && (
        <OrgJoinRequestsPanel requests={pendingJoinRequests} slug={slug} />
      )}

      {recentReviews.length > 0 && (
        <div className="mb-10 border border-muted-teal/30 rounded-lg p-5 bg-white">
          <h2 className="text-sm font-semibold text-dark-slate mb-3">{t("reviewsHeading")}</h2>
          <div className="flex flex-col gap-3">
            {recentReviews.map((r) => (
              <div key={r.id} className="text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-amber-400 text-xs">{"★".repeat(r.rating)}<span className="text-muted-teal/40">{"★".repeat(5 - r.rating)}</span></span>
                  <span className="font-medium text-dark-slate">{r.author.name ?? t("anonymousAuthor")}</span>
                </div>
                {r.comment && <p className="text-dark-slate/70 mt-0.5">{r.comment}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mb-10 border border-muted-teal/30 rounded-lg p-5 bg-white">
        <LikeCommentBlock
          targetType="organisation"
          targetId={org.id}
          isLoggedIn={!!userId}
          initialLikeCount={likeCount}
          initialLiked={liked}
          initialComments={comments}
        />
      </div>

      <OrgGoals
        slug={slug}
        orgName={org.name}
        canManage={canManageGoals}
        linkable={goalLinkable.map((p) => ({ id: p.id, title: p.title }))}
        people={goalPeople}
        goals={goals.map((g) => ({
          ...g,
          projects: g.projects.map((p) => ({ ...p, latestUpdate: p.latestUpdate ? { title: p.latestUpdate.title, at: p.latestUpdate.at.toISOString() } : null })),
        }))}
      />

      <OrgPeople slug={slug} orgName={org.name} people={contributors} mine={myChoices} />

      {representsOrg && (
        <section className="mb-10 rounded-2xl border border-[#E4E4DF] bg-white p-4">
          <h2 className="m-0 text-sm font-semibold text-dark-slate">{tResources("orgLinkHeading")}</h2>
          <p className="m-0 mt-1 text-sm text-dark-slate/65">{resourceOfferCount > 0 ? tResources("orgLinkCount", { count: resourceOfferCount }) : tResources("orgLinkEmpty")}</p>
          <Link href={`/org/${slug}/resurser`} className="mt-2 inline-block text-sm font-semibold text-seagrass hover:underline">{tResources("orgLinkCta")} →</Link>
        </section>
      )}

      {(orgChallenges.length > 0 || canStartChallenge) && (
        <section className="mb-10">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-dark-slate">{tChallenges("orgHeading")}</h2>
            {canStartChallenge && (
              <div className="flex items-center gap-4">
                <Link href={`/org/${slug}/webhooks`} className="text-sm text-dark-slate/60 hover:underline">
                  {tChallenges("webhooks")}
                </Link>
                <Link href={`/org/${slug}/challenges/new`} className="text-sm font-medium text-coral hover:underline">
                  {tChallenges("newChallenge")}
                </Link>
              </div>
            )}
          </div>
          {orgChallenges.length === 0 ? (
            <p className="text-sm text-dark-slate/50">{tChallenges("orgEmpty")}</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {orgChallenges.map((c) => <ChallengeCard key={c.slug} challenge={c} locale={locale as Locale} />)}
            </div>
          )}
        </section>
      )}

      {/* BOTTOM SECTION */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-8">
        {/* Left: story / projects tabs */}
        <div className="md:col-span-3">
          <div className="border-b border-muted-teal/40 mb-6">
            <div className="flex gap-6">
              <Link
                href={`/org/${slug}`}
                className={`pb-3 text-sm font-medium border-b-2 whitespace-nowrap ${activeTab === "story" ? "border-coral text-coral" : "border-transparent text-dark-slate/50 hover:text-dark-slate"}`}
              >
                {t("storyTab")}
              </Link>
              <Link
                href={`/org/${slug}?tab=projects`}
                data-tour="org-projects-tab"
                className={`pb-3 text-sm font-medium border-b-2 whitespace-nowrap ${activeTab === "projects" ? "border-coral text-coral" : "border-transparent text-dark-slate/50 hover:text-dark-slate"}`}
              >
                {t("projectsTabLabel", { count: org._count.projects })}
              </Link>
              {isMemberOrOwner && (
                <>
                  <Link
                    href={`/org/${slug}?tab=resources`}
                    data-tour="org-resources-tab"
                    className={`pb-3 text-sm font-medium border-b-2 whitespace-nowrap ${activeTab === "resources" ? "border-coral text-coral" : "border-transparent text-dark-slate/50 hover:text-dark-slate"}`}
                  >
                    {t("resourcesTab")}
                  </Link>
                  <Link
                    href={`/org/${slug}?tab=activity`}
                    className={`pb-3 text-sm font-medium border-b-2 whitespace-nowrap ${activeTab === "activity" ? "border-coral text-coral" : "border-transparent text-dark-slate/50 hover:text-dark-slate"}`}
                  >
                    {t("activityTab")}
                  </Link>
                </>
              )}
            </div>
          </div>

          {activeTab === "story" && (
            story.value ? (
              <div lang={story.lang} className="prose prose-sm max-w-none text-dark-slate/80 leading-relaxed space-y-4">
                {story.value.split("\n\n").map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>
            ) : (
              <p className="text-dark-slate/40 italic text-sm">
                {t("noDescriptionYet")}
                {isOwner && (
                  <>
                    {" "}
                    <Link href={`/org/${slug}/edit`} className="text-coral hover:underline not-italic">
                      {t("addOneLink")}
                    </Link>
                  </>
                )}
              </p>
            )
          )}

          {activeTab === "projects" && (
            orgProjects.length > 0 ? (
              <div className="flex flex-col gap-3">
                {orgProjects.map((p) => (
                  <Link
                    key={p.slug}
                    href={`/projects/${p.slug}`}
                    className="flex items-start justify-between gap-3 border border-muted-teal/40 rounded-lg p-4 hover:shadow-md hover:border-muted-teal transition-all bg-white"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-medium text-dark-slate truncate">{p.title}</p>
                        <span className="text-xs bg-dry-sage text-dark-slate/60 px-2 py-0.5 rounded flex-shrink-0">
                          {tPhase(p.phase)}
                        </span>
                      </div>
                      {p.description && (
                        <p className="text-sm text-dark-slate/60 line-clamp-2">{p.description}</p>
                      )}
                      <p className="text-xs text-dark-slate/40 mt-1">{t("memberCount", { count: p._count.members })}</p>
                    </div>
                    <svg className="w-4 h-4 text-dark-slate/30 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-dark-slate/40 italic text-sm">{t("noPublicProjectsYet")}</p>
            )
          )}

          {activeTab === "resources" && isMemberOrOwner && (
            <ResourceLibrary
              organisationId={org.id}
              files={orgFiles.map((f) => ({ ...f, createdAt: f.createdAt.toISOString() }))}
              canUpload={isMemberOrOwner}
            />
          )}

          {activeTab === "activity" && isMemberOrOwner && (
            <ActivityTimeline events={orgActivity} eventMeta={ORG_EVENT_META} />
          )}
        </div>

        {/* Right: team */}
        <div className="md:col-span-2 flex flex-col gap-8">
          <section>
            <h2 className="text-sm font-semibold text-dark-slate mb-3">{t("theTeamHeading")}</h2>
            {org.members.length > 0 ? (
              isOwner && userId ? (
                <OrgTeamManager
                  orgId={org.id}
                  slug={slug}
                  members={org.members.map((m) => ({
                    userId: m.userId,
                    role: m.role,
                    user: { id: m.user.id, name: m.user.name, showProfile: m.user.showProfile },
                  }))}
                  currentUserId={userId}
                  ownerId={org.ownerId}
                />
              ) : (
                <div className="grid grid-cols-4 gap-3">
                  {org.members.slice(0, 12).map((m) => (
                    <MemberAvatar
                      key={m.id}
                      name={m.user.name ?? "Unknown"}
                      href={m.user.showProfile ? `/members/${m.user.id}` : undefined}
                    />
                  ))}
                </div>
              )
            ) : (
              <p className="text-xs text-dark-slate/40">{t("noMembersYet")}</p>
            )}
            {isOwner && (
              <div data-tour="org-invite">
                <OrgInviteForm orgId={org.id} slug={slug} />
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
