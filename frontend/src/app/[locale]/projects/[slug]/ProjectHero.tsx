import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isLeadRole, isLastFounder, isSiteAdmin } from "@/lib/authz";
import { isCommercialLegalType } from "@/lib/legalType";
import { resolveProjectContent } from "@/lib/contentTranslation";
import { routing } from "@/i18n/routing";
import { getFounderWords } from "@/lib/founderWords";
import { sameWords } from "@/lib/storyParts";
import { getLikeCommentData } from "@/lib/socialInteractions";
import { shareDescription } from "@/lib/shareCard";
import { APP_URL } from "@/lib/metadata";
import Tooltip from "@/components/Tooltip";
import { handwritingFontThin } from "@/lib/fonts";
import ProjectTopNav from "./ProjectTopNav";
import ProjectQuickActions from "./ProjectQuickActions";
import { getMemberNextSteps } from "@/lib/memberNextSteps";
import { loadStartNow } from "@/lib/startNow";
import { loadFirstHelp } from "@/lib/firstHelp";
import FirstHelpBox from "./FirstHelpBox";
import { getWayInTask } from "@/lib/firstTasks";
import { toProxyUrl } from "@/lib/storageUrl";
import { BOX, DISPLAY } from "./pageStyle";

const MAX_FACES = 5;

// The project's card (#383, #396, #962): the picture (or the founder's dream)
// on the left; the name, what it is, who they are and the way in on the right.
// Kept low so the story is in sight under it: the dream, what they look for,
// the goals and how they decide are on the page itself. It tops every page of
// the project a visitor reads (the (public) layout); only Arbetsyta has its own.
// inFrame (#1073): on the first page only, with the name in the card. What the
// person can do now is then the line under it (NowLine), so it isn't said here.
export default async function ProjectHero({ slug, locale, inFrame = false }: { slug: string; locale: string; inFrame?: boolean }) {
  const [session, t] = await Promise.all([auth(), getTranslations("ProjectDetailPage")]);
  const project = await prisma.project.findUnique({
    where: { slug },
    include: {
      members: { include: { user: { select: { name: true, id: true, image: true, showProfile: true } } }, orderBy: { joinedAt: "asc" } },
      _count: { select: { joinRequests: { where: { status: "pending" } } } },
      translations: locale !== routing.defaultLocale ? { where: { locale } } : false,
    },
  });
  if (!project) notFound();

  const content = resolveProjectContent(project, project.translations, locale as Locale);
  const userId = session?.user?.id;
  const membership = project.members.find((m) => m.user.id === userId);
  const isLead = isLeadRole(membership?.role) || (!!userId && (await isSiteAdmin(userId)));
  // A site-admin-hidden project stays visible to its members and site admins only.
  if (project.hiddenAt && !membership && !isLead) notFound();
  const isRealMember = !!membership && membership.role !== "FOLLOWER";

  const [founderWords, likes, canLeave, joinRequest, ticked, nextSteps, firstHelp, wayIn] = await Promise.all([
    getFounderWords(project.id, project.description),
    getLikeCommentData("project", project.id, userId ?? null),
    isRealMember && userId ? isLastFounder(project.id, userId).then((last) => !last) : Promise.resolve(false),
    userId && !membership ? prisma.projectJoinRequest.findFirst({ where: { projectId: project.id, userId }, select: { status: true } }) : Promise.resolve(null),
    prisma.initiativeChecklistItem.findMany({ where: { projectId: project.id, completedAt: { not: null } }, select: { itemKey: true } }),
    // A member's next step goes on the card (#272); the full list is in Arbetsyta.
    isRealMember && userId && !project.abandonedAt
      ? getMemberNextSteps({ project: { id: project.id, slug, phase: project.phase, joinRequestCount: project._count.joinRequests }, userId, isLead, startNow: isLead ? await loadStartNow(project, userId) : null })
      : Promise.resolve([]),
    // Someone new in the team meets a task to start with (#1000).
    isRealMember && userId && !isLead && !project.abandonedAt && !project.removedAt ? loadFirstHelp(slug, userId) : Promise.resolve(null),
    // A task open to several is the way in for someone from outside (#1010).
    !isRealMember && project.publishedAt && !project.removedAt && !project.abandonedAt ? getWayInTask(slug, userId ?? null) : Promise.resolve(null),
  ]);
  const tFirst = wayIn ? await getTranslations("FirstTasks") : null;
  const taskCta = wayIn && tFirst
    ? wayIn.mine
      ? { href: `/projects/${slug}/tasks?card=${wayIn.mine.id}`, label: tFirst(wayIn.mine.handedIn ? "seeMine" : "continueMine") }
      : { href: `/projects/${slug}?take=${wayIn.id}`, label: tFirst(`help_${wayIn.time ?? "ANY"}`) }
    : null;
  const nextStep = nextSteps[0];
  // Without a picture: the dream, or else what the project is. That line then
  // isn't said again beside it, and isn't dressed up as a quote.
  const coverQuote = founderWords.dream ? `”${founderWords.dream}”` : (content.summary ?? null);
  const summaryOnCover = !project.imageUrl && (!founderWords.dream || sameWords(founderWords.dream, content.summary));
  const shareUrl = `${APP_URL}/${locale}/projects/${slug}`;
  const shareText = shareDescription({ summary: content.summary, dream: founderWords.dream, description: content.description }) ?? undefined;
  // The team: whoever only follows isn't one of them (Teamet counts the same).
  const members = project.members.filter((m) => m.role !== "FOLLOWER").sort((a, b) => (a.role === "FOUNDER" ? -1 : 0) - (b.role === "FOUNDER" ? -1 : 0));
  // Who started it (steg 16): the initiator while on the team, else the first founder.
  const founder = members.find((m) => m.user.id === project.initiatorId) ?? members.find((m) => m.role === "FOUNDER");
  const founderName = founder?.user.name?.trim() || null;

  return (
    <>
      {!inFrame && <ProjectTopNav
        slug={slug}
        title={content.title}
        isOwner={isLead}
        isCommercial={isCommercialLegalType(project.legalType)}
        phase={project.phase}
        completedChecklistKeys={ticked.map((c) => c.itemKey)}
        centerTitle
        titleInHeader="wide"
        logoUrl={project.logoUrl}
      />}

      <div data-page-frame className="mx-auto w-full max-w-[1012px] px-4 pt-5 sm:max-w-[1044px] sm:px-8">
          <div className={`${BOX} p-4 sm:p-5`}>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_330px] lg:gap-7">
              {/* The picture — or, without one, the dream in the founder's own words */}
              <div className="relative overflow-hidden rounded-3xl bg-[#EEE] aspect-[16/10] lg:aspect-auto lg:min-h-[330px]">
                {project.imageUrl ? (
                  <Image src={project.imageUrl} alt={content.title} fill unoptimized className="object-cover" />
                ) : coverQuote ? (
                  <div
                    className="flex h-full w-full flex-col justify-center overflow-hidden px-8 sm:px-12"
                    style={{ background: "linear-gradient(135deg, var(--c), color-mix(in oklab, var(--c) 45%, #12486C))" }}
                  >
                    <p className={`${handwritingFontThin.className} line-clamp-5 text-2xl leading-snug text-white sm:text-[32px]`}>{coverQuote}</p>
                  </div>
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-dry-sage/20">
                    <span className="text-6xl font-bold text-dark-slate/20">{content.title[0]}</span>
                  </div>
                )}
              </div>

              {/* All the text on the right: the name and what it is, who they are, the way in */}
              <div className={`flex min-w-0 flex-col justify-between gap-4 lg:py-1 ${firstHelp && !inFrame ? "order-first lg:order-none" : ""}`}>
                <div className={inFrame || (content.summary && !summaryOnCover) ? undefined : "lg:sr-only"}>
                  {/* From lg the name is in the header (ProjectTopNav); here it stays as the page's heading. */}
                  <div className={`${DISPLAY} flex items-center gap-3 text-[26px] font-bold leading-tight tracking-tight text-dark-slate sm:text-[30px] ${inFrame ? "" : "lg:sr-only"}`}>
                    {/* The project's own logo (#420) — only an uploaded one, never a placeholder */}
                    {project.logoUrl && <img src={toProxyUrl(project.logoUrl)} alt="" className="h-12 w-12 shrink-0 rounded-lg object-contain" />}
                    <h1 lang={content.lang} className="min-w-0 break-words hyphens-auto">{content.title}</h1>
                  </div>
                  {content.summary && !summaryOnCover && <p lang={content.lang} className={`mt-2 text-[15px] leading-snug text-dark-slate/75 ${inFrame ? "" : "lg:mt-0"} lg:text-lg lg:font-medium lg:text-dark-slate`}>{content.summary}</p>}
                </div>
                {members.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <div className="flex -space-x-2">
                      {members.slice(0, MAX_FACES).map((m) => {
                        const isFounder = m.role === "FOUNDER";
                        const cls = `relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-dry-sage text-sm font-semibold text-dark-slate ring-2 ${isFounder ? "ring-seagrass" : "ring-white"}`;
                        const inner = m.user.image ? <Image src={m.user.image} alt={m.user.name ?? ""} fill className="object-cover" unoptimized /> : (m.user.name ?? "?").charAt(0).toUpperCase();
                        return (
                          <Tooltip key={m.user.id} lines={[m.user.name ?? "", ...(isFounder ? [t("founderLabel")] : [])]}>
                            {m.user.showProfile ? <Link href={`/members/${m.user.id}`} className={cls}>{inner}</Link> : <span className={cls}>{inner}</span>}
                          </Tooltip>
                        );
                      })}
                      {members.length > MAX_FACES && (
                        <Link href={`/projects/${slug}/teamet`} className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#EEEBE4] text-xs font-semibold text-dark-slate/70 ring-2 ring-white">+{members.length - MAX_FACES}</Link>
                      )}
                    </div>
                    <p className="min-w-0 text-sm leading-snug text-dark-slate/70">
                      {/* Who started it (#272) */}
                      {founderName && (
                        <span className="block">
                          {t.rich("startedBy", {
                            name: founderName,
                            who: (chunks) =>
                              founder?.user.showProfile ? (
                                <Link href={`/members/${founder.user.id}`} className="font-semibold text-dark-slate hover:underline">{chunks}</Link>
                              ) : (
                                <span className="font-semibold text-dark-slate">{chunks}</span>
                              ),
                          })}
                        </span>
                      )}
                      <Link href={`/projects/${slug}/teamet`} className="hover:text-dark-slate hover:underline">{t("membersCount", { count: members.length })}</Link>
                    </p>
                  </div>
                )}

                {/* A member's next step (#272): the first of what waits, and the way to the rest */}
                {inFrame ? null : firstHelp ? <FirstHelpBox slug={slug} help={firstHelp} name={membership?.user.name?.split(" ")[0] ?? null} /> : isRealMember && (
                  <div className="rounded-xl border-2 border-coral/30 bg-coral/5 p-3">
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-coral">{t("heroNextStepHeading")}</p>
                    {nextStep ? (
                      <Link href={nextStep.href} className="mt-1 flex items-baseline justify-between gap-3 text-sm font-semibold leading-snug text-dark-slate hover:text-coral">
                        <span>{nextStep.label}</span>
                        <span className="shrink-0 text-coral">{nextStep.cta} →</span>
                      </Link>
                    ) : (
                      <p className="mt-1 text-sm text-dark-slate/70">{t("heroNextStepNone")}</p>
                    )}
                    <Link href={`/projects/${slug}/arbetsyta`} className="mt-2 block text-xs font-semibold text-seagrass hover:underline">
                      {nextSteps.length > 1 ? t("heroNextStepMore", { count: nextSteps.length - 1 }) : t("heroToWorkspace")} →
                    </Link>
                  </div>
                )}

                <div id="ga-med" className="scroll-mt-28">
                <ProjectQuickActions
                  variant="hero"
                  projectId={project.id}
                  slug={slug}
                  userId={userId ?? null}
                  isRealMember={isRealMember}
                  canLeave={canLeave}
                  initialIsFollowing={membership?.role === "FOLLOWER"}
                  existingJoinStatus={joinRequest?.status ?? null}
                  initialLikeCount={likes.likeCount}
                  initialLiked={likes.liked}
                  shareUrl={shareUrl}
                  shareTitle={content.title}
                  shareText={shareText}
                  founderVeto={project.founderVeto}
                  taskCta={inFrame ? null : taskCta}
                />
                </div>
              </div>
            </div>
          </div>
      </div>
    </>
  );
}
