import Image from "next/image";
import { skillName } from "@/lib/skillNames";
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
import { getLikeCommentData } from "@/lib/socialInteractions";
import { shareDescription } from "@/lib/shareCard";
import { APP_URL } from "@/lib/metadata";
import { SDG_COLORS, sdgLabelsFor, SDG_UN_URLS } from "@/lib/sdg";
import { SdgIcon } from "@/components/SdgIcon";
import Tooltip from "@/components/Tooltip";
import { handwritingFontThin } from "@/lib/fonts";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import ProjectTopNav from "./ProjectTopNav";
import ProjectQuickActions from "./ProjectQuickActions";
import { getMemberNextSteps } from "@/lib/memberNextSteps";
import { toProxyUrl } from "@/lib/storageUrl";

// The project's card (#383, #396): the picture (or the founder's dream) on
// the left; the name, what it is, the team, the dream, the way in and the
// goals on the right — over the picture, blurred. It tops every page of the
// project a visitor reads (the (public) layout); only Arbetsyta has its own.
export default async function ProjectHero({ slug, locale }: { slug: string; locale: string }) {
  const [session, t, tVeto] = await Promise.all([auth(), getTranslations("ProjectDetailPage"), getTranslations("FounderVeto")]);
  const project = await prisma.project.findUnique({
    where: { slug },
    include: {
      members: { include: { user: { select: { name: true, id: true, image: true, showProfile: true } } }, orderBy: { joinedAt: "asc" } },
      neededSkills: { include: { skill: { select: { id: true, name: true, slug: true } } }, orderBy: { addedAt: "asc" } },
      _count: { select: { joinRequests: { where: { status: "pending" } } } },
      translations: locale !== routing.defaultLocale ? { where: { locale } } : false,
    },
  });
  if (!project) notFound();

  const content = resolveProjectContent(project, project.translations, locale as Locale);
  const sdgGoals = (project as typeof project & { sdgGoals: number[] }).sdgGoals;
  const sdgColorA = SDG_COLORS[sdgGoals[0]] ?? "#254441";
  const sdgColorB = SDG_COLORS[sdgGoals[1]] ?? "#12486C";
  const userId = session?.user?.id;
  const membership = project.members.find((m) => m.user.id === userId);
  const isLead = isLeadRole(membership?.role) || (!!userId && (await isSiteAdmin(userId)));
  // A site-admin-hidden project stays visible to its members and site admins only.
  if (project.hiddenAt && !membership && !isLead) notFound();
  const isRealMember = !!membership && membership.role !== "FOLLOWER";

  const [founderWords, likes, canLeave, joinRequest, ticked, nextSteps] = await Promise.all([
    getFounderWords(project.id, project.description),
    getLikeCommentData("project", project.id, userId ?? null),
    isRealMember && userId ? isLastFounder(project.id, userId).then((last) => !last) : Promise.resolve(false),
    userId && !membership ? prisma.projectJoinRequest.findFirst({ where: { projectId: project.id, userId }, select: { status: true } }) : Promise.resolve(null),
    prisma.initiativeChecklistItem.findMany({ where: { projectId: project.id, completedAt: { not: null } }, select: { itemKey: true } }),
    // A member's next step goes on the card (#272); the full list is in Arbetsyta.
    isRealMember && userId && !project.abandonedAt
      ? getMemberNextSteps({ project: { id: project.id, slug, phase: project.phase, joinRequestCount: project._count.joinRequests }, userId, isLead })
      : Promise.resolve([]),
  ]);
  const nextStep = nextSteps[0];
  const coverQuote = founderWords.dream ?? content.summary ?? null;
  const shareUrl = `${APP_URL}/${locale}/projects/${slug}`;
  const shareText = shareDescription({ summary: content.summary, dream: founderWords.dream, description: content.description }) ?? undefined;
  const members = [...project.members].sort((a, b) => (a.role === "FOUNDER" ? -1 : 0) - (b.role === "FOUNDER" ? -1 : 0));
  // Who started it (steg 16): the initiator while on the team, else the first founder.
  const founder = members.find((m) => m.user.id === project.initiatorId) ?? members.find((m) => m.role === "FOUNDER");
  const founderName = founder?.user.name?.trim() || null;
  const skills = project.neededSkills.map((n) => n.skill);

  return (
    <>
      <ProjectTopNav
        slug={slug}
        title={content.title}
        isOwner={isLead}
        isCommercial={isCommercialLegalType(project.legalType)}
        phase={project.phase}
        completedChecklistKeys={ticked.map((c) => c.itemKey)}
        centerTitle
        titleInHeader={false}
      />

      <div className="relative -mt-8" style={{ marginLeft: "calc(50% - 50vw)", width: "100vw" }}>
        {/* Behind the card: the project's own background picture, sharp (#278);
            else the picture, blurred; else the project's colours */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[300px] overflow-hidden lg:h-[420px]" aria-hidden>
          {project.coverImageUrl ? (
            <>
              <Image src={toProxyUrl(project.coverImageUrl)} alt="" fill unoptimized className="object-cover" sizes="100vw" />
              <div className="absolute inset-0" style={{ background: "linear-gradient(to bottom, rgba(255,255,255,0) 0%, rgba(255,255,255,0) 45%, rgba(252,252,251,.7) 80%, #FCFCFB 100%)" }} />
            </>
          ) : project.imageUrl ? (
            <Image src={project.imageUrl} alt="" fill unoptimized className="scale-110 object-cover blur-[3px] saturate-[1.15]" sizes="100vw" />
          ) : (
            <div className="absolute inset-0" style={{ background: `linear-gradient(120deg, ${sdgColorA}33 0%, #F6EFE4 45%, ${sdgColorB}33 100%)` }} />
          )}
          {!project.coverImageUrl && <div className="absolute inset-0" style={{ background: "linear-gradient(to bottom, rgba(255,255,255,.35) 0%, rgba(255,255,255,.55) 55%, #FCFCFB 100%)" }} />}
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

              {/* All the text on the right: the name and what it is, the team, the dream, the way in, the goals */}
              <div className="flex min-w-0 flex-col gap-4">
                <div>
                  <Link href={`/projects/${slug}`} className={`${newHomeDisplayFont.className} flex items-center gap-3 text-[26px] font-bold leading-tight tracking-tight text-dark-slate sm:text-[30px]`}>
                    {/* The project's own logo (#420) — only an uploaded one, never a placeholder */}
                    {project.logoUrl && <img src={toProxyUrl(project.logoUrl)} alt="" className="h-12 w-12 shrink-0 rounded-lg object-contain" />}
                    <h1 lang={content.lang} className="min-w-0 break-words hyphens-auto">{content.title}</h1>
                  </Link>
                  {content.summary && <p lang={content.lang} className="mt-2 text-[15px] leading-snug text-dark-slate/75">{content.summary}</p>}
                  {/* Who started it (#272) — the quote under a picture already says so */}
                  {founderName && !(founderWords.dream && project.imageUrl) && (
                    <p className="mt-2 text-sm text-dark-slate/60">
                      {t.rich("startedBy", {
                        name: founderName,
                        who: (chunks) =>
                          founder?.user.showProfile ? (
                            <Link href={`/members/${founder.user.id}`} className="font-semibold text-dark-slate hover:underline">{chunks}</Link>
                          ) : (
                            <span className="font-semibold text-dark-slate">{chunks}</span>
                          ),
                      })}
                    </p>
                  )}
                </div>
                {members.length > 0 && (
                  <div>
                    <Link href={`/projects/${slug}/teamet`} className="text-[11px] font-bold uppercase tracking-[0.08em] text-dark-slate/55 hover:text-dark-slate">
                      {t("teamHeading")} · <span className="font-normal normal-case tracking-normal">{t("membersCount", { count: members.length })}</span>
                    </Link>
                    <div className="mt-2 flex flex-wrap gap-2.5">
                      {members.slice(0, 8).map((m) => {
                        const isFounder = m.role === "FOUNDER";
                        const cls = `relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-dry-sage text-sm font-semibold text-dark-slate ring-2 ${isFounder ? "ring-seagrass" : "ring-white"}`;
                        const inner = m.user.image ? <Image src={m.user.image} alt={m.user.name ?? ""} fill className="object-cover" unoptimized /> : (m.user.name ?? "?").charAt(0).toUpperCase();
                        return (
                          <Tooltip key={m.user.id} lines={[m.user.name ?? "", ...(isFounder ? [t("founderLabel")] : [])]}>
                            {m.user.showProfile ? <Link href={`/members/${m.user.id}`} className={cls}>{inner}</Link> : <span className={cls}>{inner}</span>}
                          </Tooltip>
                        );
                      })}
                      {members.length > 8 && (
                        <Link href={`/projects/${slug}/teamet`} className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EEEBE4] text-xs font-semibold text-dark-slate/60">+{members.length - 8}</Link>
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

                {/* A member's next step (#272): the first of what waits, and the way to the rest */}
                {isRealMember && (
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

                {/* What it looks for (#272), so a visitor sees where they fit before the button */}
                {!isRealMember && skills.length > 0 && (
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-dark-slate/55">{t("heroSeeking")}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {skills.slice(0, 4).map((s) => (
                        <Link key={s.id} href={`/skill/${s.slug}`} className="rounded-full bg-dry-sage px-3 py-1 text-xs text-dark-slate transition-colors hover:bg-muted-teal/30">{skillName(s.name, locale)}</Link>
                      ))}
                      {skills.length > 4 && (
                        <Link href={`/projects/${slug}/stod`} className="rounded-full bg-[#EEEBE4] px-3 py-1 text-xs font-semibold text-dark-slate/60">+{skills.length - 4}</Link>
                      )}
                    </div>
                  </div>
                )}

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
                />

                {/* Grundarens veto (#917): what holds, before anyone joins. */}
                <p className="text-xs text-dark-slate/60" data-founder-veto={project.founderVeto}>
                  {tVeto(`badge.${project.founderVeto}`)}
                </p>

                {sdgGoals.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-dark-slate/45">{t("agenda2030Label")}</p>
                    {/* Phone: only the project's own goals (#272); the full grid from lg */}
                    <div className="grid grid-cols-6 gap-1">
                      {[...Array.from({ length: 17 }, (_, i) => i + 1), 18].map((n) => {
                        const isSelected = sdgGoals.includes(n) || n === 18;
                        return (
                          <Tooltip key={n} className={sdgGoals.includes(n) ? undefined : "hidden lg:block"} lines={[t("sdgBadgeLabel", { number: n }), sdgLabelsFor(locale)[n] ?? ""]}>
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
    </>
  );
}
