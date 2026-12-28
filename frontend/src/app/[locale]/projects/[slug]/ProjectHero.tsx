import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isLeadRole, isLastFounder, isSiteAdmin } from "@/lib/authz";
import { resolveProjectContent } from "@/lib/contentTranslation";
import { routing } from "@/i18n/routing";
import { getFounderWords } from "@/lib/founderWords";
import { sameWords } from "@/lib/storyParts";
import { shareDescription } from "@/lib/shareCard";
import { APP_URL } from "@/lib/metadata";
import { handwritingFontThin } from "@/lib/fonts";
import { githubWorkCounts } from "@/lib/githubWork";
import { DISPLAY_PHASES, toDisplayPhase } from "@/lib/projectPhase";
import { skillName } from "@/lib/skillNames";
import { workSoFar } from "@/lib/workSoFar";
import ProjectQuickActions from "./ProjectQuickActions";
import StickyBar from "./(public)/StickyBar";
import { getMemberNextSteps } from "@/lib/memberNextSteps";
import { loadStartNow } from "@/lib/startNow";
import { loadFirstHelp } from "@/lib/firstHelp";
import FirstHelpBox from "./FirstHelpBox";
import { FREE_FIRST_TASK, getWayInTask } from "@/lib/firstTasks";
import { toProxyUrl } from "@/lib/storageUrl";
import { BAR_BUTTON, BOX, DISPLAY, ORANGE } from "./pageStyle";

const MAX_FACES = 5;

// The top of the project's one page (#1064): the picture (or the founder's
// dream), the name, what it is, who they are and the way in. Under it three
// quick answers: where they are on the journey, what they look for and what
// happened last.
export default async function ProjectHero({ slug, locale }: { slug: string; locale: string }) {
  const [session, t, tOld, tPhase, tFirst] = await Promise.all([auth(), getTranslations("ProjectPage"), getTranslations("ProjectDetailPage"), getTranslations("ProjectPhase"), getTranslations("FirstTasks")]);
  const project = await prisma.project.findUnique({
    where: { slug },
    include: {
      members: { include: { user: { select: { name: true, id: true, image: true } } }, orderBy: { joinedAt: "asc" } },
      neededSkills: { select: { skill: { select: { name: true } } }, orderBy: { addedAt: "asc" }, take: 3 },
      blogPosts: { select: { id: true, title: true, body: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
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

  const [founderWords, canLeave, nextSteps, firstHelp, wayIn, freeTasks, columns, github] = await Promise.all([
    getFounderWords(project.id, project.description),
    isRealMember && userId ? isLastFounder(project.id, userId).then((last) => !last) : Promise.resolve(false),
    // A member's next step goes on the card (#272); the full list is in Arbetsyta.
    isRealMember && userId && !project.abandonedAt
      ? getMemberNextSteps({ project: { id: project.id, slug, phase: project.phase, joinRequestCount: project._count.joinRequests }, userId, isLead, startNow: isLead ? await loadStartNow(project, userId) : null })
      : Promise.resolve([]),
    // Someone new in the team meets a task to start with (#1000).
    isRealMember && userId && !isLead && !project.abandonedAt && !project.removedAt ? loadFirstHelp(slug, userId) : Promise.resolve(null),
    // A task open to several is the way in for someone from outside (#1010).
    !isRealMember && project.publishedAt && !project.removedAt && !project.abandonedAt ? getWayInTask(slug, userId ?? null) : Promise.resolve(null),
    prisma.kanbanCard.count({ where: { projectSlug: slug, ...FREE_FIRST_TASK } }),
    prisma.kanbanCard.groupBy({ by: ["column", "assigneeId", "source"], where: { projectSlug: slug }, _count: { _all: true } }),
    githubWorkCounts({ id: project.id, slug }),
  ]);
  const taskCta = !wayIn
    ? null
    : wayIn.mine
      ? { href: `/projects/${slug}/tasks?card=${wayIn.mine.id}`, label: tFirst(wayIn.mine.handedIn ? "seeMine" : "continueMine") }
      : { href: `/projects/${slug}?take=${wayIn.id}`, label: tFirst(`help_${wayIn.time ?? "ANY"}`) };
  const cta = (className: string) => taskCta
    ? <Link href={taskCta.href} className={className}>{taskCta.label}</Link>
    : <a href="#hjalp" className={className}>{t("help")}</a>;
  const nextStep = nextSteps[0];
  // Without a picture: the dream, or else what the project is. That line then
  // isn't said again beside it, and isn't dressed up as a quote.
  const coverQuote = founderWords.dream ? `”${founderWords.dream}”` : (content.summary ?? null);
  const summaryOnCover = !project.imageUrl && (!founderWords.dream || sameWords(founderWords.dream, content.summary));
  // A long word is set smaller rather than broken in two.
  const longWord = content.title.split(/\s+/).some((w) => w.length > 12);
  const shareUrl = `${APP_URL}/${locale}/projects/${slug}`;
  const shareText = shareDescription({ summary: content.summary, dream: founderWords.dream, description: content.description }) ?? undefined;
  // The team: whoever only follows isn't one of them.
  const members = project.members.filter((m) => m.role !== "FOLLOWER").sort((a, b) => (a.role === "FOUNDER" ? -1 : 0) - (b.role === "FOUNDER" ? -1 : 0));
  // Who started it (steg 16): the initiator while on the team, else the first founder.
  const founderName = (members.find((m) => m.user.id === project.initiatorId) ?? members.find((m) => m.role === "FOUNDER"))?.user.name?.trim() || null;

  const phase = toDisplayPhase(project.phase);
  const at = DISPLAY_PHASES.findIndex((p) => p.value === phase);
  const skills = project.neededSkills.map((n) => skillName(n.skill.name, locale)).map((n) => (/^\p{Lu}\p{Ll}/u.test(n) ? n[0].toLocaleLowerCase(locale) + n.slice(1) : n));
  const what = project.abandonedAt ? t("seekingOwner") : skills.length ? new Intl.ListFormat(locale).format(skills) : t(freeTasks > 0 ? "seekingTime" : "seekingAnyone");
  const work = workSoFar(columns.map((c) => ({ ...c, count: c._count._all })), github.extraDone);
  const news = project.blogPosts[0];
  const strip = "p-5 text-dark-slate sm:px-6";
  const small = "mt-1 block text-[15px] leading-snug text-dark-slate/80";

  return (
    <>
      <section className={`${BOX} overflow-hidden`}>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className={`relative aspect-[3/2] bg-[#EEE] lg:aspect-auto lg:min-h-[400px] ${firstHelp ? "order-last lg:order-none" : ""}`}>
            {project.imageUrl ? (
              <Image src={project.imageUrl} alt="" fill unoptimized className="object-cover" />
            ) : (
              <div className="flex h-full w-full flex-col justify-center overflow-hidden px-7 sm:px-12" style={{ background: "linear-gradient(135deg, var(--c), color-mix(in oklab, var(--c) 45%, #12486C))" }}>
                {coverQuote && <p className={`${handwritingFontThin.className} m-0 line-clamp-6 text-[26px] leading-snug text-white sm:text-[38px]`}>{coverQuote}</p>}
              </div>
            )}
          </div>
          <div className="flex min-w-0 flex-col justify-center gap-6 p-5 sm:p-8">
            <div>
              {/* The project's own logo (#420): only an uploaded one, never a placeholder */}
              {project.logoUrl && <img src={toProxyUrl(project.logoUrl)} alt="" className="mb-3 h-12 max-w-[160px] rounded-lg object-contain object-left" />}
              <h1 lang={content.lang} className={`${DISPLAY} m-0 hyphens-auto text-[34px] font-extrabold leading-[1.05] tracking-tight text-dark-slate [overflow-wrap:anywhere] ${content.title.length > 32 || longWord ? "sm:text-[34px]" : "sm:text-[42px]"}`}>{content.title}</h1>
              {content.summary && !summaryOnCover && <p lang={content.lang} className="m-0 mt-3 text-[19px] leading-snug text-dark-slate">{content.summary}</p>}
            </div>
            {members.length > 0 && (
              <a href="#vi" className="flex items-center gap-3">
                <span aria-hidden className="flex shrink-0 -space-x-2">
                  {members.slice(0, MAX_FACES).map((m) => (
                    <span key={m.user.id} className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-dry-sage text-sm font-semibold text-dark-slate ring-2 ring-white">
                      {m.user.image ? <Image src={m.user.image} alt="" fill className="object-cover" unoptimized /> : (m.user.name ?? "?").charAt(0).toUpperCase()}
                    </span>
                  ))}
                </span>
                <span className="min-w-0 text-[15px] leading-snug text-dark-slate">
                  {founderName && <span className="block">{tOld.rich("startedBy", { name: founderName, who: (c) => <strong>{c}</strong> })}</span>}
                  <span className="underline underline-offset-4">{t("coCreators", { count: members.length })}</span>
                </span>
              </a>
            )}

            {/* A member's next step (#272): the first of what waits, and the way to the rest */}
            {firstHelp ? <FirstHelpBox slug={slug} help={firstHelp} name={membership?.user.name?.split(" ")[0] ?? null} /> : isRealMember && (
              <div className="rounded-2xl bg-[color:var(--t)] p-4 text-dark-slate">
                <p className="m-0 text-[15px] font-bold">{tOld("heroNextStepHeading")}</p>
                {nextStep ? <Link href={nextStep.href} className="mt-0.5 block text-[17px] leading-snug underline underline-offset-4">{nextStep.label}</Link> : <p className="m-0 mt-0.5 text-[17px] leading-snug">{tOld("heroNextStepNone")}</p>}
                {nextSteps.length > 1 && <Link href={`/projects/${slug}/arbetsyta`} className="inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4">{tOld("heroNextStepMore", { count: nextSteps.length - 1 })}</Link>}
              </div>
            )}

            <div className="grid gap-2">
              {!isRealMember && cta(`${ORANGE} w-full`)}
              <ProjectQuickActions projectId={project.id} slug={slug} userId={userId ?? null} isRealMember={isRealMember} canLeave={canLeave} initialIsFollowing={membership?.role === "FOLLOWER"} shareUrl={shareUrl} shareTitle={content.title} shareText={shareText} />
            </div>
          </div>
        </div>
        <div className={`grid divide-y divide-dark-slate/10 border-t border-dark-slate/10 md:divide-x md:divide-y-0 ${news ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
          <div className={strip}>
            <p className="m-0 mb-3 text-[17px] leading-snug"><strong>{tPhase(phase)}.</strong> {t(`phaseNow.${phase}`)}</p>
            <ol aria-label={t("journey")} className="m-0 flex list-none gap-1.5 p-0">
              {DISPLAY_PHASES.map((p, i) => {
                const name = tPhase(p.value);
                return (
                  <li key={p.value} aria-current={i === at ? "step" : undefined} className="min-w-0 flex-1">
                    <span className="block h-1.5 rounded-full" style={{ background: i <= at ? "var(--c)" : "#DADFDC" }} />
                    <span className="sr-only">{i < at ? t("phaseDone", { phase: name }) : name}</span>
                  </li>
                );
              })}
            </ol>
          </div>
          <a href="#hjalp" className={`${strip} block hover:bg-[#F6F8F7]`}>
            <span className="block text-[17px] leading-snug">{t.rich("seeking", { what, b: (c) => <strong>{c}</strong> })}</span>
            {work.done + work.doing + work.free > 0 && <span className={small}>{tOld.rich("workSoFar", { ...work, strong: (c) => c })}</span>}
          </a>
          {news && (
            <a href="#nytt" className={`${strip} block hover:bg-[#F6F8F7]`}>
              <span className="line-clamp-2 text-[17px] font-bold leading-snug [overflow-wrap:anywhere]">{news.title || news.body.replace(/\s+/g, " ").slice(0, 120)}</span>
              <span className={small}>{news.createdAt.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", year: "numeric" })}</span>
            </a>
          )}
        </div>
      </section>
      {!isRealMember && <StickyBar title={content.title} lang={content.lang}>{cta(BAR_BUTTON)}</StickyBar>}
    </>
  );
}
