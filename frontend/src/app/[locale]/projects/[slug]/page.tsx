import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { getTranslations } from "next-intl/server";
import { overviewPathFor, DISPLAY_PHASES, toDisplayPhase, PHASE_COLORS } from "@/lib/projectPhase";
import type { useTranslations } from "next-intl";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { JoinRequestsPanel } from "./JoinSection";
import FlagContentButton from "@/components/FlagContentButton";
import { SdgIcon } from "@/components/SdgIcon";
import Tooltip from "@/components/Tooltip";
import { SDG_COLORS, SDG_LABELS_SV, SDG_UN_URLS } from "@/lib/sdg";
import { getFounderWords } from "@/lib/founderWords";
import { latestInsight, type SynthesisContent } from "@/lib/ideaInsights";
import { getProjectJourney } from "@/lib/projectJourney";
import ProjectVoice from "./ProjectVoice";
import PublishedShare from "./PublishedShare";
import ProposeChange from "@/components/ProposeChange";
import QRCode from "qrcode";
import CollapsibleStory from "./CollapsibleStory";
import MemberNextSteps, { type NextStepItem } from "./MemberNextSteps";
import FeedTabs from "./FeedTabs";
import FirstTasksPanel from "./FirstTasksPanel";
import { getOpenFirstTasks } from "@/lib/firstTasks";
import FirstTaskPrompt from "./FirstTaskPrompt";
import { isAiProjectStartAvailable } from "@/lib/aiProjectStart";
import ProjectTopNav from "./ProjectTopNav";
import ProjectMenuRow from "./ProjectMenuRow";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { getAutoDoneKeys } from "@/lib/projectSignals";
import OwnershipBanner from "@/components/OwnershipBanner";
import { handwritingFontThin } from "@/lib/fonts";
import { isLeadRole, isSiteAdmin, isLastFounder } from "@/lib/authz";
import { isCommercialLegalType } from "@/lib/legalType";
import { buildMetadata, APP_URL } from "@/lib/metadata";
import { shareDescription } from "@/lib/shareCard";
import { getLikeCommentData } from "@/lib/socialInteractions";
import ActivityFeed from "@/components/ActivityFeed";
import { fetchActivityItems, getFeedInteractionData } from "@/lib/activityFeed";
import { resolveProjectContent } from "@/lib/contentTranslation";
import { routing } from "@/i18n/routing";
import type { Locale } from "next-intl";
import MiniCalendar from "./MiniCalendar";
import { VerifiedImpactPanel } from "@/components/VerifiedImpactPanel";
import { ImpactStoryCard } from "@/components/ImpactStoryCard";
import { InterestSection } from "@/components/InterestSection";
import PhaseChecklistWidget from "./PhaseChecklistWidget";
import ProjectQuickActions from "./ProjectQuickActions";
import MostActiveMembersWidget from "./MostActiveMembersWidget";
import KanbanSummaryWidget from "./KanbanSummaryWidget";
import TasksWithSubtasksWidget from "./TasksWithSubtasksWidget";
import RecentChannelMessagesWidget from "./RecentChannelMessagesWidget";

const FEED_PREVIEW_SIZE = 10;
// Activity events about the board, folded into one line in the "Nyheter" tab.
const TASK_EVENT_TYPES = new Set(["task_created", "task_moved", "task_completed", "todo_completed"]);


function relativeTime(date: Date, t: ReturnType<typeof useTranslations>): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return t("justNow");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t("minutesAgo", { minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("hoursAgo", { hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return t("daysAgo", { days });
  return date.toLocaleDateString("sv-SE", { day: "numeric", month: "short" });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const project = await prisma.project.findUnique({
    where: { slug },
    include: {
      translations: locale !== routing.defaultLocale ? { where: { locale } } : false,
    },
  });
  if (!project) return {};
  const content = resolveProjectContent(project, project.translations, locale as Locale);
  const t = await getTranslations({ locale, namespace: "ProjectDetailPage" });
  const founder = await getFounderWords(project.id, project.description);
  return buildMetadata({
    locale,
    path: `/projects/${slug}`,
    title: content.title,
    description: shareDescription({ summary: content.summary, dream: founder.dream, description: content.description }) ?? t("defaultProjectDescription"),
    generatedImage: true,
  });
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ published?: string }>;
}) {
  const { locale, slug } = await params;
  const { published } = await searchParams;
  await notFoundUnlessVisible(slug);
  const session = await auth();
  const t = await getTranslations("ProjectDetailPage");
  const tPhase = await getTranslations("ProjectPhase");

  const project = await prisma.project.findUnique({
    where: { slug },
    include: {
      owner: { select: { name: true } },
      org: { select: { name: true, slug: true } },
      githubBoard: true,
      members: {
        include: {
          user: { select: { name: true, id: true, image: true, showProfile: true } },
        },
        orderBy: { joinedAt: "asc" },
      },
      joinRequests: {
        where: { status: "pending" },
        include: { user: { select: { id: true, name: true, image: true } } },
      },
      neededSkills: {
        include: { skill: { select: { id: true, name: true, slug: true } } },
        orderBy: { addedAt: "asc" },
      },
      forkedFromProject: { select: { title: true, slug: true } },
      basedOnIdea: { select: { id: true, title: true, hiddenAt: true, author: { select: { name: true } } } },
      forks: { select: { title: true, slug: true } },
      translations: locale !== routing.defaultLocale ? { where: { locale } } : false,
    },
  });
  if (!project) notFound();

  const content = resolveProjectContent(project, project.translations, locale as Locale);
  const sdgGoalsList = (project as typeof project & { sdgGoals: number[] }).sdgGoals;
  const sdgColorA = SDG_COLORS[sdgGoalsList[0]] ?? "#254441";
  const sdgColorB = SDG_COLORS[sdgGoalsList[1]] ?? "#12486C";
  const founderWords = await getFounderWords(project.id, project.description);
  const coverQuote = founderWords.dream ?? content.summary ?? null;

  const userId = session?.user?.id;
  const userMembership = project.members.find((m) => m.user.id === userId);
  // Site admins get the same project-level admin controls as a founder —
  // established precedent, see requireProjectRole's allowSiteAdmin default.
  const isOwnerOrAdmin = isLeadRole(userMembership?.role) || (!!userId && (await isSiteAdmin(userId)));
  const isMember = !!userMembership;
  // Föreslå en ändring (#290): leads see what waits, everyone else logged in can propose.
  const canPropose = !!userId && !isOwnerOrAdmin && !!project.publishedAt && !project.hiddenAt;
  const pendingRevisions = isOwnerOrAdmin ? await prisma.projectRevision.count({ where: { projectId: project.id, status: "PENDING" } }) : 0;
  const tRev = await getTranslations("ProjectRevisions");
  // The AI-guided journey: link the phase menu to each phase's one-page
  // overview, and give leads a way straight back into the current phase.
  // The phase pages are for every project (#309); logged-out visitors would
  // only meet the login page there.
  const showOverviews = !!userId;

  // A site-admin-hidden project (suspected criminal activity, see
  // contentModeration.ts) stays visible to its own members and site-admins,
  // 404s for everyone else — same pattern as idea/[id]'s hiddenAt gate.
  if (project.hiddenAt && !isMember && !isOwnerOrAdmin) notFound();

  // "Flöde i projekten" — real members (excludes the lightweight FOLLOWER
  // relationship) see the project's own feed above the project text;
  // everyone else sees it below, after the description/update sections.
  const isRealMember = isMember && userMembership?.role !== "FOLLOWER";
  const canLeave = isRealMember && userId ? !(await isLastFounder(project.id, userId)) : false;

  const { likeCount, liked } = await getLikeCommentData("project", project.id, userId ?? null);
  const shareUrl = `${APP_URL}/${locale}/projects/${slug}`;
  const shareText = shareDescription({ summary: content.summary, dream: founderWords.dream, description: content.description }) ?? undefined;
  // Just published (#273): the draft banner and the settings page send the
  // lead here with ?published=1 for the share view.
  const showPublishedShare = published === "1" && !!project.publishedAt && isOwnerOrAdmin;
  const publishedQr = showPublishedShare
    ? await QRCode.toDataURL(shareUrl, { margin: 1, width: 600, color: { dark: "#1B1F1D", light: "#FFFFFF" } })
    : null;

  // On-page preview only — always the 10 most recent, no pagination; the "Se hela
  // flödet →" link goes to /projects/[slug]/activity for the full paginated history.
  // Fetched twice as deep so "Nyheter" (people's posts, without task events) still has ten.
  const feedItems = await fetchActivityItems(FEED_PREVIEW_SIZE * 2, { projectId: project.id, projectSlug: slug });
  const feedPageItems = feedItems.slice(0, FEED_PREVIEW_SIZE);
  const isTaskEvent = (i: (typeof feedItems)[number]) =>
    i.targetType === "activityEvent" && !!i.activityType && TASK_EVENT_TYPES.has(i.activityType);
  const feedNewsItems = feedItems.filter((i) => !isTaskEvent(i)).slice(0, FEED_PREVIEW_SIZE);
  // The task events of the last week, folded into one line above "Nyheter".
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentTaskEvents = feedItems.filter((i) => isTaskEvent(i) && i.date.getTime() >= weekAgo);
  const tasksCreatedThisWeek = recentTaskEvents.filter((i) => i.activityType === "task_created").length;
  const tasksDoneThisWeek = recentTaskEvents.filter((i) => i.activityType === "task_completed" || i.activityType === "todo_completed").length;
  const {
    likeCountByTarget: feedLikeCountByTarget,
    likedByMe: feedLikedByMe,
    commentsByTarget: feedCommentsByTarget,
    memberProjectIds: feedMemberProjectIds,
    pendingJoinProjectIds: feedPendingJoinProjectIds,
  } = await getFeedInteractionData([...new Map([...feedPageItems, ...feedNewsItems].map((i) => [i.id, i])).values()], userId ?? null);

  // The project's voice and what it has learned (#275), and the last gate decision.
  const [synthesis, lastGateDecision] = await Promise.all([
    latestInsight<SynthesisContent>(project.id, "INTERVIEW_SYNTHESIS"),
    prisma.phaseGateDecision.findFirst({ where: { projectId: project.id }, orderBy: { createdAt: "desc" }, select: { outcome: true, createdAt: true } }),
  ]);
  const learnings = (synthesis?.content.learnings ?? []).slice(0, 3);
  const lastDecisionLabel = lastGateDecision
    ? `${t(`gateOutcome_${lastGateDecision.outcome}`)}, ${lastGateDecision.createdAt.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short" })}`
    : null;

  // Month bounds for calendar
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

  const [latestUpdate, fundingCampaign, monthEvents, userJoinRequest, myOwnershipInterest, kanbanCards, recentChannelMessages, tokenTotals, checklistItems] =
    await Promise.all([
      prisma.blogPost.findFirst({
        where: { projectSlug: slug },
        orderBy: { createdAt: "desc" },
        select: { title: true, body: true, createdAt: true },
      }),
      prisma.fundingCampaign.findUnique({
        where: { projectId: project.id },
        include: {
          pledges: { select: { amount: true } },
          expenses: {
            select: { id: true, title: true, amount: true },
            orderBy: { date: "desc" },
            take: 6,
          },
        },
      }),
      prisma.calendarEvent.findMany({
        where: {
          projectSlug: slug,
          startsAt: { gte: monthStart, lte: monthEnd },
        },
        orderBy: { startsAt: "asc" },
        select: { id: true, title: true, startsAt: true },
      }),
      userId && !isMember
        ? prisma.projectJoinRequest.findFirst({
            where: { project: { slug }, userId },
            select: { status: true },
          })
        : Promise.resolve(null),
      userId && project.abandonedAt
        ? prisma.projectOwnershipInterest.findUnique({
            where: { projectId_userId: { projectId: project.id, userId } },
            select: { id: true },
          })
        : Promise.resolve(null),
      prisma.kanbanCard.findMany({
        where: { projectSlug: slug },
        select: {
          id: true,
          column: true,
          title: true,
          priority: true,
          assigneeId: true,
          source: true,
          githubType: true,
          githubState: true,
          githubMerged: true,
          subtasks: {
            select: { id: true, title: true, done: true },
            orderBy: { order: "asc" },
          },
        },
        orderBy: [{ column: "asc" }, { order: "asc" }],
      }),
      prisma.message.findMany({
        where: { room: { type: "PROJECT_CHANNEL", projectId: project.id }, threadParentId: null },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          roomId: true,
          body: true,
          createdAt: true,
          author: { select: { name: true, image: true } },
          room: { select: { id: true, name: true } },
        },
      }),
      prisma.tokenLedger.groupBy({
        by: ["userId"],
        where: { projectSlug: slug },
        _sum: { tokens: true },
        orderBy: { _sum: { tokens: "desc" } },
        take: 5,
      }),
      prisma.initiativeChecklistItem.findMany({
        where: { projectId: project.id, completedAt: { not: null } },
        select: { itemKey: true },
      }),
    ]);
  const autoDoneKeys = await getAutoDoneKeys(project.id, slug);

  const raised =
    fundingCampaign?.pledges.reduce((s, p) => s + p.amount, 0) ?? 0;
  const fundingPct = fundingCampaign
    ? Math.min(100, Math.round((raised / fundingCampaign.goal) * 100))
    : 0;
  const daysLeft = fundingCampaign?.deadline
    ? Math.max(
        0,
        Math.ceil(
          (new Date(fundingCampaign.deadline).getTime() - Date.now()) / 86400000
        )
      )
    : null;
  const openGithub = kanbanCards.filter(
    (c) => c.source === "github" && c.githubState === "open" && !c.githubMerged
  );
  const openGithubIssues = openGithub.filter((c) => c.githubType === "issue").length;
  const openGithubPrs = openGithub.filter((c) => c.githubType === "pull_request").length;

  const upcomingEvents = monthEvents.filter((e) => e.startsAt >= now);

  // Första uppgifter (#277): open to visitors; leads see how many sign-ups wait.
  const [openFirstTasks, pendingOffers, leadOpenFirstTaskCount, aiForPrompt] = await Promise.all([
    isRealMember ? Promise.resolve([]) : getOpenFirstTasks(slug, userId ?? null),
    isOwnerOrAdmin
      ? prisma.taskOffer.findMany({ where: { status: "PENDING", card: { projectSlug: slug } }, select: { cardId: true }, orderBy: { createdAt: "asc" } })
      : Promise.resolve([]),
    // #284: leads are asked for a first task until one is open.
    isOwnerOrAdmin && !project.abandonedAt
      ? prisma.kanbanCard.count({ where: { projectSlug: slug, openToPublic: true, column: { not: "DONE" } } })
      : Promise.resolve(1),
    isOwnerOrAdmin ? isAiProjectStartAvailable(userId) : Promise.resolve(false),
  ]);

  // Members' next steps (#275): what's waiting for them, at the top of the page.
  const memberNextSteps: NextStepItem[] = [];
  if (isRealMember && !project.abandonedAt) {
    const tChecklist = await getTranslations("ProjectPhaseChecklist");
    const inReview = kanbanCards.filter((c) => c.column === "REVIEW").length;
    if (pendingOffers.length > 0) {
      memberNextSteps.push({ key: "offers", label: t("nextStepOffers", { count: pendingOffers.length }), href: `/projects/${slug}/tasks?card=${pendingOffers[0].cardId}`, cta: t("nextStepOffersCta") });
    }
    if (isOwnerOrAdmin && inReview > 0) {
      memberNextSteps.push({ key: "review", label: t("nextStepReview", { count: inReview }), href: `/projects/${slug}/tasks`, cta: t("nextStepReviewCta") });
    }
    const journey = await getProjectJourney({ id: project.id, slug, phase: project.phase });
    if (journey.nextStepKey && journey.nextStepHref) {
      memberNextSteps.push({ key: "step", label: t("nextStepPhase", { step: tChecklist(journey.nextStepKey) }), href: journey.nextStepHref, cta: t("nextStepPhaseCta") });
    }
    if (isOwnerOrAdmin && project.joinRequests.length > 0) {
      memberNextSteps.push({ key: "join", label: t("nextStepJoin", { count: project.joinRequests.length }), href: `/projects/${slug}/members`, cta: t("nextStepJoinCta") });
    }
    const mine = kanbanCards.filter((c) => c.assigneeId === userId && c.column !== "DONE").length;
    if (mine > 0) {
      memberNextSteps.push({ key: "mine", label: t("nextStepMine", { count: mine }), href: `/projects/${slug}/tasks`, cta: t("nextStepMineCta") });
    }
  }
  const projectLinks: string[] = (project as typeof project & { links: string[] }).links ?? [];

  const sortedMembers = [...project.members].sort((a, b) =>
    a.role === "FOUNDER" && b.role !== "FOUNDER" ? -1
    : b.role === "FOUNDER" && a.role !== "FOUNDER" ? 1 : 0
  );

  const memberMap = new Map(project.members.map((m) => [m.user.id, m.user]));
  const mostActiveMembers = tokenTotals
    .map((t) => {
      const user = memberMap.get(t.userId);
      if (!user) return null;
      return { id: user.id, name: user.name ?? "Okänd", image: user.image, showProfile: user.showProfile, tokens: t._sum.tokens ?? 0 };
    })
    .filter((m): m is NonNullable<typeof m> => m !== null);

  const renderFeed = (items: typeof feedPageItems) => (
    <ActivityFeed
      pageItems={items}
      isLoggedIn={!!userId}
      page={1}
      total={items.length}
      perPage={FEED_PREVIEW_SIZE}
      basePath={`/projects/${slug}`}
      likeCountByTarget={feedLikeCountByTarget}
      likedByMe={feedLikedByMe}
      commentsByTarget={feedCommentsByTarget}
      memberProjectIds={feedMemberProjectIds}
      pendingJoinProjectIds={feedPendingJoinProjectIds}
      projectId={project.id}
      emptyMessage={t("noActivityYet")}
    />
  );
  const feedSection = (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-base font-semibold text-dark-slate">{t("activityHeading")}</h2>
        <Link href={`/projects/${slug}/activity`} className="text-xs text-seagrass hover:underline">
          {t("viewFullActivityFeed")}
        </Link>
      </div>
      <FeedTabs
        labels={{ news: t("feedTabNews"), all: t("feedTabAll") }}
        news={
          <>
            {tasksCreatedThisWeek + tasksDoneThisWeek > 0 && (
              <p className="mb-3 rounded-lg border border-muted-teal/30 bg-white px-3 py-2 text-xs text-dark-slate/70">
                {t("feedTaskSummary", { created: tasksCreatedThisWeek, done: tasksDoneThisWeek })}
              </p>
            )}
            {renderFeed(feedNewsItems)}
          </>
        }
        all={renderFeed(feedPageItems)}
      />
    </section>
  );

  // #383: the visitor's page — one card (picture and the way in), the menu row,
  // then the story with a narrow column of what the project needs. Every part
  // of the old page is still here, only placed anew.
  const displayPhase = toDisplayPhase(project.phase);
  const phaseIndex = DISPLAY_PHASES.findIndex((p) => p.value === displayPhase);
  const phaseColor = PHASE_COLORS[project.phase] ?? "#F5B82E";
  const work = {
    done: kanbanCards.filter((c) => c.column === "DONE").length,
    doing: kanbanCards.filter((c) => c.column === "IN_PROGRESS" || c.column === "REVIEW").length,
    free: kanbanCards.filter((c) => c.column === "TODO" && !c.assigneeId).length,
  };
  const founder = sortedMembers.find((m) => m.role === "FOUNDER");
  const box = "rounded-2xl border border-[#E4E4DF] bg-white p-4";
  const boxHead = "text-xs font-bold uppercase tracking-[0.08em] text-dark-slate/55";

  return (
    <div className="flex flex-1 flex-col">
      {publishedQr && <PublishedShare url={shareUrl} title={content.title} text={shareText} qr={publishedQr} slug={slug} />}
      <ProjectTopNav
        slug={slug}
        title={content.title}
        isOwner={!!isOwnerOrAdmin}
        isCommercial={isCommercialLegalType(project.legalType)}
        phase={project.phase}
        completedChecklistKeys={checklistItems.map((c) => c.itemKey)}
        centerTitle
      />

      <div className="relative -mt-8" style={{ marginLeft: "calc(50% - 50vw)", width: "100vw" }}>
        {/* The picture, blurred, behind the card */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[300px] overflow-hidden lg:h-[420px]" aria-hidden>
          {project.imageUrl ? (
            <Image src={project.imageUrl} alt="" fill unoptimized className="scale-110 object-cover blur-[3px] saturate-[1.15]" sizes="100vw" />
          ) : (
            <div className="absolute inset-0" style={{ background: `linear-gradient(120deg, ${sdgColorA}33 0%, #F6EFE4 45%, ${sdgColorB}33 100%)` }} />
          )}
          <div className="absolute inset-0" style={{ background: "linear-gradient(to bottom, rgba(255,255,255,.35) 0%, rgba(255,255,255,.55) 55%, #FCFCFB 100%)" }} />
        </div>

        <div className="relative mx-auto max-w-[1012px] px-4 pt-6 sm:max-w-[1044px] sm:px-8">
          <div className="rounded-[24px] bg-white p-4 sm:p-5" style={{ boxShadow: "0 18px 50px -24px rgba(27,31,29,.28), 0 2px 8px rgba(27,31,29,.05)" }}>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_270px] lg:gap-[22px]">
              {/* The picture — or, without one, the dream in the founder's own words */}
              <div className="relative overflow-hidden rounded-3xl bg-[#EEE] aspect-[16/11] lg:aspect-auto lg:min-h-[420px]">
                {project.imageUrl ? (
                  <Image src={project.imageUrl} alt={content.title} fill unoptimized className="object-cover" />
                ) : coverQuote ? (
                  <div
                    className="flex h-full w-full flex-col justify-center overflow-hidden px-8 sm:px-12"
                    style={{ background: `radial-gradient(circle at 85% 15%, ${sdgColorB} 0%, transparent 55%), linear-gradient(135deg, ${sdgColorA}, #12486C)` }}
                  >
                    <p className={`${handwritingFontThin.className} line-clamp-5 text-2xl leading-snug text-white sm:text-[32px]`}>”{coverQuote}”</p>
                  </div>
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-dry-sage/20">
                    <span className="text-6xl font-bold text-dark-slate/20">{content.title[0]}</span>
                  </div>
                )}
              </div>

              {/* All the text on the right: team, the dream, the phase, the way in, the goals */}
              <div className="flex min-w-0 flex-col gap-4">
                {project.members.length > 0 && (
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-dark-slate/55">
                      {t("teamHeading")} · <span className="font-normal normal-case tracking-normal">{t("membersCount", { count: project.members.length })}</span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2.5">
                      {sortedMembers.slice(0, 8).map((m) => {
                        const isFounder = m.role === "FOUNDER";
                        const cls = `relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-dry-sage text-sm font-semibold text-dark-slate ring-2 ${isFounder ? "ring-seagrass" : "ring-white"}`;
                        const inner = m.user.image ? <Image src={m.user.image} alt={m.user.name ?? ""} fill className="object-cover" unoptimized /> : (m.user.name ?? "?").charAt(0).toUpperCase();
                        return (
                          <Tooltip key={m.user.id} lines={[m.user.name ?? "", ...(isFounder ? [t("founderLabel")] : [])]}>
                            {m.user.showProfile ? <Link href={`/members/${m.user.id}`} className={cls}>{inner}</Link> : <span className={cls}>{inner}</span>}
                          </Tooltip>
                        );
                      })}
                      {project.members.length > 8 && (
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EEEBE4] text-xs font-semibold text-dark-slate/60">+{project.members.length - 8}</span>
                      )}
                    </div>
                  </div>
                )}

                {/* Without a picture the dream already fills the picture's place */}
                {founderWords.dream && project.imageUrl && (
                  <blockquote className="border-l-[3px] border-coral pl-3">
                    <p className="text-[15px] font-semibold leading-snug text-dark-slate">”{founderWords.dream}”</p>
                    {founder?.user.name && <footer className="mt-1 text-xs text-dark-slate/55">{founder.user.name}, {t("founderLabel").toLowerCase()}</footer>}
                  </blockquote>
                )}

                <div>
                  <div className="flex gap-1">
                    {DISPLAY_PHASES.map((p, i) => (
                      <span key={p.value} className="h-1.5 flex-1 rounded-full" style={{ background: i <= phaseIndex ? PHASE_COLORS[p.value] : "#E7E4DD", opacity: i < phaseIndex ? 0.55 : 1 }} />
                    ))}
                  </div>
                  <p className="mt-1.5 text-sm">
                    <strong style={{ color: phaseColor === "#F5B82E" ? "#B9860F" : phaseColor }}>{tPhase(project.phase)}</strong>
                    <span className="text-dark-slate/55"> · {t("phaseOfSix", { n: phaseIndex + 1 })}</span>
                  </p>
                </div>

                <ProjectQuickActions
                  variant="hero"
                  projectId={project.id}
                  slug={slug}
                  userId={userId ?? null}
                  isRealMember={isRealMember}
                  canLeave={canLeave}
                  initialIsFollowing={userMembership?.role === "FOLLOWER"}
                  existingJoinStatus={userJoinRequest?.status ?? null}
                  initialLikeCount={likeCount}
                  initialLiked={liked}
                  shareUrl={shareUrl}
                  shareTitle={content.title}
                  shareText={shareText}
                />

                {sdgGoalsList.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-dark-slate/45">{t("agenda2030Label")}</p>
                    <div className="grid grid-cols-6 gap-1">
                      {[...Array.from({ length: 17 }, (_, i) => i + 1), 18].map((n) => {
                        const isSelected = sdgGoalsList.includes(n) || n === 18;
                        return (
                          <Tooltip key={n} lines={[t("sdgBadgeLabel", { number: n }), SDG_LABELS_SV[n] ?? ""]}>
                            <a href={SDG_UN_URLS[n] ?? "https://www.un.org/sustainabledevelopment/sustainable-development-goals/"} target="_blank" rel="noopener noreferrer" className="block transition-transform hover:scale-125" style={isSelected ? undefined : { filter: "grayscale(1)", opacity: 0.45 }}>
                              <SdgIcon n={n} size={38} />
                            </a>
                          </Tooltip>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <ProjectMenuRow
        slug={slug}
        active="projektet"
        labels={{ project: t("menuProject"), support: t("menuSupport"), team: t("menuTeam"), updates: t("menuUpdates"), workspace: t("menuWorkspace") }}
      />

      {/* The story on the left, a narrow column of short boxes on the right — the same edges as the card */}
      <div className="mx-auto w-full max-w-[1012px] px-4 pb-12 pt-6 sm:max-w-[1044px] sm:px-8">
        {project.abandonedAt && (
          <div className="mb-6">
            <OwnershipBanner slug={slug} isFounder={!!isOwnerOrAdmin} userId={userId ?? null} alreadyExpressedInterest={!!myOwnershipInterest} />
          </div>
        )}
        {isOwnerOrAdmin && project.joinRequests.length > 0 && (
          <div className="mb-6">
            <JoinRequestsPanel requests={project.joinRequests} slug={slug} />
          </div>
        )}

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-12">
          <div className="min-w-0 space-y-8">
            <MemberNextSteps
              heading={session?.user?.name ? t("nextStepsHeading", { name: session.user.name.split(" ")[0] }) : t("nextStepsHeadingNoName")}
              items={memberNextSteps}
            />
            {isOwnerOrAdmin && leadOpenFirstTaskCount === 0 && (
              <FirstTaskPrompt projectId={project.id} slug={slug} published={!!project.publishedAt} aiAvailable={aiForPrompt} />
            )}
            {showOverviews && isOwnerOrAdmin && !project.abandonedAt && (
              <Link
                href={`/projects/${slug}/${overviewPathFor(project.phase)}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-seagrass/30 bg-seagrass/5 px-4 py-3 text-sm font-semibold text-seagrass hover:bg-seagrass/10"
              >
                {t("continuePhase", { phase: tPhase(project.phase) })} <span aria-hidden>→</span>
              </Link>
            )}
            {isRealMember && feedSection}

            <section>
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className={`${newHomeDisplayFont.className} text-3xl font-bold text-dark-slate`}>{t("aboutProjectHeading")}</h2>
                {canPropose && (
                  <ProposeChange
                    slug={slug}
                    variant="button"
                    fields={[
                      { field: "project.summary", label: tRev("field.summary"), current: project.summary },
                      { field: "project.description", label: tRev("field.description"), current: project.description, rich: true },
                    ]}
                  />
                )}
                {pendingRevisions > 0 && (
                  <Link href={`/projects/${slug}/changes`} className="rounded-full bg-coral/10 px-3 py-1 text-sm font-semibold text-coral hover:bg-coral/20">
                    {tRev("pendingBadge", { count: pendingRevisions })} →
                  </Link>
                )}
              </div>
              {content.summary && <p className="mb-4 text-xl font-semibold leading-snug text-dark-slate">{content.summary}</p>}
              <CollapsibleStory more={t("readFullStory")} less={t("showLess")}>
                {content.description ? (
                  content.description.trimStart().startsWith("<") ? (
                    <article
                      className="prose max-w-none text-[17px] leading-relaxed text-dark-slate/80 prose-headings:text-dark-slate prose-a:text-seagrass prose-a:no-underline hover:prose-a:underline prose-strong:text-dark-slate prose-img:max-w-full prose-img:rounded-xl"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(content.description) }}
                    />
                  ) : (
                    <article className="prose max-w-none text-[17px] leading-relaxed text-dark-slate/80 prose-headings:text-dark-slate prose-a:text-seagrass prose-a:no-underline hover:prose-a:underline prose-strong:text-dark-slate prose-img:rounded-xl">
                      <ReactMarkdown>{content.description}</ReactMarkdown>
                    </article>
                  )
                ) : (
                  <p className="text-sm italic text-dark-slate/40">{t("noDescriptionYet")}</p>
                )}
              </CollapsibleStory>
            </section>

            <ProjectVoice
              why={founderWords.why}
              founderName={project.owner.name}
              learnings={learnings}
              accent={sdgColorA}
              labels={{
                why: t("whyHeading"),
                whyBy: t("whyBy", { name: project.owner.name?.split(" ")[0] ?? "" }),
                learned: t("learnedHeading"),
                learnedSource: t("learnedSource"),
              }}
            />

            {/* Verified impact (PRD 4d) — renders nothing until a report is verified */}
            <VerifiedImpactPanel projectId={project.id} locale={locale} />
            <ImpactStoryCard projectId={project.id} slug={slug} locale={locale} />

            {latestUpdate && (
              <section>
                <h2 className="mb-3 text-sm font-semibold text-dark-slate">{t("latestUpdateHeading")}</h2>
                <div className={box}>
                  <p className="mb-1 text-sm font-semibold text-dark-slate">{latestUpdate.title}</p>
                  <p className="line-clamp-3 text-sm text-dark-slate/60">{latestUpdate.body}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-xs text-dark-slate/40">{relativeTime(latestUpdate.createdAt, t)}</span>
                    <Link href={`/projects/${slug}/updates`} className="text-xs font-medium text-seagrass hover:text-seagrass/80">{t("allUpdatesLink")}</Link>
                  </div>
                </div>
              </section>
            )}

            <InterestSection projectId={project.id} slug={slug} locale={locale} />

            {(project.basedOnIdea && !project.basedOnIdea.hiddenAt) || project.forkedFromProject || project.forks.length > 0 || projectLinks.length > 0 ? (
              <section className="space-y-2 rounded-2xl bg-[#F6F6F3] p-5 text-sm text-dark-slate/70">
                {project.basedOnIdea && !project.basedOnIdea.hiddenAt && (
                  <p>
                    💡{" "}
                    {t.rich("basedOnIdea", {
                      author: project.basedOnIdea.author.name ?? "—",
                      idea: (chunks) => <Link href={`/ideas/${project.basedOnIdea!.id}`} className="text-seagrass hover:underline">{chunks}</Link>,
                    })}
                  </p>
                )}
                {project.forkedFromProject && (
                  <p>
                    {t("forkedFromLabel")}{" "}
                    <Link href={`/projects/${project.forkedFromProject.slug}`} className="text-seagrass hover:underline">{project.forkedFromProject.title}</Link>
                  </p>
                )}
                {project.forks.length > 0 && (
                  <p>
                    {t("forksCountLabel", { count: project.forks.length })}{" "}
                    {project.forks.map((f, i) => (
                      <span key={f.slug}>
                        {i > 0 && ", "}
                        <Link href={`/projects/${f.slug}`} className="text-seagrass hover:underline">{f.title}</Link>
                      </span>
                    ))}
                  </p>
                )}
                {projectLinks.length > 0 && (
                  <ul className="flex flex-wrap gap-x-4 gap-y-1">
                    {projectLinks.map((url, i) => {
                      let hostname = url;
                      try {
                        hostname = new URL(url).hostname.replace(/^www\./, "");
                      } catch {}
                      return (
                        <li key={i}>
                          <a href={url} target="_blank" rel="noopener noreferrer" className="text-seagrass hover:underline">🔗 {hostname}</a>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            ) : null}

            {!isRealMember && feedSection}

            {userId && !isOwnerOrAdmin && (
              <div className="flex justify-end">
                <FlagContentButton targetType="Project" targetId={project.id} />
              </div>
            )}
          </div>

          {/* The right column: short boxes, each worth a visitor's glance */}
          <aside className="flex flex-col gap-4">
            <section id="stod" className={`${box} scroll-mt-24`}>
              <h2 className={`${newHomeDisplayFont.className} text-xl font-bold text-dark-slate`}>{t("needsHeading")}</h2>
              {!isRealMember && (
                <div className="mt-3">
                  <FirstTasksPanel tasks={openFirstTasks} slug={slug} projectTitle={content.title} userId={userId ?? null} />
                </div>
              )}
              {project.neededSkills.length > 0 && (
                <div className="mt-3">
                  <p className={boxHead}>{t("skillsNeededHeading")}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {project.neededSkills.map(({ skill }) => (
                      <Link key={skill.id} href={`/skill/${skill.slug}`} className="rounded-full bg-dry-sage px-3 py-1 text-xs text-dark-slate transition-colors hover:bg-muted-teal/30">{skill.name}</Link>
                    ))}
                  </div>
                </div>
              )}
              {kanbanCards.length > 0 && (
                <p className="mt-3 text-xs text-dark-slate/55">{t.rich("workSoFar", { ...work, strong: (c) => <strong className="text-dark-slate">{c}</strong> })}</p>
              )}
              {fundingCampaign && (
                <div className="mt-4 border-t border-[#EFECE5] pt-3">
                  <div className="flex items-end justify-between">
                    <span className="text-lg font-bold text-dark-slate">{raised.toLocaleString("sv-SE")}</span>
                    <span className="text-xs text-dark-slate/50">{t("fundingGoalLabel", { goal: fundingCampaign.goal.toLocaleString("sv-SE"), currency: fundingCampaign.currency })}</span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted-teal/20">
                    <div className="h-full rounded-full bg-seagrass" style={{ width: `${fundingPct}%` }} />
                  </div>
                  <div className="mt-1 flex justify-between text-xs text-dark-slate/50">
                    <span className="font-semibold text-dark-slate">{t("fundingPercentLabel", { pct: fundingPct })}</span>
                    {daysLeft !== null && <span>{t("daysLeftLabel", { days: daysLeft })}</span>}
                  </div>
                  {fundingCampaign.expenses.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {fundingCampaign.expenses.slice(0, 3).map((exp) => (
                        <li key={exp.id} className="flex justify-between text-xs">
                          <span className="truncate pr-2 text-dark-slate/70">{exp.title}</span>
                          <span className="shrink-0 font-semibold tabular-nums">{exp.amount.toLocaleString("sv-SE")} {fundingCampaign.currency}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link href={`/projects/${slug}/funding`} className="mt-3 block w-full rounded-xl bg-coral px-4 py-2 text-center text-sm font-semibold text-white transition-colors hover:bg-coral/90">{t("supportProjectButton")}</Link>
                </div>
              )}
            </section>

            {/* Where the project is: the phase journey with its checklist (leads tick it) */}
            <div>
              <PhaseChecklistWidget
                slug={slug}
                phase={project.phase}
                completedKeys={checklistItems.map((c) => c.itemKey)}
                autoDoneKeys={autoDoneKeys}
                canEdit={isOwnerOrAdmin}
                lastDecision={lastDecisionLabel}
              />
              <Link href={`/projects/${slug}/roadmap`} className="mt-2 block text-sm font-semibold text-seagrass hover:underline">{t("seeRoadmapLink")}</Link>
            </div>

            {/* Coming up (was the month calendar) */}
            {(isRealMember || upcomingEvents.length > 0) && (
              <section className={box}>
                <p className={boxHead}>{t("upcomingHeading")}</p>
                {isRealMember && <div className="mt-2"><MiniCalendar events={monthEvents} t={t} /></div>}
                {upcomingEvents.length > 0 && (
                  <ul className="mt-2 space-y-2">
                    {upcomingEvents.slice(0, 3).map((ev) => (
                      <li key={ev.id} className="flex items-baseline gap-3 text-sm">
                        <span className="w-12 shrink-0 text-xs font-bold text-coral">{ev.startsAt.toLocaleDateString("sv-SE", { day: "numeric", month: "short" })}</span>
                        <span className="min-w-0 leading-snug">{ev.title}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <Link href={`/projects/${slug}/calendar`} className="mt-2 block text-xs text-seagrass hover:underline">{t("openCalendarLink")}</Link>
              </section>
            )}

            <MostActiveMembersWidget members={mostActiveMembers} slug={slug} t={t} />

            {(isRealMember || kanbanCards.length > 0) && <KanbanSummaryWidget cards={kanbanCards} slug={slug} t={t} />}
            {(isRealMember || kanbanCards.length > 0) && <TasksWithSubtasksWidget cards={kanbanCards} slug={slug} t={t} />}

            <RecentChannelMessagesWidget
              messages={recentChannelMessages.map((msg) => ({ id: msg.id, body: msg.body, timeLabel: relativeTime(msg.createdAt, t), author: msg.author, room: msg.room }))}
              slug={slug}
              t={t}
            />

            {/* GitHub — read-only mirror of the mapped project board */}
            {project.githubBoard && (isRealMember || openGithubIssues + openGithubPrs > 0) && (
              <section className={box}>
                <p className={boxHead}>{t("githubHeading")}</p>
                <a
                  href={project.githubBoard.projectUrl ?? `https://github.com/orgs/${project.githubBoard.ownerLogin}/projects/${project.githubBoard.projectNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 block break-all font-mono text-xs text-seagrass hover:underline"
                >
                  {project.githubBoard.projectTitle ?? `${project.githubBoard.ownerLogin}/${project.githubBoard.projectNumber}`}
                </a>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div><dt className="text-dark-slate/50">{t("openIssuesLabel")}</dt><dd className="text-base font-semibold">{openGithubIssues}</dd></div>
                  <div><dt className="text-dark-slate/50">{t("openPrsLabel")}</dt><dd className="text-base font-semibold">{openGithubPrs}</dd></div>
                </dl>
                {project.githubBoard.lastSyncError ? (
                  <p className="mt-3 text-xs text-watermelon">{t("syncFailedLabel", { error: project.githubBoard.lastSyncError })}</p>
                ) : project.githubBoard.lastSyncedAt ? (
                  <p className="mt-3 text-xs text-dark-slate/50">{t("syncedLabel", { time: relativeTime(project.githubBoard.lastSyncedAt, t) })}</p>
                ) : (
                  <p className="mt-3 text-xs text-dark-slate/50">{t("waitingFirstSyncLabel")}</p>
                )}
                <Link href={`/projects/${slug}/tasks`} className="mt-2 block text-xs text-seagrass hover:underline">{t("viewAsTasksLink")}</Link>
              </section>
            )}
          </aside>
        </div>
      </div>

      {/* Phone: the way to help always within reach */}
      {!isRealMember && (
        <div className="sticky bottom-0 z-30 flex items-center gap-3 border-t border-[#E4E4DF] bg-white px-4 py-3 lg:hidden">
          <p className="min-w-0 flex-1 text-xs text-dark-slate/60">{t("mobileHelpNote")}</p>
          <a href="#stod" className="rounded-xl bg-coral px-5 py-2.5 font-bold text-white">{t("mobileHelpCta")}</a>
        </div>
      )}
    </div>
  );
}
