import { CHALLENGE_CARD_SELECT, canManageChallenges, daysLeft, isOpenForIdeas } from "@/lib/challenges";
import { representsOrganisation } from "@/lib/resourceOffers";
import { resolveChallengeContent, resolveOrgContent, resolveProjectContent } from "@/lib/contentTranslation";
import { BadgeCheck, Lock, Star } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { ChallengeListCard } from "@/components/listsida/ChallengeCards";
import { ShareDream } from "@/components/listsida/ListPage";
import { GRID, PILL, PILL_DARK, tone } from "@/components/listsida/styles";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { VALUES } from "@/components/ny-startsida/values";
import ListCard from "@/components/projektlista/ListCard";
import { splitOrgStory } from "@/lib/orgStory";
import { skillName } from "@/lib/skillNames";
import { toProxyUrl } from "@/lib/storageUrl";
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
import FlagContentButton from "@/components/FlagContentButton";
import OrgReviewButton from "@/components/OrgReviewButton";
import ResourceLibrary from "@/components/ResourceLibrary";
import ActivityTimeline, { type EventMeta } from "@/components/ActivityTimeline";
import OrgTourGate from "@/components/OrgTourGate";
import { buildMetadata, APP_URL } from "@/lib/metadata";
import PictureOr from "@/components/listsida/PictureOr";
import ShareButton from "@/components/ShareButton";
import LikeCommentBlock from "@/components/LikeCommentBlock";
import { getLikeCommentData } from "@/lib/socialInteractions";
import { canManageOrgGoals, linkableProjects, loadOrgGoals } from "@/lib/orgGoals";
import OrgGoals from "./OrgGoals";
import OrgPeople from "./OrgPeople";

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

// Stiftelsen GoodTribes, which holds every project on the platform.
const FOUNDATION_ORG_SLUG = "stiftelsen-goodtribes";
const MAX_FACES = 12;

// What a project card needs.
const CARD_PROJECT = {
  slug: true, title: true, summary: true, description: true, contentLocale: true, phase: true, archivedAt: true, imageUrl: true, sdgGoals: true, ownerId: true,
  members: { where: { role: { not: "FOLLOWER" } }, select: { userId: true } },
  neededSkills: { select: { skill: { select: { name: true } } } },
  translations: { select: { locale: true, title: true, summary: true, description: true } },
} satisfies Prisma.ProjectSelect;
type CardProject = Prisma.ProjectGetPayload<{ select: typeof CARD_PROJECT }>;

function Face({ name, href, note }: { name: string; href?: string; note?: string }) {
  const inner = (
    <>
      <span aria-hidden className={`${newHomeDisplayFont.className} flex h-20 w-20 items-center justify-center rounded-full text-2xl font-extrabold text-navy ${tone("feel").tint}`}>{name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</span>
      <span className={`max-w-full break-words ${href ? "group-hover:underline" : ""}`}>{name.split(" ")[0]}</span>
      {note && <span className="text-sm font-normal text-[#4A514D]">{note}</span>}
    </>
  );
  const cls = "flex w-[104px] flex-col items-center gap-1.5 text-center text-base font-semibold leading-tight";
  return href ? <Link href={href} className={`group ${cls}`}>{inner}</Link> : <span className={cls}>{inner}</span>;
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
  const ORG_EVENT_META: EventMeta = {
    member_joined: { icon: "👤", label: (_, a) => t("memberJoinedEvent", { actor: a }) },
    project_added: { icon: "📁", label: (p, a) => t("projectAddedEvent", { actor: a, title: String(p.title ?? "") }) },
  };
  const { tab } = await searchParams;
  const session = await auth();
  const userId = session?.user?.id;

  const org = await prisma.organisation.findUnique({
    where: { slug },
    include: {
      owner: { select: { id: true, name: true, showProfile: true } },
      members: {
        include: { user: { select: { id: true, name: true, showProfile: true } } },
        orderBy: { joinedAt: "asc" },
      },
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
  // Files and activity open under the members' row of tools.
  const panel = isMemberOrOwner && (tab === "resources" || tab === "activity") ? tab : null;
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

  const [pendingJoinRequests, orgProjects, reviewAgg, recentReviews, orgFiles, orgActivity] = await Promise.all([
    canAnswerJoins
      ? prisma.organisationJoinRequest.findMany({
          where: { organisationId: org.id, status: "pending" },
          include: { user: { select: { id: true, name: true, image: true } } },
          orderBy: { createdAt: "asc" },
        })
      : Promise.resolve([]),
    prisma.project.findMany({
      where: { orgId: org.id, ...PUBLIC_PROJECT_WHERE },
      select: CARD_PROJECT,
      orderBy: { createdAt: "desc" },
    }),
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
    panel === "resources"
      ? prisma.file.findMany({
          where: { organisationId: org.id },
          select: { id: true, key: true, name: true, size: true, mimeType: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    panel === "activity"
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
      project: { select: { ...CARD_PROJECT, org: { select: { name: true } } } },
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
  const display = newHomeDisplayFont.className;
  const h2 = `${display} text-[32px] font-extrabold leading-tight`;
  const v = VALUES.feel;
  const { intro, story: paragraphs } = splitOrgStory(story.value);
  // The open question that closes first gets the wide panel; other questions
  // (and the leads' drafts) come as cards below it.
  const [question, ...openQuestions] = orgChallenges.filter((c) => isOpenForIdeas(c)).sort((a, b) => a.closesAt.getTime() - b.closesAt.getTime());
  const moreQuestions = [...openQuestions, ...orgChallenges.filter((c) => !isOpenForIdeas(c))];
  const questionTitle = question ? resolveChallengeContent({ ...question, description: null }, question.translations, locale as Locale).title : null;
  const toCard = (p: CardProject) => ({ ...p, ...resolveProjectContent(p, p.translations, locale as Locale), people: new Set([p.ownerId, ...p.members.map((m) => m.userId)]).size });
  // The contact person first, then everyone else.
  const people = [
    { id: org.owner.id, name: ownerName, showProfile: org.owner.showProfile },
    ...org.members.filter((m) => m.userId !== org.ownerId).map((m) => ({ id: m.userId, name: m.user.name ?? t("anonymousAuthor"), showProfile: m.user.showProfile })),
  ];
  const tools = [
    isOwner && { href: `/org/${slug}/edit`, label: t("editButton"), tour: "org-edit" },
    canStartChallenge && { href: `/org/${slug}/challenges/new`, label: t("newQuestionLink") },
    isMemberOrOwner && { href: `/org/${slug}/partnerships`, label: t("partnershipsButton") },
    representsOrg && { href: `/org/${slug}/resurser`, label: resourceOfferCount > 0 ? `${t("resourceOffersLink")} (${resourceOfferCount})` : t("resourceOffersLink") },
    isMemberOrOwner && { href: `/org/${slug}?tab=resources#verktyg`, label: t("resourcesTab"), tour: "org-resources-tab" },
    isMemberOrOwner && { href: `/org/${slug}?tab=activity#verktyg`, label: t("activityTab") },
    canStartChallenge && { href: `/org/${slug}/webhooks`, label: t("webhooksLink") },
  ].filter((x) => !!x);
  const whitePill = `${PILL} bg-white text-[#1B1F1D] hover:bg-[#1B1F1D] hover:text-white focus-visible:outline-current`;

  const hiker = (
    <div aria-hidden className="relative hidden w-[400px] shrink-0 items-end justify-center [clip-path:inset(0_0_0_-200px_round_0_24px_24px_0)] md:flex lg:w-[460px]">
      <span className="absolute -bottom-[62%] left-1/2 aspect-square w-[118%] -translate-x-1/2 rounded-full" style={{ background: v.tint }} />
      <img src={v.person} alt="" className="relative h-[300px] w-auto select-none" />
    </div>
  );

  return (
    <>
      <style>{`main:has([data-list-page]){max-width:none;padding:0}@media(min-width:2200px){[data-list-page]{zoom:1.3}}`}</style>
      <div data-list-page className="mx-auto w-full max-w-7xl px-5 pb-20 pt-6 text-[#1B1F1D] sm:px-6">
        <OrgTourGate organisationId={org.id} show={isOwner && !org.tourDismissedAt} />
        <Link href="/org" className="mb-3 inline-flex min-h-11 items-center text-base font-semibold text-navy underline underline-offset-4">{t("allOrganisations")}</Link>

        <header className={`flex rounded-[24px] md:min-h-[380px] ${v.bg} ${v.ink}`}>
          <div className="relative z-10 flex min-w-0 flex-1 flex-col items-start justify-center p-7 sm:p-10">
            <h1 className={`${display} max-w-full text-balance hyphens-auto break-words font-extrabold leading-[1.03] tracking-tight ${org.name.split(/\s/).some((w) => w.length > 13) ? "text-[30px] sm:text-[52px]" : org.name.length > 40 ? "text-[32px] sm:text-[44px]" : "text-[38px] sm:text-[56px]"}`}>{org.name}</h1>
            {(org.verified || !org.isPublic || reviewAgg._count > 0) && (
              <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-base font-semibold">
                {org.verified && <span className="inline-flex items-center gap-2"><BadgeCheck className="h-5 w-5" aria-hidden /> {t("verified")}</span>}
                {!org.isPublic && <span className="inline-flex items-center gap-2"><Lock className="h-5 w-5" aria-hidden /> {t("privateBadge")}</span>}
                {reviewAgg._count > 0 && <span className="inline-flex items-center gap-2"><Star className="h-5 w-5" aria-hidden /> {reviewAgg._avg.rating?.toLocaleString(locale, { maximumFractionDigits: 1 })} {t("reviewCount", { count: reviewAgg._count })}</span>}
              </p>
            )}
            {intro && <p lang={story.lang} className="mt-3 max-w-[46ch] text-xl leading-relaxed">{intro}</p>}
            <div className="relative mt-7 flex flex-wrap items-center gap-3">
              {isMemberOrOwner ? (
                <Link href={`/messages?org=${slug}`} data-tour="org-workspace" className={whitePill}>{t("workspaceButton")}</Link>
              ) : userId ? (
                <form action={requestToJoin}>
                  <input type="hidden" name="orgId" value={org.id} />
                  <button type="submit" disabled={!!joinRequest} className={`${whitePill} disabled:pointer-events-none disabled:opacity-80`}>{joinRequest ? t("requestSentButton") : t("requestToJoinButton")}</button>
                </form>
              ) : (
                <Link href="/login" className={whitePill}>{t("loginToJoinButton")}</Link>
              )}
              {org.isPublic && <ShareButton variant="pill" url={`${APP_URL}/${locale}/org/${slug}`} title={org.name} text={intro ?? undefined} />}
            </div>
          </div>
          {org.imageUrl ? <PictureOr src={toProxyUrl(org.imageUrl)} frame="relative hidden w-[44%] shrink-0 overflow-hidden rounded-r-[24px] md:block" className="absolute inset-0 h-full w-full object-cover" fallback={hiker} /> : hiker}
        </header>
        {/* On a phone the picture comes under the top instead of beside it. */}
        {org.imageUrl && <PictureOr src={toProxyUrl(org.imageUrl)} className="mt-5 h-[210px] w-full rounded-[24px] object-cover md:hidden" fallback={null} />}

        {tools.length > 0 && (
          <nav id="verktyg" aria-label={t("toolsLabel")} className="mt-5 flex scroll-mt-24 flex-wrap items-center gap-x-6 gap-y-1 rounded-[20px] bg-[#EDF0EC] px-6 py-3 text-base font-semibold">
            <span>{t("toolsLabel")}</span>
            {tools.map((x) => <Link key={x.href} href={x.href} data-tour={x.tour} className="inline-flex min-h-11 items-center text-navy underline underline-offset-4">{x.label}</Link>)}
          </nav>
        )}
        {panel && (
          <section className="mt-5 rounded-[20px] border border-[#DEE1DD] bg-white p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className={`${display} text-2xl font-bold`}>{panel === "resources" ? t("resourcesTab") : t("activityTab")}</h2>
              <Link href={`/org/${slug}`} className="inline-flex min-h-11 items-center text-base font-semibold text-navy underline underline-offset-4">{t("closePanel")}</Link>
            </div>
            {panel === "resources" ? (
              <ResourceLibrary organisationId={org.id} files={orgFiles.map((f) => ({ ...f, createdAt: f.createdAt.toISOString() }))} canUpload={isMemberOrOwner} />
            ) : (
              <ActivityTimeline events={orgActivity} eventMeta={ORG_EVENT_META} />
            )}
          </section>
        )}
        {pendingJoinRequests.length > 0 && <OrgJoinRequestsPanel requests={pendingJoinRequests} slug={slug} />}

        {question && questionTitle && (
          <section className={`mt-5 flex flex-col gap-6 rounded-[24px] p-7 sm:flex-row sm:items-center sm:justify-between sm:p-10 ${tone("do").tint}`}>
            <div className="min-w-0">
              <p className="text-base font-semibold">{t("askingNow")}</p>
              <h2 lang={questionTitle.lang} className={`${display} mt-1 text-balance hyphens-auto break-words font-extrabold leading-[1.05] tracking-tight ${questionTitle.value.length > 60 ? "text-[30px] sm:text-[38px]" : "text-[34px] sm:text-[46px]"}`}>
                <Link href={`/challenges/${question.slug}`} className="hover:underline focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-watermelon">{questionTitle.value}</Link>
              </h2>
              <p className="mt-2 text-base font-semibold text-[#A80404]">{tChallenges("cardOpen", { days: daysLeft(question.closesAt), count: question._count.projects })}</p>
            </div>
            <Link href={`/projects/new?challenge=${encodeURIComponent(question.slug)}`} className={`${PILL} ${PILL_DARK} shrink-0 self-start sm:self-auto`}>{tChallenges("answer")}</Link>
          </section>
        )}
        {moreQuestions.length > 0 && (
          <section className="mt-14">
            <h2 className={`${h2} mb-5`}>{question ? t("questionsHeading") : tChallenges("orgHeading")}</h2>
            <ul className={GRID}>{moreQuestions.map((c) => <li key={c.slug}><ChallengeListCard challenge={c} closed={!!c.publishedAt && !isOpenForIdeas(c)} /></li>)}</ul>
          </section>
        )}

        <section className="mt-14" data-tour="org-projects-tab">
          <h2 className={h2}>{t("projectsHeading")}</h2>
          <p className="mb-5 mt-1 max-w-[80ch] text-lg text-[#4A514D]">
            {/* The foundation holds every project, so the line about other
                organisations would contradict itself on its own page (Niklas, 19 Dec). */}
            {org.slug === FOUNDATION_ORG_SLUG ? t("ownershipLineFoundation") : t("ownershipLine", { name: org.name })}
          </p>
          {orgProjects.length > 0
            ? <ul className={GRID}>{orgProjects.map((p, i) => <li key={p.slug}><ListCard project={toCard(p)} index={i} /></li>)}</ul>
            : <p className={`rounded-[20px] p-6 text-lg ${tone("feel").tint}`}>{t("noPublicProjectsYet")}</p>}
        </section>

        {supported.length > 0 && (
          <section className="mt-14">
            <h2 className={h2}>{t("supportedHeading")}</h2>
            <p className="mb-5 mt-1 text-lg text-[#4A514D]">{t("supportedIntro")}</p>
            <ul className={GRID}>
              {supported.map((s, i) => (
                <li key={s.id} className="flex flex-col gap-2">
                  <div className="flex-1"><ListCard project={toCard(s.project)} index={i + 4} /></div>
                  {s.description && <p className={`break-words rounded-xl px-4 py-3 text-base font-semibold leading-snug ${tone("live").tint}`}>{s.description}</p>}
                  {s.project.org && s.project.org.name !== org.name && <p className="px-1 text-[15px] text-[#4A514D]">{t("supportedStartedBy", { name: s.project.org.name })}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {(goals.length > 0 || canManageGoals) && (
          <div className={`mt-14 rounded-[24px] p-6 sm:p-10 ${tone("live").tint}`}>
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
          </div>
        )}

        <div className="mt-14 grid gap-12 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="flex min-w-0 flex-col gap-12">
            {(paragraphs.length > 0 || !intro) && (
              <section>
                <h2 className={h2}>{t("storyHeading")}</h2>
                <div lang={paragraphs.length ? story.lang : undefined} className="mt-4 max-w-[64ch] space-y-5 break-words text-lg leading-relaxed">
                  {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
                  {!paragraphs.length && <p className="text-[#4A514D]">{t("noDescriptionYet")} {isOwner && <Link href={`/org/${slug}/edit`} className="font-semibold text-navy underline underline-offset-4">{t("addOneLink")}</Link>}</p>}
                </div>
              </section>
            )}
            <OrgPeople slug={slug} orgName={org.name} people={contributors} mine={myChoices} />
          </div>
          <aside className="flex min-w-0 flex-col gap-8">
            <section>
              <h2 className={h2}>{people.length === 1 ? t("contactHeading") : t("peopleHeading")}</h2>
              {isOwner && userId && org.members.length > 0 ? (
                <div className="mt-5">
                  <OrgTeamManager
                    orgId={org.id}
                    slug={slug}
                    members={org.members.map((m) => ({ userId: m.userId, role: m.role, user: { id: m.user.id, name: m.user.name, showProfile: m.user.showProfile } }))}
                    currentUserId={userId}
                    ownerId={org.ownerId}
                  />
                </div>
              ) : (
                <>
                  <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-6">
                    {people.slice(0, MAX_FACES).map((p) => <li key={p.id}><Face name={p.name} href={p.showProfile ? `/members/${p.id}` : undefined} note={people.length > 1 && p.id === org.ownerId ? t("contactLabel") : undefined} /></li>)}
                  </ul>
                  {people.length > MAX_FACES && <p className="mt-4 text-base text-[#4A514D]">{t("morePeople", { count: people.length - MAX_FACES })}</p>}
                </>
              )}
              {isOwner && <div data-tour="org-invite"><OrgInviteForm orgId={org.id} slug={slug} /></div>}
            </section>
            {org.neededSkills.length > 0 && (
              <section className={`rounded-[20px] p-6 ${tone("dream").tint}`}>
                <h2 className={`${display} text-2xl font-bold`}>{t("seekingHeading")}</h2>
                <p className="mt-1 text-lg">{org.neededSkills.map(({ skill: s }) => skillName(s.name, locale)).join(", ")}</p>
              </section>
            )}
          </aside>
        </div>

        <ShareDream value="dream" heading={t("togetherHeading")} body={t("togetherBody")} cta={t("togetherCta")} href="/micro-tasks" />

        <div className="mt-14 grid gap-10 lg:grid-cols-2">
          <section>
            <h2 className={`${display} mb-4 text-2xl font-bold`}>{t("talkHeading")}</h2>
            <LikeCommentBlock targetType="organisation" targetId={org.id} isLoggedIn={!!userId} initialLikeCount={likeCount} initialLiked={liked} initialComments={comments} />
          </section>
          {(recentReviews.length > 0 || (userId && !isOwner)) && (
            <section>
              <h2 className={`${display} mb-4 text-2xl font-bold`}>{t("reviewsHeading")}</h2>
              <ul className="mb-4 flex flex-col gap-4">
                {recentReviews.map((r) => (
                  <li key={r.id} className="text-base">
                    <span className="flex flex-wrap items-center gap-2">
                      <span role="img" aria-label={`${r.rating}/5`} className="text-[#B23C00]">{"★".repeat(r.rating)}<span className="text-[#C9CEC9]">{"★".repeat(5 - r.rating)}</span></span>
                      <span className="font-semibold">{r.author.name ?? t("anonymousAuthor")}</span>
                    </span>
                    {r.comment && <span className="mt-0.5 block break-words">{r.comment}</span>}
                  </li>
                ))}
              </ul>
              {userId && !isOwner && <OrgReviewButton organisationId={org.id} orgName={org.name} />}
            </section>
          )}
        </div>
        {userId && !isOwner && <div className="mt-10"><FlagContentButton targetType="Organisation" targetId={org.id} /></div>}
      </div>
    </>
  );
}
