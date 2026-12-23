export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import type { ProjectPhase } from "@prisma/client";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRight, Hand } from "lucide-react";
import { Link } from "@/i18n/navigation";
import CountryMap from "@/components/CountryMap";
import DiscoverTabs from "@/components/DiscoverTabs";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { VALUES } from "@/components/ny-startsida/values";
import { MoreChoices, ProjectSearch } from "@/components/projektlista/Filters";
import ListCard from "@/components/projektlista/ListCard";
import { getCachedProjectsPage } from "@/lib/listCache";
import { buildMetadata } from "@/lib/metadata";
import { PROJECTS_PER_PAGE, projectListUrl, type ProjectListParams } from "@/lib/projectListUrl";
import { parseNeedFilter } from "@/lib/projectNeedRules";
import { DISPLAY_PHASES, isValidProjectPhase } from "@/lib/projectPhase";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "ProjectsPage" });
  return buildMetadata({ locale, path: "/projects", title: t("heading"), description: t("metaDescription") });
}

const display = newHomeDisplayFont.className;
const CHIP = "inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-5 text-base font-semibold transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-navy";
const chip = (on: boolean) => `${CHIP} ${on ? "bg-navy text-white" : "bg-[#EDF0EC] text-[#1B1F1D] hover:bg-[#D3E6F5]"}`;

// Projects belong to "Må gott" on the start page, so the list has its colour,
// its hiker and its words (Niklas's sketch, 2026-12-23).
export default async function ProjectsPage({ searchParams }: { searchParams: Promise<ProjectListParams> }) {
  const raw = await searchParams;
  const { q, category, sdg } = raw;
  const need = parseNeedFilter(raw.behov);
  const sort = raw.sort === "top" ? "top" : raw.sort === "trending" ? "trending" : "new";
  const phase = raw.phase && isValidProjectPhase(raw.phase) ? (raw.phase as ProjectPhase) : undefined;
  const page = Math.max(1, parseInt(raw.page ?? "1") || 1);
  const params: ProjectListParams = { sort: sort === "new" ? undefined : sort, q, phase, category, sdg, behov: need };
  const locale = (await getLocale()) as Locale;

  const [t, tPhase, tFilters, tPages, { total, projects, countryCounts }] = await Promise.all([
    getTranslations("ProjectsPage"),
    getTranslations("ProjectPhase"),
    getTranslations("Filters"),
    getTranslations("Pagination"),
    getCachedProjectsPage(sort, q, phase, category, sdg ? parseInt(sdg) : undefined, page, locale, need),
  ]);
  const pages = Math.ceil(total / PROJECTS_PER_PAGE);
  const value = VALUES.feel;

  return (
    <>
      {/* Wider than the site's content column, and larger on a very wide window, like the start page. */}
      <style>{`main:has([data-project-list]){max-width:none;padding:0}@media(min-width:2200px){[data-project-list]{zoom:1.3}}`}</style>
      <div data-project-list className="mx-auto w-full max-w-7xl px-5 pb-20 pt-6 text-[#1B1F1D] sm:px-6">
        <DiscoverTabs large />

        <header className={`flex overflow-hidden rounded-[24px] ${value.bg} ${value.ink}`}>
          <div className="flex min-w-0 flex-1 flex-col items-start p-7 sm:p-10">
            <h1 className={`${display} text-balance text-[36px] font-extrabold leading-[1.03] tracking-tight sm:text-[54px]`}>{t("hero")}</h1>
            <p className="mb-7 mt-3 max-w-[46ch] text-lg leading-relaxed">{t("heroBody")}</p>
            <ProjectSearch key={q ?? ""} params={params} />
          </div>
          <div aria-hidden className="relative hidden w-[400px] shrink-0 items-end justify-center md:flex lg:w-[460px]">
            <span className="absolute -bottom-[62%] left-1/2 aspect-square w-[118%] -translate-x-1/2 rounded-full" style={{ background: value.tint }} />
            <img src={value.person} alt="" className="relative h-[290px] w-auto select-none" />
          </div>
        </header>

        <nav aria-label={t("choicesLabel")} className="-mx-5 mt-7 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
          <Link href={projectListUrl(params, { behov: need ? undefined : "any" })} aria-current={need ? "true" : undefined} className={`${CHIP} text-[#1B1F1D] ${need ? "bg-coral" : "bg-[#FFE5CC] hover:bg-[#FFD3AE]"}`}>
            <Hand className="h-5 w-5" aria-hidden /> {t("seekingNow")}
          </Link>
          <Link href={projectListUrl(params, { phase: undefined })} aria-current={phase ? undefined : "true"} className={chip(!phase)}>{tFilters("allStages")}</Link>
          {DISPLAY_PHASES.map((p) => (
            <Link key={p.value} href={projectListUrl(params, { phase: p.value })} aria-current={phase === p.value ? "true" : undefined} className={chip(phase === p.value)}>{tPhase(p.value)}</Link>
          ))}
        </nav>

        <div className="mb-5 mt-5 flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-base text-[#4A514D]">
            <strong className="text-[#1B1F1D]">{t("count", { count: total })}</strong>
            {(q || phase || category || sdg || need) && <> {t("matching")} <Link href="/projects" className="font-semibold text-navy underline underline-offset-4">{t("clear")}</Link></>}
          </p>
          <MoreChoices params={params} />
        </div>

        {projects.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-[24px] bg-[#D3E6F5] px-6 pt-10 text-center">
            <h2 className={`${display} text-3xl font-extrabold`}>{t("emptyHeading")}</h2>
            <p className="max-w-[44ch] text-lg">{t("emptyBody")}</p>
            <img src={VALUES.dream.person} alt="" className="mt-4 h-[240px] w-auto" />
          </div>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {projects.map((p, i) => (
              <li key={p.slug}>
                <ListCard index={i} project={{ ...p, people: new Set([p.ownerId, ...p.members.map((m) => m.userId)]).size }} />
              </li>
            ))}
          </ul>
        )}

        {pages > 1 && (
          <nav aria-label={tPages("label")} className="mt-12 flex flex-wrap items-center justify-center gap-2">
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <Link key={n} href={projectListUrl(params, { page: n > 1 ? String(n) : undefined })} aria-current={n === page ? "page" : undefined} className={`${chip(n === page)} min-w-11 justify-center !px-3`}>{n}</Link>
            ))}
            {page < pages && <Link href={projectListUrl(params, { page: String(page + 1) })} className={chip(false)}>{tPages("next")} <ArrowRight className="h-5 w-5" aria-hidden /></Link>}
          </nav>
        )}

        <section className="mt-16 flex flex-col items-start justify-between gap-6 rounded-[24px] bg-coral p-7 sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className={`${display} text-[32px] font-extrabold leading-tight sm:text-[40px]`}>{t("ownHeading")}</h2>
            <p className="mt-2 text-lg">{t("ownBody")}</p>
          </div>
          <Link href="/projects/new" className="shrink-0 rounded-full bg-white px-6 py-3 font-bold transition-colors hover:bg-[#1B1F1D] hover:text-white focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D]">{t("ownCta")}</Link>
        </section>

        {Object.keys(countryCounts).length > 0 && (
          <section className="mt-16">
            <h2 className={`${display} mb-4 text-[32px] font-extrabold`}>{t("mapHeading")}</h2>
            <CountryMap counts={countryCounts} unitLabel={t("unitLabel")} />
          </section>
        )}
      </div>
    </>
  );
}
