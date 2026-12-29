import { workSoFar } from "@/lib/workSoFar";
import { githubWorkCounts } from "@/lib/githubWork";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import type { Metadata } from "next";
import { Link } from "@/i18n/navigation";
import { PenLine, Presentation } from "lucide-react";
import { isOnePlace } from "@/lib/featureFlags";
import { isAgentEmail } from "@/lib/aiAgents";
import { getVerifiedImpactReports } from "@/lib/impactReports";
import { phaseSteps } from "@/lib/phaseProgress";
import { loadProjectNow } from "@/lib/projectNow";
import { getLikeCommentData } from "@/lib/socialInteractions";
import FirstPage from "./FirstPage";
import ProjectQuickActions from "../ProjectQuickActions";
import LatestUpdateBox from "./LatestUpdateBox";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import ProjectNeedList from "@/components/ProjectNeedList";
import type { useTranslations } from "next-intl";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { JoinRequestsPanel } from "../JoinSection";
import FlagContentButton from "@/components/FlagContentButton";
import { getFounderWords } from "@/lib/founderWords";
import { latestInsight, type SynthesisContent } from "@/lib/ideaInsights";
import ProjectVoice, { FounderQuote } from "../ProjectVoice";
import StoryText from "../StoryText";
import StoryPart from "../StoryPart";
import SameDream from "../SameDream";
import { sameDream } from "@/lib/givenDreams";
import { loadStoryParts } from "@/lib/projectStory";
import { ASIDE_HEADING, BOX, DISPLAY } from "../pageStyle";
import { sameWords, storyParts, storySays, withoutOpening } from "@/lib/storyParts";
import { sdgLabelsFor, SDG_UN_URLS } from "@/lib/sdg";
import { SdgIcon } from "@/components/SdgIcon";
import Tooltip from "@/components/Tooltip";
import PublishedShare from "../PublishedShare";
import ProposeChange from "@/components/ProposeChange";
import QRCode from "qrcode";
import FirstTasksPanel from "../FirstTasksPanel";
import { getOpenFirstTasks } from "@/lib/firstTasks";
import { getAutoDoneKeys } from "@/lib/projectSignals";
import OwnershipBanner from "@/components/OwnershipBanner";
import { after } from "next/server";
import { advanceDreamHandover, myHandoverAsk } from "@/lib/dreamHandover";
import { isLastFounder, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { canWriteUpdateRole } from "@/lib/projectUpdates";
import { buildMetadata, APP_URL } from "@/lib/metadata";
import { shareDescription } from "@/lib/shareCard";
import { fetchActivityItems } from "@/lib/activityFeed";
import { resolveProjectContent } from "@/lib/contentTranslation";
import { routing } from "@/i18n/routing";
import type { Locale } from "next-intl";
import MiniCalendar from "../MiniCalendar";
import { VerifiedImpactPanel } from "@/components/VerifiedImpactPanel";
import { ImpactStoryCard } from "@/components/ImpactStoryCard";
import { InterestSection } from "@/components/InterestSection";
import StartApplicationButton from "@/components/StartApplicationButton";
import PhaseChecklistWidget from "../PhaseChecklistWidget";
import { isUsableModel, loadStartedFrom } from "@/lib/projectModels";

// How long a project is new on its own page.
const NEW_FOR_MS = 30 * 86_400_000;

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

  const project = await prisma.project.findUnique({
    where: { slug },
    include: {
      owner: { select: { name: true } },
      org: { select: { name: true, slug: true } },
      // The latest project update (#469), for the box in the right column.
      blogPosts: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, title: true, body: true, status: true, createdAt: true } },
      githubBoard: true,
      members: {
        include: {
          user: { select: { name: true, id: true, image: true, email: true, showProfile: true } },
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
      resourceNeeds: { where: { fulfilledAt: null }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { id: true, title: true } },
      forkedFromProject: { select: { title: true, slug: true } },
      // Förebild (#481): credited by name only.
      startedFromProject: { select: { title: true, slug: true, publishedAt: true, hiddenAt: true } },
      // What the dream answers (#619, #620), while that is public.
      challenge: { select: { slug: true, title: true, publishedAt: true, organisation: { select: { name: true, isPublic: true } } } },
      dreamFundingCall: { select: { slug: true, title: true, status: true, publishedAt: true, deadline: true, rolling: true } },
      forks: { select: { title: true, slug: true } },
      translations: locale !== routing.defaultLocale ? { where: { locale } } : false,
    },
  });
  if (!project) notFound();

  const content = resolveProjectContent(project, project.translations, locale as Locale);
  // Förebild (#481): the model this one started from, while it's still public,
  // and — for the team — its lessons, read live from the model.
  const startedFrom = project.startedFromProject?.publishedAt && !project.startedFromProject.hiddenAt ? project.startedFromProject : null;
  const answersChallenge = project.challenge?.publishedAt && project.challenge.organisation.isPublic ? project.challenge : null;
  const sharedToCall = project.dreamFundingCall?.publishedAt && project.dreamFundingCall.status !== "DRAFT" ? project.dreamFundingCall : null;
  // Applications can start from a public dream while the call is open (#620).
  const callOpenForApplications =
    !!sharedToCall && !!project.publishedAt && sharedToCall.status === "PUBLISHED" &&
    (sharedToCall.rolling || (!!sharedToCall.deadline && sharedToCall.deadline.getTime() > Date.now()));
  const founderWords = await getFounderWords(project.id, project.description);
  // Started from a dream given away without a name: the others who share it.
  const shared = await sameDream(project.id);

  const userId = session?.user?.id;
  const userMembership = project.members.find((m) => m.user.id === userId);
  // Site admins get the same project-level admin controls as a founder —
  // established precedent, see requireProjectRole's allowSiteAdmin default.
  const isOwnerOrAdmin = isLeadRole(userMembership?.role) || (!!userId && (await isSiteAdmin(userId)));
  const isMember = !!userMembership;
  // A released dream (#667): the viewer's own question, and the next step of
  // the handover if one is due (the outbox sweep does it too).
  const myHandover = project.abandonedAt && userId ? await myHandoverAsk(project.id, userId) : null;
  if (project.abandonedAt) after(() => advanceDreamHandover(project.id).catch(() => null));
  // Föreslå en ändring (#290): leads see what waits, everyone else logged in can propose.
  const canPropose = !!userId && !isOwnerOrAdmin && !!project.publishedAt && !project.hiddenAt;
  const pendingRevisions = isOwnerOrAdmin ? await prisma.projectRevision.count({ where: { projectId: project.id, status: "PENDING" } }) : 0;
  const tRev = await getTranslations("ProjectRevisions");
  const tPres = await getTranslations("ProjectPresentation");
  const tUpd = await getTranslations("ProjectUpdates");
  const tVeto = await getTranslations("FounderVeto");
  // A site-admin-hidden project (suspected criminal activity, see
  // contentModeration.ts) stays visible to its own members and site-admins,
  // 404s for everyone else — same pattern as idea/[id]'s hiddenAt gate.
  if (project.hiddenAt && !isMember && !isOwnerOrAdmin) notFound();

  // "Flöde i projekten" — real members (excludes the lightweight FOLLOWER
  // relationship) see the project's own feed above the project text;
  // everyone else sees it below, after the description/update sections.
  const isRealMember = isMember && userMembership?.role !== "FOLLOWER";
  const tModel = await getTranslations("ProjectModel");
  const startedFromLessons = startedFrom && isRealMember ? await loadStartedFrom(project.id) : null;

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
  const feedItems = await fetchActivityItems(6, { projectId: project.id, projectSlug: slug });
  const feedNewsItems = feedItems.filter((i) => !(i.targetType === "activityEvent" && !!i.activityType && TASK_EVENT_TYPES.has(i.activityType)));

  // The project's voice and what it has learned (#275), and the last gate decision.
  // The parts the team has told since (#968); the dream comes through founderWords.
  const tStory = await getTranslations("ProjectStory");
  const toldParts = (await loadStoryParts(project.id)).filter((p) => p.kind !== "DREAM");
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

  const [fundingCampaign, monthEvents, myOwnershipInterest, kanbanCards, checklistItems] =
    await Promise.all([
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

  const upcomingEvents = monthEvents.filter((e) => e.startsAt >= now);

  // Första uppgifter (#277): open to visitors; leads see how many sign-ups wait.
  const [openFirstTasks] = await Promise.all([
    isRealMember ? Promise.resolve([]) : getOpenFirstTasks(slug, userId ?? null),
  ]);

  const projectLinks: string[] = (project as typeof project & { links: string[] }).links ?? [];

  // #383, #962: the visitor's page. Under the card and the tabs: the project's
  // own story in one white box, and one narrow box with how to join in, where
  // they are, what they work for and how they decide.
  const github = await githubWorkCounts({ id: project.id, slug });
  // A task open to several is the way in (#1010).
  const wayIn = openFirstTasks[0]?.many ? openFirstTasks[0] : null;
  const work = workSoFar(kanbanCards, github.extraDone);
  // Without a picture the dream already stands in the picture's place (ProjectHero).
  const quote = project.imageUrl ? founderWords.dream : null;
  const started = [...project.members].sort((a, b) => Number(b.user.id === project.initiatorId) - Number(a.user.id === project.initiatorId)).find((m) => m.user.id === project.initiatorId || m.role === "FOUNDER");
  const quoteBy = started?.user.name?.trim() ? t("quoteBy", { name: started.user.name.trim() }) : null;
  const onCover = project.imageUrl ? null : founderWords.dream ?? content.summary;
  const story = storyParts(withoutOpening(content.description ?? "", onCover), quote);
  const nothingAsked = openFirstTasks.length === 0 && project.neededSkills.length === 0 && project.resourceNeeds.length === 0 && !fundingCampaign;
  const latestPost = project.blogPosts[0] ?? null;
  const canWriteUpdate = canWriteUpdateRole(userMembership?.role) || !!isOwnerOrAdmin;
  const showUpdate = !!latestPost || canWriteUpdate;
  const smallHead = "text-sm font-bold text-dark-slate";
  const asideLink = "inline-flex min-h-9 items-center text-base font-semibold underline underline-offset-4";

  // What both layouts of the page show.
  const storyActions = (
    <>
                {(isRealMember || isOwnerOrAdmin) && !project.removedAt && (
                  <Link href={`/projects/${slug}/beratta`} className="inline-flex items-center gap-1.5 rounded-full border border-[#D5D2CA] bg-white px-3 py-1.5 text-sm font-semibold text-dark-slate hover:bg-dry-sage/40">
                    <PenLine className="h-4 w-4" aria-hidden /> {tStory("tellMore")}
                  </Link>
                )}
                <Link href={`/projects/${slug}/presentation`} className="inline-flex items-center gap-1.5 rounded-full border border-[#D5D2CA] bg-white px-3 py-1.5 text-sm font-semibold text-dark-slate hover:bg-dry-sage/40">
                  <Presentation className="h-4 w-4" aria-hidden /> {tPres("open")}
                </Link>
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
                {userId && !isOwnerOrAdmin && <span className="ml-auto"><FlagContentButton targetType="Project" targetId={project.id} /></span>}
    </>
  );
  const connections = answersChallenge || sharedToCall || project.forkedFromProject || startedFrom || project.forks.length > 0 || projectLinks.length > 0 ? (
              <section className="space-y-2 bg-white p-5 text-base text-dark-slate/80">
                {answersChallenge && (
                  <p>
                    💡{" "}
                    {t.rich("answersChallenge", {
                      organisation: answersChallenge.organisation.name,
                      challenge: (chunks) => <Link href={`/challenges/${answersChallenge.slug}`} className="text-seagrass hover:underline">{chunks}</Link>,
                      title: answersChallenge.title,
                    })}
                  </p>
                )}
                {sharedToCall && (
                  <p>
                    💰{" "}
                    {t.rich("sharedToCall", {
                      call: (chunks) => <Link href={`/utlysningar/${sharedToCall.slug}`} className="text-seagrass hover:underline">{chunks}</Link>,
                      title: sharedToCall.title,
                    })}
                  </p>
                )}
                {project.forkedFromProject && (
                  <p>
                    {t("forkedFromLabel")}{" "}
                    <Link href={`/projects/${project.forkedFromProject.slug}`} className="text-seagrass hover:underline">{project.forkedFromProject.title}</Link>
                  </p>
                )}
                {startedFrom && (
                  <p>
                    {tModel.rich("startedFrom", {
                      model: (chunks) => <Link href={`/projects/${startedFrom.slug}`} className="text-seagrass hover:underline">{chunks}</Link>,
                      title: startedFrom.title,
                    })}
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
            ) : null;
  const money = fundingCampaign && (
                <section>
                  <h3 className={ASIDE_HEADING}>{t("moneyHeading")}</h3>
                  <div className="mt-2 flex items-end justify-between">
                    <span className="text-lg font-bold text-dark-slate">{raised.toLocaleString("sv-SE")}</span>
                    <span className="text-sm text-dark-slate/70">{t("fundingGoalLabel", { goal: fundingCampaign.goal.toLocaleString("sv-SE"), currency: fundingCampaign.currency })}</span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted-teal/20">
                    <div className="h-full rounded-full bg-[color:var(--c)]" style={{ width: `${fundingPct}%` }} />
                  </div>
                  <div className="mt-1 flex justify-between text-sm text-dark-slate/70">
                    <span className="font-semibold text-dark-slate">{t("fundingPercentLabel", { pct: fundingPct })}</span>
                    {daysLeft !== null && <span>{t("daysLeftLabel", { days: daysLeft })}</span>}
                  </div>
                  {fundingCampaign.expenses.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {fundingCampaign.expenses.slice(0, 3).map((exp) => (
                        <li key={exp.id} className="flex justify-between text-sm">
                          <span className="truncate pr-2 text-dark-slate/70">{exp.title}</span>
                          <span className="shrink-0 font-semibold tabular-nums">{exp.amount.toLocaleString("sv-SE")} {fundingCampaign.currency}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link href={`/projects/${slug}/funding`} className="mt-3 block w-full rounded-xl bg-coral px-4 py-2 text-center text-sm font-semibold text-white transition-colors hover:bg-coral/90">{t("supportProjectButton")}</Link>
                </section>
              );
  const lessons = startedFromLessons && (
              <section>
                <h2 className={ASIDE_HEADING}>{tModel("fromModelHeading")}</h2>
                <p className="mt-1 text-sm text-dark-slate/70">{tModel(startedFromLessons.lessons.length > 0 ? "fromModelBody" : "fromModelBodyNoLessons", { title: startedFromLessons.title })}</p>
                {startedFromLessons.lessons.length > 0 && (
                  <>
                    <p className={`${smallHead} mt-3`}>{tModel("lessonsHeading")}</p>
                    <ul className="mt-2 space-y-2 text-sm text-dark-slate/80">
                      {startedFromLessons.lessons.map((l, i) => (
                        <li key={i} className="border-l-2 border-seagrass/40 pl-3">
                          <span className="whitespace-pre-line">{l.text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 400)}</span>
                          {l.who && <span className="block text-xs text-dark-slate/50">– {l.who}</span>}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
                  <Link href={`/projects/${startedFromLessons.slug}/impact-model`} className="text-seagrass hover:underline">{tModel("seeImpactModel")}</Link>
                  <Link href={`/projects/${startedFromLessons.slug}`} className="text-seagrass hover:underline">{tModel("seeModel")}</Link>
                </div>
              </section>
            );
  const useAsModel = isUsableModel(project) && !isRealMember && (
              <section>
                <h2 className={ASIDE_HEADING}>{tModel("useHeading")}</h2>
                <p className="mt-1 text-base leading-snug text-dark-slate/80">{tModel("useBody")}</p>
                <Link href={`/projects/new?forebild=${slug}`} className="mt-3 inline-block rounded-full bg-seagrass px-4 py-2 text-sm font-semibold text-white hover:bg-seagrass/90">
                  {tModel("useButton")}
                </Link>
              </section>
            );
  const latestNews = feedNewsItems.length > 0 && (
                <section>
                  <h2 className={ASIDE_HEADING}>{t("latestNewsHeading")}</h2>
                  <ul className="mt-2 space-y-2.5">
                    {feedNewsItems.slice(0, 3).map((item) => (
                      <li key={item.id} className="text-sm leading-snug text-dark-slate">
                        <span className="font-semibold">{item.avatarName?.split(" ")[0] ?? "?"}</span> {item.action}
                        {item.body && <span className="line-clamp-1 text-dark-slate/75">{item.body.replace(/<[^>]*>/g, " ").trim()}</span>}
                        <span className="block text-sm text-dark-slate/70">{relativeTime(item.date, t)}</span>
                      </li>
                    ))}
                  </ul>
                  <Link href={`/projects/${slug}/activity`} className={asideLink}>{t("viewFullActivityFeed")}</Link>
                </section>
  );
  const latestUpdate = showUpdate && <LatestUpdateBox
                slug={slug}
                post={latestPost}
                canWrite={canWriteUpdate}
                labels={{
                  heading: tUpd("latestHeading"), none: tUpd("noUpdate"), readAll: tUpd("readAll"), write: tUpd("write"),
                  status: (st) => tUpd(`status_${st}`), ago: (days) => tUpd("daysAgo", { days }),
                }}
              />;
  const voice = (
              <ProjectVoice
                why={founderWords.why && !storySays(content.description, founderWords.why) ? founderWords.why : null}
                founderName={project.owner.name}
                learnings={learnings}
                labels={{
                  why: t("whyHeading"),
                  whyBy: t("whyBy", { name: project.owner.name?.split(" ")[0] ?? "" }),
                  learned: t("learnedHeading"),
                  learnedSource: t("learnedSource"),
                }}
              />
  );
  const told = (p: (typeof toldParts)[number]) => ({
    kind: p.kind,
    heading: p.heading ?? tStory(`q.${p.kind}.heading`),
    text: p.text,
    by: p.authorName ? tStory("byline", { name: p.authorName, date: p.createdAt.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric" }) }) : null,
  });

  // Ett projekt, en plats (#1073): the same facts as one surface, and what stands beside it is the right column.
  if (await isOnePlace(userId)) {
    const [mine, reports, faqs, coming] = await Promise.all([
      loadProjectNow(slug, userId ?? null),
      getVerifiedImpactReports(project.id),
      prisma.projectFaq.findMany({ where: { projectId: project.id, answer: { not: null } }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], take: 5, select: { id: true, question: true, answer: true } }),
      prisma.calendarEvent.findMany({ where: { projectSlug: slug, startsAt: { gte: now } }, orderBy: { startsAt: "asc" }, take: 3, select: { id: true, title: true, startsAt: true } }),
    ]);
    const team = project.members
      .filter((m) => m.role !== "FOLLOWER" && !isAgentEmail(m.user.email))
      .sort((a, b) => Number(b.role === "FOUNDER") - Number(a.role === "FOUNDER"));
    const starter = started?.user.name?.trim().split(" ")[0] ?? null;
    // On the note: the dream in someone's own words, else what the project says it is.
    const words = founderWords.dream ? { text: founderWords.dream, by: founderWords.dreamBy?.split(" ")[0] ?? starter } : content.summary ? { text: content.summary, by: null } : null;
    const day = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short", timeZone: "Europe/Stockholm" });
    const likes = await getLikeCommentData("project", project.id, userId ?? null);
    const [canLeave, joinRequest] = await Promise.all([
      isRealMember && userId ? isLastFounder(project.id, userId).then((last) => !last) : false,
      userId && !isMember ? prisma.projectJoinRequest.findFirst({ where: { projectId: project.id, userId }, select: { status: true } }) : null,
    ]);
    return (
      <>
        {publishedQr && <PublishedShare url={shareUrl} title={content.title} text={shareText} qr={publishedQr} slug={slug} />}
        <FirstPage
          slug={slug}
          locale={locale}
          userId={userId ?? null}
          viewer={{ lead: isOwnerOrAdmin, member: isRealMember }}
          project={{ ...project, ...content, summary: !project.imageUrl && (!founderWords.dream || sameWords(founderWords.dream, content.summary)) ? null : content.summary }}
          words={project.imageUrl ? null : words}
          badge={project.abandonedAt ? "leader" : project.publishedAt && Date.now() - project.publishedAt.getTime() < NEW_FOR_MS ? "new" : null}
          people={team.map((m) => ({ id: m.user.id, name: m.user.name?.trim() || "?", image: m.user.image, showProfile: m.user.showProfile }))}
          takeOver={project.abandonedAt && !myHandover ? { expressed: !!myOwnershipInterest, dream: project.phase === "IDEA" || project.phase === "SPRINT" } : null}
          actions={<ProjectQuickActions variant="first" projectId={project.id} slug={slug} userId={userId ?? null} isRealMember={isRealMember} canLeave={canLeave} initialIsFollowing={userMembership?.role === "FOLLOWER"} existingJoinStatus={joinRequest?.status ?? null} initialLikeCount={likes.likeCount} initialLiked={likes.liked} shareUrl={shareUrl} shareTitle={content.title} shareText={shareText} founderVeto={project.founderVeto} />}
          notices={(myHandover || (callOpenForApplications && sharedToCall) || (isOwnerOrAdmin && project.joinRequests.length > 0)) && (
            <div className="space-y-5 px-5 pt-6 sm:px-10">
              {myHandover && <OwnershipBanner slug={slug} isFounder={!!isOwnerOrAdmin} userId={userId ?? null} alreadyExpressedInterest={!!myOwnershipInterest} dream={project.phase === "IDEA" || project.phase === "SPRINT"} ask={{ askedBy: myHandover.askedBy, until: day(myHandover.until) }} />}
              {callOpenForApplications && sharedToCall && <StartApplicationButton slug={slug} callTitle={sharedToCall.title} loggedIn={!!userId} />}
              {isOwnerOrAdmin && <JoinRequestsPanel requests={project.joinRequests} slug={slug} />}
            </div>
          )}
          story={
            <>
              {story.before && <StoryText text={story.before} lang={content.lang} />}
              {quote && <FounderQuote quote={quote} by={founderWords.dreamBy ?? quoteBy} plain />}
              {story.after && <StoryText text={story.after} lang={content.lang} />}
              {!content.description && <p className="text-[17px] text-dark-slate">{t("noDescriptionYet")}</p>}
              {voice}
              {toldParts.map((p) => <section key={p.id}><StoryPart plain {...told(p)} /></section>)}
            </>
          }
          untold={!content.description && !quote && !founderWords.why && learnings.length === 0 && toldParts.length === 0}
          storyActions={<>{pendingRevisions > 0 && <Link href={`/projects/${slug}/changes`} className="rounded-full bg-[#FFE7D1] px-3 py-1.5 text-sm font-semibold text-[#7A2F00]">{tRev("pendingBadge", { count: pendingRevisions })}</Link>}{storyActions}</>}
          faqs={faqs.map((f) => ({ ...f, answer: f.answer ?? "" }))}
          reports={reports}
          steps={phaseSteps(project.phase, new Set([...autoDoneKeys, ...checklistItems.map((c) => c.itemKey)]))}
          news={(latestUpdate || latestNews) && <>{latestUpdate}{latestNews}</>}
          after={<>{shared && <SameDream dream={shared} />}<ImpactStoryCard projectId={project.id} slug={slug} locale={locale} /><InterestSection projectId={project.id} slug={slug} locale={locale} />{connections}</>}
          tasks={openFirstTasks}
          taskInLine={mine.kind === "free" ? mine.card.id : null}
          needs={{ skills: project.neededSkills, things: project.resourceNeeds, money }}
          events={coming.map((e) => ({ id: e.id, title: e.title, day: day(e.startsAt) }))}
          beside={<>{lessons}{useAsModel}</>}
        />
      </>
    );
  }

  return (
    <>
    {/* Next only scrolls up for a page whose top is out of sight, and this one
        starts under the layout's card: without a mark at the very top, opening
        a project from a list left the card above the screen (#998). */}
    <span aria-hidden className="pointer-events-none absolute left-0 top-0 h-px w-px" />
    <div className="flex flex-1 flex-col">
      {publishedQr && <PublishedShare url={shareUrl} title={content.title} text={shareText} qr={publishedQr} slug={slug} />}

      {/* The story on the left, one narrow box on the right — the same edges as the card */}
      <div className="mx-auto w-full max-w-[1012px] px-4 pb-6 pt-5 sm:max-w-[1044px] sm:px-8">
        {project.abandonedAt && (
          <div className={`${BOX} mb-5 p-4 [&>div]:mb-0`}>
            <OwnershipBanner
              slug={slug}
              isFounder={!!isOwnerOrAdmin}
              userId={userId ?? null}
              alreadyExpressedInterest={!!myOwnershipInterest}
              dream={project.phase === "IDEA" || project.phase === "SPRINT"}
              ask={myHandover ? { askedBy: myHandover.askedBy, until: myHandover.until.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short" }) } : null}
            />
          </div>
        )}
        {callOpenForApplications && sharedToCall && (
          <div className={`${BOX} mb-5 p-4`}>
            <StartApplicationButton slug={slug} callTitle={sharedToCall.title} loggedIn={!!userId} />
          </div>
        )}
        {isOwnerOrAdmin && project.joinRequests.length > 0 && (
          <div className={`${BOX} mb-5 p-4`}>
            <JoinRequestsPanel requests={project.joinRequests} slug={slug} />
          </div>
        )}

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_312px]">
          <div className="min-w-0 space-y-5 [&>section]:!rounded-[24px] [&>section]:!border-0 [&>section]:!p-5 sm:[&>section]:!px-10 sm:[&>section]:!py-8 [&>section]:shadow-[0_14px_40px_-22px_rgba(18,72,108,.45)]">
            <article id="berattelsen" className={`${BOX} scroll-mt-28 space-y-8 px-5 py-7 sm:px-10 sm:py-10`}>
              {pendingRevisions > 0 && (
                <Link href={`/projects/${slug}/changes`} className="inline-block rounded-full bg-coral/10 px-3 py-1 text-sm font-semibold text-[#B23A10] hover:bg-coral/20">
                  {tRev("pendingBadge", { count: pendingRevisions })} →
                </Link>
              )}
              {story.before && <StoryText text={story.before} lang={content.lang} />}
              {quote && <FounderQuote quote={quote} by={founderWords.dreamBy ?? quoteBy} />}
              {story.after && <StoryText text={story.after} lang={content.lang} />}
              {!content.description && <p className="text-base italic text-dark-slate/70">{t("noDescriptionYet")}</p>}
              {voice}
              {toldParts.map((p) => (
                <section key={p.id}>
                  <StoryPart {...told(p)} />
                </section>
              ))}
              <div className="flex flex-wrap items-center gap-3 border-t border-dark-slate/10 pt-5">
                {storyActions}
              </div>
            </article>

            {shared && <SameDream dream={shared} />}

            {/* What has happened lately, next to the story it goes on with */}
            {(showUpdate || feedNewsItems.length > 0) && (
            <div className={`${BOX} grid gap-x-10 gap-y-7 px-5 py-6 sm:px-10 sm:py-8 ${showUpdate && feedNewsItems.length > 0 ? "sm:grid-cols-2" : ""}`}>
              {latestUpdate}
              {/* Senaste nytt: the three latest news, the full feed is in the workspace */}
              {latestNews}
            </div>
            )}

            {/* Verified impact (PRD 4d) — renders nothing until a report is verified */}
            <VerifiedImpactPanel projectId={project.id} locale={locale} />
            <ImpactStoryCard projectId={project.id} slug={slug} locale={locale} />
            <InterestSection projectId={project.id} slug={slug} locale={locale} />

            {connections}
          </div>

          {/* The right column: one box with thin lines, how to join in first */}
          <aside className={`${BOX} min-w-0 divide-y divide-dark-slate/10 px-5 [&>section]:py-5`}>
            <section id="stod" className="scroll-mt-24">
              <h2 className={`${DISPLAY} text-2xl font-extrabold leading-tight text-dark-slate`}>{t("joinInHeading")}</h2>
              {nothingAsked && <p className="mt-2 text-base leading-snug text-dark-slate/80">{t("supportEmpty")}</p>}
              {!isRealMember && (
                <div className="mt-3">
                  <FirstTasksPanel tasks={openFirstTasks} slug={slug} projectTitle={content.title} userId={userId ?? null} textLang={project.contentLocale || "sv"} />
                </div>
              )}
              {project.neededSkills.length > 0 && (
                <div className="mt-5">
                  <h3 className={ASIDE_HEADING}>{t("seekingHeading")}</h3>
                  <ProjectNeedList needs={project.neededSkills} />
                </div>
              )}
              {(kanbanCards.length > 0 || work.done > 0) && (
                <p className="mt-4 text-sm text-dark-slate/70">{t.rich("workSoFar", { ...work, strong: (c) => <strong className="text-dark-slate">{c}</strong> })}</p>
              )}
              {money && <div className="mt-5">{money}</div>}
              {/* Resurser (#400): the things it takes in or borrows, as chips */}
              {project.resourceNeeds.length > 0 && (
                <div className="mt-5">
                  <h3 className={ASIDE_HEADING}>{t("thingsHeading")}</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {project.resourceNeeds.map((r) => (
                      <Link key={r.id} href={`/projects/${slug}/stod#resurs-${r.id}`} className="rounded-full bg-[#FDF1E2] px-3 py-1 text-sm font-semibold text-[#8A4F0A] hover:bg-[#FAE6CC]">{r.title}</Link>
                    ))}
                  </div>
                </div>
              )}
              <p className="mt-3"><Link href={`/projects/${slug}/stod`} className={asideLink}>{t("allSupport")}</Link></p>
            </section>

            {/* Where the project is: the phases, with the checklist leads tick */}
            <section>
              <PhaseChecklistWidget
                slug={slug}
                phase={project.phase}
                completedKeys={checklistItems.map((c) => c.itemKey)}
                autoDoneKeys={autoDoneKeys}
                canEdit={isOwnerOrAdmin}
                lastDecision={lastDecisionLabel}
              />
              <Link href={`/projects/${slug}/tidslinje`} className={asideLink}>{t("seeRoadmapLink")}</Link>
            </section>
            {project.sdgGoals.length > 0 && (
              <section>
                <h2 className={ASIDE_HEADING}>{t("goalsHeading")}</h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {project.sdgGoals.map((n) => (
                    <Tooltip key={n} lines={[t("sdgBadgeLabel", { number: n }), sdgLabelsFor(locale)[n] ?? ""]}>
                      <a href={SDG_UN_URLS[n] ?? "https://www.un.org/sustainabledevelopment/sustainable-development-goals/"} target="_blank" rel="noopener noreferrer" aria-label={sdgLabelsFor(locale)[n]} className="block transition-transform hover:scale-105 motion-reduce:transition-none"><SdgIcon n={n} size={60} /></a>
                    </Tooltip>
                  ))}
                </div>
              </section>
            )}
            {/* Grundarens veto (#917): what holds, before anyone joins. */}
            <section>
              <h2 className={ASIDE_HEADING}>{t("decideHeading")}</h2>
              <p className="mt-1 text-base leading-snug text-dark-slate" data-founder-veto={project.founderVeto}>{tVeto(`decide.${project.founderVeto}`)}</p>
            </section>
            {lessons}
            {/* Coming up (was the month calendar) */}
            {(isRealMember || upcomingEvents.length > 0) && (
              <section>
                <h2 className={ASIDE_HEADING}>{t("upcomingHeading")}</h2>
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
                <Link href={`/projects/${slug}/calendar`} className={asideLink}>{t("openCalendarLink")}</Link>
              </section>
            )}

            {useAsModel}
            {/* Undrar du något? — the way to the FAQ and to ask the team (#386) */}
            <section>
              <h2 className={ASIDE_HEADING}>{t("faqBoxHeading")}</h2>
              <Link href={`/projects/${slug}/faq`} className={asideLink}>{t("askUs")}</Link>
            </section>
          </aside>
        </div>
      </div>

      {/* Phone: the way to help always within reach */}
      {!isRealMember && (
        <div className="sticky z-30 flex items-center gap-3 border-t border-[#E4E4DF] bg-white px-4 py-3 lg:hidden" style={{ bottom: "var(--personal-bar-h, 0px)" }}>
          <p className="min-w-0 flex-1 text-xs text-dark-slate/60">{t("mobileHelpNote")}</p>
          <Link href={!wayIn ? `/projects/${slug}/stod` : wayIn.mine ? `/projects/${slug}/tasks?card=${wayIn.mine.id}` : `/projects/${slug}?take=${wayIn.id}`} className="rounded-xl bg-coral px-5 py-2.5 font-bold text-white">{t("mobileHelpCta")}</Link>
        </div>
      )}
    </div>
    </>
  );
}
