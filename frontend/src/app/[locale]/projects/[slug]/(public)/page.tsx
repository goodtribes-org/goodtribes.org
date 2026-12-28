import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import type { Metadata } from "next";
import { Link } from "@/i18n/navigation";
import { ArrowRight, PenLine, Presentation } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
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
import { storyParts, storySays, withoutOpening } from "@/lib/storyParts";
import { sdgLabelsFor, SDG_UN_URLS } from "@/lib/sdg";
import { SdgIcon } from "@/components/SdgIcon";
import Tooltip from "@/components/Tooltip";
import PublishedShare from "../PublishedShare";
import ProposeChange from "@/components/ProposeChange";
import QRCode from "qrcode";
import OwnershipBanner from "@/components/OwnershipBanner";
import { after } from "next/server";
import { advanceDreamHandover, myHandoverAsk } from "@/lib/dreamHandover";
import { isLeadRole, isSiteAdmin } from "@/lib/authz";
import { canWriteUpdateRole } from "@/lib/projectUpdates";
import { buildMetadata, APP_URL } from "@/lib/metadata";
import { shareDescription } from "@/lib/shareCard";
import { resolveProjectContent } from "@/lib/contentTranslation";
import { routing } from "@/i18n/routing";
import type { Locale } from "next-intl";
import { ImpactStoryCard } from "@/components/ImpactStoryCard";
import StartApplicationButton from "@/components/StartApplicationButton";
import { isUsableModel, loadStartedFrom } from "@/lib/projectModels";
import { BOX, CARD, H2, H3, LINK, PAGE, QUIET, TEXT } from "../pageStyle";
import ProjectHero from "../ProjectHero";
import GoToPart from "./GoToPart";
import HelpSection from "./HelpSection";
import MoneySection, { loadPublicMoney } from "./MoneySection";
import NewsSection, { loadNews } from "./NewsSection";
import QuestionsSection from "./QuestionsSection";
import ReadMore from "./ReadMore";
import ResultBand from "./ResultBand";
import TeamSection from "./TeamSection";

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

// Everything a visitor needs to decide whether to join in or support, on one
// page (#1064): what it is, what it has led to, the story and who we are, what
// you can do, the latest, the money and the questions. A part with nothing in
// it isn't shown. The work itself is in Arbetsytan.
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
  const tPage = await getTranslations("ProjectPage");

  const project = await prisma.project.findUnique({
    where: { slug },
    include: {
      owner: { select: { name: true } },
      org: { select: { name: true, slug: true } },
      members: {
        include: {
          user: { select: { name: true, id: true } },
        },
        orderBy: { joinedAt: "asc" },
      },
      joinRequests: {
        where: { status: "pending" },
        include: { user: { select: { id: true, name: true, image: true } } },
      },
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
  // A site-admin-hidden project (suspected criminal activity, see
  // contentModeration.ts) stays visible to its own members and site-admins,
  // 404s for everyone else — same pattern as idea/[id]'s hiddenAt gate.
  if (project.hiddenAt && !isMember && !isOwnerOrAdmin) notFound();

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

  // The project's voice and what it has learned (#275).
  // The parts the team has told since (#968); the dream comes through founderWords.
  const tStory = await getTranslations("ProjectStory");
  const toldParts = (await loadStoryParts(project.id)).filter((p) => p.kind !== "DREAM");
  const [synthesis, news, money, myOwnershipInterest] = await Promise.all([
    latestInsight<SynthesisContent>(project.id, "INTERVIEW_SYNTHESIS"),
    loadNews(project.id, slug),
    loadPublicMoney(project.id),
    userId && project.abandonedAt
      ? prisma.projectOwnershipInterest.findUnique({ where: { projectId_userId: { projectId: project.id, userId } }, select: { id: true } })
      : null,
  ]);
  const learnings = (synthesis?.content.learnings ?? []).slice(0, 3);
  const projectLinks: string[] = (project as typeof project & { links: string[] }).links ?? [];

  // Without a picture the dream already stands in the picture's place (ProjectHero).
  const quote = project.imageUrl ? founderWords.dream : null;
  const started = [...project.members].sort((a, b) => Number(b.user.id === project.initiatorId) - Number(a.user.id === project.initiatorId)).find((m) => m.user.id === project.initiatorId || m.role === "FOUNDER");
  const quoteBy = started?.user.name?.trim() ? t("quoteBy", { name: started.user.name.trim() }) : null;
  const onCover = project.imageUrl ? null : founderWords.dream ?? content.summary;
  const story = storyParts(withoutOpening(content.description ?? "", onCover), quote);
  const canWriteNews = canWriteUpdateRole(userMembership?.role) || !!isOwnerOrAdmin;
  const showNews = !!news.post || news.events.length > 0 || canWriteNews;
  const showMoney = money.rows > 0 || !!money.campaign || isOwnerOrAdmin;
  const inTeam = isRealMember || isOwnerOrAdmin;
  const related = !!(answersChallenge || sharedToCall || project.forkedFromProject || startedFrom || project.forks.length > 0 || projectLinks.length > 0);
  const hasStory = !!(project.description || quote || founderWords.why || toldParts.length > 0 || learnings.length > 0);
  const useAsModel = isUsableModel(project) && !isRealMember;

  return (
    <>
    {/* Next only scrolls up for a page whose top is out of sight, and this one
        starts under the layout's row: without a mark at the very top, opening
        a project from a list left the card above the screen (#998). */}
    <span aria-hidden className="pointer-events-none absolute left-0 top-0 h-px w-px" />
    <GoToPart />
    <div className={`${PAGE} grid gap-6 pb-8 pt-5 [&>*]:min-w-0`}>
      {publishedQr && <PublishedShare url={shareUrl} title={content.title} text={shareText} qr={publishedQr} slug={slug} />}
      {isOwnerOrAdmin && project.joinRequests.length > 0 && (
        <div className={`${BOX} p-4`}><JoinRequestsPanel requests={project.joinRequests} slug={slug} /></div>
      )}
      <div><ProjectHero slug={slug} locale={locale} /></div>
      <ResultBand projectId={project.id} locale={locale} />

      <div className={`grid items-start gap-6 ${hasStory || inTeam ? "lg:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
        {(hasStory || inTeam) && <article id="berattelsen" className={CARD}>
              {pendingRevisions > 0 && (
                <Link href={`/projects/${slug}/changes`} className="inline-block rounded-full bg-coral/10 px-3 py-1 text-sm font-semibold text-[#B23A10] hover:bg-coral/20">
                  {tRev("pendingBadge", { count: pendingRevisions })} →
                </Link>
              )}
          <ReadMore label={tPage("readAll")}>
              {story.before && <StoryText text={story.before} lang={content.lang} />}
              {quote && <FounderQuote quote={quote} by={founderWords.dreamBy ?? quoteBy} />}
              {story.after && <StoryText text={story.after} lang={content.lang} />}
              {!hasStory && <p className={TEXT}>{t("noDescriptionYet")}</p>}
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
              {toldParts.map((p) => (
                <section key={p.id}>
                  <StoryPart
                    kind={p.kind}
                    heading={p.heading ?? tStory(`q.${p.kind}.heading`)}
                    text={p.text}
                    by={p.authorName ? tStory("byline", { name: p.authorName, date: p.createdAt.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric" }) }) : null}
                  />
                </section>
              ))}
          </ReadMore>
              <div className="flex flex-wrap items-center gap-3 mt-5">
                {(isRealMember || isOwnerOrAdmin) && !project.removedAt && (
                  <Link href={`/projects/${slug}/beratta`} className={QUIET}>
                    <PenLine className="h-4 w-4" aria-hidden /> {tStory("tellMore")}
                  </Link>
                )}
                {isOwnerOrAdmin && <Link href={`/projects/${slug}/edit`} className={QUIET}>{tPage("changeText")}</Link>}
                <Link href={`/projects/${slug}/presentation`} className={QUIET}>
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
              </div>
        </article>}
        <TeamSection projectId={project.id} slug={slug} locale={locale} founderVeto={project.founderVeto} isLead={isOwnerOrAdmin} />
      </div>

      {shared && <SameDream dream={shared} />}
      <div className="empty:hidden"><ImpactStoryCard projectId={project.id} slug={slug} locale={locale} /></div>

      <HelpSection project={{ ...project, title: content.title }} locale={locale} userId={userId ?? null} isLead={isOwnerOrAdmin} isRealMember={isRealMember}>
        {project.abandonedAt || (callOpenForApplications && sharedToCall) ? (
          <div className="mt-6 grid gap-4">
            {project.abandonedAt && (
              <div className="rounded-[18px] bg-white p-5 [&>div]:mb-0">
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
              <div className="rounded-[18px] bg-white p-5"><StartApplicationButton slug={slug} callTitle={sharedToCall.title} loggedIn={!!userId} /></div>
            )}
          </div>
        ) : null}
      </HelpSection>

      {(showNews || showMoney) && (
        <div className={`grid items-start gap-6 ${showNews && showMoney ? "lg:grid-cols-2" : ""}`}>
          {showNews && <NewsSection slug={slug} locale={locale} news={news} canWrite={canWriteNews} />}
          {showMoney && <MoneySection slug={slug} locale={locale} money={money} isLead={isOwnerOrAdmin} />}
        </div>
      )}

      <QuestionsSection projectId={project.id} slug={slug} userId={userId ?? null} isLead={isOwnerOrAdmin} />

      {(project.sdgGoals.length > 0 || related || startedFromLessons || useAsModel || !inTeam) && (
        <section className={`${CARD} grid gap-7 [&>*]:min-w-0`}>
          <h2 className={H2}>{tPage("about")}</h2>
          {project.sdgGoals.length > 0 && (
            <div>
              <h3 className={H3}>{t("goalsHeading")}</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {project.sdgGoals.map((n) => (
                    <Tooltip key={n} lines={[t("sdgBadgeLabel", { number: n }), sdgLabelsFor(locale)[n] ?? ""]}>
                      <a href={SDG_UN_URLS[n] ?? "https://www.un.org/sustainabledevelopment/sustainable-development-goals/"} target="_blank" rel="noopener noreferrer" aria-label={sdgLabelsFor(locale)[n]} className="block transition-transform hover:scale-105 motion-reduce:transition-none"><SdgIcon n={n} size={60} /></a>
                    </Tooltip>
                  ))}
                </div>
            </div>
          )}
          {related && (
            <div className="space-y-2 text-[17px] text-dark-slate [overflow-wrap:anywhere]">
                {answersChallenge && (
                  <p>
                    {t.rich("answersChallenge", {
                      organisation: answersChallenge.organisation.name,
                      challenge: (chunks) => <Link href={`/challenges/${answersChallenge.slug}`} className="font-semibold underline underline-offset-4">{chunks}</Link>,
                      title: answersChallenge.title,
                    })}
                  </p>
                )}
                {sharedToCall && (
                  <p>
                    {t.rich("sharedToCall", {
                      call: (chunks) => <Link href={`/utlysningar/${sharedToCall.slug}`} className="font-semibold underline underline-offset-4">{chunks}</Link>,
                      title: sharedToCall.title,
                    })}
                  </p>
                )}
                {project.forkedFromProject && (
                  <p>
                    {t("forkedFromLabel")}{" "}
                    <Link href={`/projects/${project.forkedFromProject.slug}`} className="font-semibold underline underline-offset-4">{project.forkedFromProject.title}</Link>
                  </p>
                )}
                {startedFrom && (
                  <p>
                    {tModel.rich("startedFrom", {
                      model: (chunks) => <Link href={`/projects/${startedFrom.slug}`} className="font-semibold underline underline-offset-4">{chunks}</Link>,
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
                        <Link href={`/projects/${f.slug}`} className="font-semibold underline underline-offset-4">{f.title}</Link>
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
                          <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">{hostname}</a>
                        </li>
                      );
                    })}
                  </ul>
                )}
            </div>
          )}
          {startedFromLessons && (
            <div>
              <h3 className={H3}>{tModel("fromModelHeading")}</h3>
                <p className="mt-1 text-[16px] text-dark-slate">{tModel(startedFromLessons.lessons.length > 0 ? "fromModelBody" : "fromModelBodyNoLessons", { title: startedFromLessons.title })}</p>
                {startedFromLessons.lessons.length > 0 && (
                  <>
                    <p className="mt-3 text-[16px] font-bold text-dark-slate">{tModel("lessonsHeading")}</p>
                    <ul className="mt-2 space-y-2 text-[16px] text-dark-slate">
                      {startedFromLessons.lessons.map((l, i) => (
                        <li key={i} className="border-l-2 border-seagrass/40 pl-3">
                          <span className="whitespace-pre-line">{l.text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 400)}</span>
                          {l.who && <span className="block text-[15px] text-dark-slate/80">– {l.who}</span>}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[15px] font-semibold">
                  <Link href={`/projects/${startedFromLessons.slug}/impact-model`} className="inline-flex min-h-11 items-center underline underline-offset-4">{tModel("seeImpactModel")}</Link>
                  <Link href={`/projects/${startedFromLessons.slug}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{tModel("seeModel")}</Link>
                </div>
            </div>
          )}
          {useAsModel && (
            <div>
              <h3 className={H3}>{tModel("useHeading")}</h3>
              <p className={`${TEXT} mt-1 max-w-[680px]`}>{tModel("useBody")}</p>
              <Link href={`/projects/new?forebild=${slug}`} className={`${QUIET} mt-3`}>{tModel("useButton")}</Link>
            </div>
          )}
          {!inTeam && <Link href={`/projects/${slug}/arbetsyta`} className={LINK}>{tPage("howWeWork")} <ArrowRight aria-hidden className="h-4 w-4" /></Link>}
        </section>
      )}
    </div>
    </>
  );
}
