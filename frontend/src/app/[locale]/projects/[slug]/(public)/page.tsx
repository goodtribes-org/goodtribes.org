import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import type { Metadata } from "next";
import Link from "next/link";
import { Presentation } from "lucide-react";
import LatestUpdateBox from "./LatestUpdateBox";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { getTranslations } from "next-intl/server";
import type { useTranslations } from "next-intl";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { JoinRequestsPanel } from "../JoinSection";
import FlagContentButton from "@/components/FlagContentButton";
import { SDG_COLORS } from "@/lib/sdg";
import { getFounderWords } from "@/lib/founderWords";
import { latestInsight, type SynthesisContent } from "@/lib/ideaInsights";
import ProjectVoice from "../ProjectVoice";
import PublishedShare from "../PublishedShare";
import ProposeChange from "@/components/ProposeChange";
import QRCode from "qrcode";
import FirstTasksPanel from "../FirstTasksPanel";
import { getOpenFirstTasks } from "@/lib/firstTasks";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { getAutoDoneKeys } from "@/lib/projectSignals";
import OwnershipBanner from "@/components/OwnershipBanner";
import { after } from "next/server";
import { advanceDreamHandover, myHandoverAsk } from "@/lib/dreamHandover";
import { isLeadRole, isSiteAdmin } from "@/lib/authz";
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
import MostActiveMembersWidget from "../MostActiveMembersWidget";
import { isUsableModel, loadStartedFrom } from "@/lib/projectModels";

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
  const tPub = await getTranslations("ProjectPublic");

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
  const sdgGoalsList = (project as typeof project & { sdgGoals: number[] }).sdgGoals;
  const sdgColorA = SDG_COLORS[sdgGoalsList[0]] ?? "#254441";
  const founderWords = await getFounderWords(project.id, project.description);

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

  const [latestUpdate, fundingCampaign, monthEvents, myOwnershipInterest, kanbanCards, tokenTotals, checklistItems] =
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

  const upcomingEvents = monthEvents.filter((e) => e.startsAt >= now);

  // Första uppgifter (#277): open to visitors; leads see how many sign-ups wait.
  const [openFirstTasks] = await Promise.all([
    isRealMember ? Promise.resolve([]) : getOpenFirstTasks(slug, userId ?? null),
  ]);

  const projectLinks: string[] = (project as typeof project & { links: string[] }).links ?? [];

  const memberMap = new Map(project.members.map((m) => [m.user.id, m.user]));
  const mostActiveMembers = tokenTotals
    .map((t) => {
      const user = memberMap.get(t.userId);
      if (!user) return null;
      return { id: user.id, name: user.name ?? "Okänd", image: user.image, showProfile: user.showProfile, tokens: t._sum.tokens ?? 0 };
    })
    .filter((m): m is NonNullable<typeof m> => m !== null);

  // #383: the visitor's page — one card (picture and the way in), the menu row,
  // then the story with a narrow column of what the project needs. Every part
  // of the old page is still here, only placed anew.
  const work = {
    done: kanbanCards.filter((c) => c.column === "DONE").length,
    doing: kanbanCards.filter((c) => c.column === "DOING" || c.column === "REVIEW").length,
    free: kanbanCards.filter((c) => c.column === "TODO" && !c.assigneeId).length,
  };
  const box = "rounded-2xl border border-[#E4E4DF] bg-white p-4";
  const boxHead = "text-xs font-bold uppercase tracking-[0.08em] text-dark-slate/55";

  return (
    <div className="flex flex-1 flex-col">
      {publishedQr && <PublishedShare url={shareUrl} title={content.title} text={shareText} qr={publishedQr} slug={slug} />}

      {/* The story on the left, a narrow column of short boxes on the right — the same edges as the card */}
      <div className="mx-auto w-full max-w-[1012px] px-4 pb-12 pt-6 sm:max-w-[1044px] sm:px-8">
        {project.abandonedAt && (
          <div className="mb-6">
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
          <div className="mb-6">
            <StartApplicationButton slug={slug} callTitle={sharedToCall.title} loggedIn={!!userId} />
          </div>
        )}
        {isOwnerOrAdmin && project.joinRequests.length > 0 && (
          <div className="mb-6">
            <JoinRequestsPanel requests={project.joinRequests} slug={slug} />
          </div>
        )}

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-12">
          <div className="min-w-0 space-y-8">
            <section>
              <div className="mb-4 flex items-center justify-end gap-3">
                <Link href={`/projects/${slug}/presentation`} className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4DF] bg-white px-3 py-1 text-sm font-semibold text-dark-slate hover:bg-dry-sage/40">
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
                {pendingRevisions > 0 && (
                  <Link href={`/projects/${slug}/changes`} className="rounded-full bg-coral/10 px-3 py-1 text-sm font-semibold text-coral hover:bg-coral/20">
                    {tRev("pendingBadge", { count: pendingRevisions })} →
                  </Link>
                )}
              </div>
              <>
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
              </>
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
                    <Link href={`/projects/${slug}/uppdateringar`} className="text-xs font-medium text-seagrass hover:text-seagrass/80">{t("allUpdatesLink")}</Link>
                  </div>
                </div>
              </section>
            )}

            <InterestSection projectId={project.id} slug={slug} locale={locale} />

            {answersChallenge || sharedToCall || project.forkedFromProject || startedFrom || project.forks.length > 0 || projectLinks.length > 0 ? (
              <section className="space-y-2 rounded-2xl bg-[#F6F6F3] p-5 text-sm text-dark-slate/70">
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
            ) : null}

            {userId && !isOwnerOrAdmin && (
              <div className="flex justify-end">
                <FlagContentButton targetType="Project" targetId={project.id} />
              </div>
            )}
          </div>

          {/* The right column: short boxes, each worth a visitor's glance */}
          <aside className="flex flex-col gap-4">
            {startedFromLessons && (
              <section className={box}>
                <h2 className={`${newHomeDisplayFont.className} text-xl font-bold text-dark-slate`}>{tModel("fromModelHeading")}</h2>
                <p className="mt-1 text-sm text-dark-slate/70">{tModel(startedFromLessons.lessons.length > 0 ? "fromModelBody" : "fromModelBodyNoLessons", { title: startedFromLessons.title })}</p>
                {startedFromLessons.lessons.length > 0 && (
                  <>
                    <p className={`${boxHead} mt-3`}>{tModel("lessonsHeading")}</p>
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
            )}
            {isUsableModel(project) && !isRealMember && (
              <section className={box}>
                <h2 className={`${newHomeDisplayFont.className} text-xl font-bold text-dark-slate`}>{tModel("useHeading")}</h2>
                <p className="mt-1 text-sm text-dark-slate/70">{tModel("useBody")}</p>
                <Link href={`/projects/new?forebild=${slug}`} className="mt-3 inline-block rounded-full bg-seagrass px-4 py-2 text-sm font-semibold text-white hover:bg-seagrass/90">
                  {tModel("useButton")}
                </Link>
              </section>
            )}
            <LatestUpdateBox
              slug={slug}
              post={project.blogPosts[0] ?? null}
              canWrite={canWriteUpdateRole(userMembership?.role) || !!isOwnerOrAdmin}
              box={box}
              boxHead={boxHead}
              labels={{
                heading: tUpd("latestHeading"), none: tUpd("noUpdate"), readAll: tUpd("readAll"), write: tUpd("write"),
                status: (st) => tUpd(`status_${st}`), ago: (days) => tUpd("daysAgo", { days }),
              }}
            />
            <section id="stod" className={`${box} scroll-mt-24`}>
              <div className="flex items-baseline justify-between gap-2"><h2 className={`${newHomeDisplayFont.className} text-xl font-bold text-dark-slate`}>{t("needsHeading")}</h2><Link href={`/projects/${slug}/stod`} className="shrink-0 text-xs font-semibold text-seagrass hover:underline">{tPub("seeAllSupport")}</Link></div>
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
              {/* Resurser (#400): the things it takes in or borrows, as chips */}
              {project.resourceNeeds.length > 0 && (
                <div className="mt-4 border-t border-[#EFECE5] pt-3">
                  <p className={boxHead}>{tPub("resourcesHeading")}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {project.resourceNeeds.map((r) => (
                      <Link key={r.id} href={`/projects/${slug}/stod#resurs-${r.id}`} className="rounded-full bg-[#FDF1E2] px-2.5 py-1 text-xs font-semibold text-[#9A5B10] hover:bg-[#FAE6CC]">{r.title}</Link>
                    ))}
                  </div>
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
              <Link href={`/projects/${slug}/tidslinje`} className="mt-2 block text-sm font-semibold text-seagrass hover:underline">{t("seeRoadmapLink")}</Link>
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

            {/* Senaste nytt: the three latest news, the full feed is in the workspace */}
            {feedNewsItems.length > 0 && (
              <section className={box}>
                <p className={boxHead}>{t("latestNewsHeading")}</p>
                <ul className="mt-2 space-y-2.5">
                  {feedNewsItems.slice(0, 3).map((item) => (
                    <li key={item.id} className="text-sm leading-snug text-dark-slate">
                      <span className="font-semibold">{item.avatarName?.split(" ")[0] ?? "?"}</span> {item.action}
                      {item.body && <span className="line-clamp-1 text-dark-slate/60">{item.body.replace(/<[^>]*>/g, " ").trim()}</span>}
                      <span className="block text-xs text-dark-slate/45">{relativeTime(item.date, t)}</span>
                    </li>
                  ))}
                </ul>
                <Link href={`/projects/${slug}/activity`} className="mt-3 block text-xs font-semibold text-seagrass hover:underline">{t("viewFullActivityFeed")}</Link>
              </section>
            )}
            {/* Undrar du något? — the way to the FAQ and to ask the team (#386) */}
            <section className={box}>
              <p className="text-sm font-semibold text-dark-slate">{t("faqBoxHeading")}</p>
              <p className="mt-1 text-sm text-dark-slate/60">{t("faqBoxText")}</p>
              <Link href={`/projects/${slug}/faq`} className="mt-3 block rounded-xl border border-[#E4E4DF] bg-white py-2 text-center text-sm font-semibold text-dark-slate hover:bg-[#F6F6F3]">{t("faqBoxCta")}</Link>
            </section>
          </aside>
        </div>
      </div>

      {/* Phone: the way to help always within reach */}
      {!isRealMember && (
        <div className="sticky z-30 flex items-center gap-3 border-t border-[#E4E4DF] bg-white px-4 py-3 lg:hidden" style={{ bottom: "var(--personal-bar-h, 0px)" }}>
          <p className="min-w-0 flex-1 text-xs text-dark-slate/60">{t("mobileHelpNote")}</p>
          <a href={`/projects/${slug}/stod`} className="rounded-xl bg-coral px-5 py-2.5 font-bold text-white">{t("mobileHelpCta")}</a>
        </div>
      )}
    </div>
  );
}
