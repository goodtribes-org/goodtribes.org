export const dynamic = "force-dynamic";

import ChallengeCard from "@/components/challenges/ChallengeCard";
import FundingCallCard from "@/components/fundingCalls/FundingCallCard";
import { Link } from "@/i18n/navigation";
import { hasLocale, type Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import ProjectCard from "@/components/ProjectCard";
import Community from "@/components/ny-startsida/Community";
import MonthProgress from "@/components/ny-startsida/MonthProgress";
import FoundingCard from "@/components/ny-startsida/FoundingCard";
import DreamHero from "@/components/ny-startsida/DreamHero";
import FirstTasksSection from "@/components/ny-startsida/FirstTasksSection";
import OpenDreamCard from "@/components/OpenDreamCard";
import DiscoverTabs from "@/components/ny-startsida/DiscoverTabs";
import { getHomePageData } from "@/components/ny-startsida/homeData";
import {
  ACCENT_CARDS, ACCENTS, accentStyle, H2, INK, LiveStrip, PhaseJourney, PlatformStats, SectionHeader, SWIPE_ITEM, SWIPE_ROW, wrap,
} from "@/components/ny-startsida/Sections";
import { newHomeBodyFont } from "@/components/ny-startsida/fonts";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  if (!hasLocale(routing.locales, rawLocale)) notFound();
  const locale: Locale = rawLocale;
  const t = await getTranslations({ locale, namespace: "NewHomePage" });
  const {
    userId, projects, ideas, ideaLabels, events, communityEvents, thanks, phases,
    openCalls, openChallenges, firstTasks, memberCount, newMembers, allProjects,
    totalRaised, completedTasks, totalTokens,
  } = await getHomePageData(locale);

  return (
    // Full-bleed, so the page's own grey background runs edge to edge inside
    // the site layout's content column.
    <div
      className={`${newHomeBodyFont.className} -mt-8`}
      style={{
        marginLeft: "calc(50% - 50vw)",
        width: "100vw",
        background: "#FCFCFB",
        color: INK,
        ["--nh-accent" as string]: "var(--color-action)",
      }}
    >
      {/* 100vw includes the scrollbar, so the full-bleed wrapper is a few
          pixels wider than the page; clip that instead of letting it scroll. */}
      <style>{`html, body { overflow-x: clip; }`}</style>
      <DreamHero />
      {/* Other ways in: Drömguiden from its first question (the dream box
          above answers that one for you), or help out. */}
      <div className="mx-auto -mt-6 flex max-w-[960px] flex-col justify-center gap-3 px-4 pb-6 sm:flex-row sm:flex-wrap">
        <Link
          href="/projects/new"
          className="gt-control inline-flex items-center justify-center rounded-full px-4 py-2 text-center text-[15px] font-semibold text-action underline underline-offset-4 hover:bg-mint"
        >
          {t("hero.startProject")}
        </Link>
        <Link
          href={firstTasks.total > 0 ? "/micro-tasks" : "/projects"}
          className="gt-control inline-flex items-center justify-center rounded-full border border-action bg-white px-4 py-2 text-center text-[15px] font-semibold text-action hover:bg-mint"
        >
          {firstTasks.total > 0 ? t("hero.helpFirstTask") : t("hero.helpInstead")}
        </Link>
      </div>
      <LiveStrip locale={locale} items={events.slice(0, 8).map((a) => ({ project: a.projectName, action: a.action }))} />

      <FoundingCard locale={locale} />

      {projects.length > 0 && (
        <section id="projekt" className={`${wrap} flex flex-col gap-6 pt-[48px]`}>
          <SectionHeader eyebrow={t("projects.eyebrow")} heading={t("projects.heading")} link={{ href: "/projects", label: t("projects.allLink") }} accent={ACCENTS.projects} />
          <div className={`${SWIPE_ROW} ${ACCENT_CARDS} sm:grid-cols-2 lg:grid-cols-5`} style={accentStyle(ACCENTS.projects)}>
            {projects.map((p) => (
              <div key={p.slug} className={`flex ${SWIPE_ITEM}`}>
                <ProjectCard project={p} />
              </div>
            ))}
          </div>
        </section>
      )}

      {(ideas.length > 0 || openCalls.length > 0 || openChallenges.length > 0) && (
        <section id="hitta" className={`${wrap} flex flex-col gap-6 pt-[48px]`}>
          <DiscoverTabs
            eyebrow={t("discover.eyebrow")}
            heading={<H2 className="max-w-[720px]">{t("discover.heading")}</H2>}
            tabsLabel={t("discover.tabsLabel")}
            tabs={[
              ideas.length > 0 && {
                key: "ideer",
                label: t("ideas.eyebrow"),
                accent: ACCENTS.ideas,
                allLink: { href: "/ideas", label: t("ideas.allLink") },
                content: (
                  <div className={`${SWIPE_ROW} ${ACCENT_CARDS} sm:grid-cols-2 lg:grid-cols-5`} style={accentStyle(ACCENTS.ideas)}>
                    {ideas.map((dream) => (
                      <div key={dream.id} className={`flex ${SWIPE_ITEM}`}>
                        <OpenDreamCard dream={dream} labels={ideaLabels} />
                      </div>
                    ))}
                  </div>
                ),
              },
              openCalls.length > 0 && {
                key: "utlysningar",
                label: t("fundingCalls.eyebrow"),
                accent: ACCENTS.fundingCalls,
                allLink: { href: "/utlysningar", label: t("fundingCalls.allLink") },
                content: (
                  <div className={`${SWIPE_ROW} ${ACCENT_CARDS} sm:grid-cols-2 lg:grid-cols-5`} style={accentStyle(ACCENTS.fundingCalls)}>
                    {openCalls.map((c) => (
                      <div key={c.slug} className={`flex ${SWIPE_ITEM}`}>
                        <FundingCallCard call={c} />
                      </div>
                    ))}
                  </div>
                ),
              },
              openChallenges.length > 0 && {
                key: "utmaningar",
                label: t("challenges.eyebrow"),
                accent: ACCENTS.challenges,
                allLink: { href: "/challenges", label: t("challenges.allLink") },
                content: (
                  <div className={`${SWIPE_ROW} ${ACCENT_CARDS} sm:grid-cols-2 lg:grid-cols-3`} style={accentStyle(ACCENTS.challenges)}>
                    {openChallenges.map((c) => (
                      <div key={c.slug} className={`flex ${SWIPE_ITEM}`}>
                        <ChallengeCard challenge={c} locale={locale} />
                      </div>
                    ))}
                  </div>
                ),
              },
            ].filter((tab) => tab !== false)}
          />
        </section>
      )}

      <FirstTasksSection locale={locale} tasks={firstTasks.items} />

      <PhaseJourney locale={locale} phases={phases} />

      <MonthProgress locale={locale} viewerId={userId ?? null} />

      <Community
        locale={locale}
        memberCount={memberCount}
        newestMembers={newMembers}
        events={communityEvents}
        viewerId={userId ?? null}
        thanks={thanks}
      />

      <PlatformStats
        locale={locale}
        totalRaised={totalRaised}
        completedTasks={completedTasks}
        totalTokens={totalTokens}
        activeProjects={allProjects.length}
      />

      <div className="pb-24" />
    </div>
  );
}
