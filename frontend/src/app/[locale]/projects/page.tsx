export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import type { ProjectPhase } from "@prisma/client";
import { getLocale, getTranslations } from "next-intl/server";
import { Hand } from "lucide-react";
import { Link } from "@/i18n/navigation";
import CountryMap from "@/components/CountryMap";
import ListPage, { EmptyList, ListBar, PageNumbers, ShareDream } from "@/components/listsida/ListPage";
import { CHIP, CHIP_ROW, GRID, chip } from "@/components/listsida/styles";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { MoreChoices } from "@/components/projektlista/Filters";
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

  const [t, tPhase, tFilters, { total, projects, countryCounts }] = await Promise.all([
    getTranslations("ProjectsPage"),
    getTranslations("ProjectPhase"),
    getTranslations("Filters"),
    getCachedProjectsPage(sort, q, phase, category, sdg ? parseInt(sdg) : undefined, page, locale, need),
  ]);

  return (
    <ListPage value="feel" base="/projects" params={params} heading={t("hero")} body={t("heroBody")} searchLabel={t("searchLabel")}>
      <nav aria-label={t("choicesLabel")} className={CHIP_ROW}>
        <Link href={projectListUrl(params, { behov: need ? undefined : "any" })} aria-current={need ? "true" : undefined} className={`${CHIP} focus-visible:outline-navy ${need ? "bg-[#E25600] text-white" : "text-[#1B1F1D] bg-[#FFE5CC] hover:bg-[#FFD3AE]"}`}>
          <Hand className="h-5 w-5" aria-hidden /> {t("seekingNow")}
        </Link>
        <Link href={projectListUrl(params, { phase: undefined })} aria-current={phase ? undefined : "true"} className={chip("feel", !phase)}>{tFilters("allStages")}</Link>
        {DISPLAY_PHASES.map((p) => (
          <Link key={p.value} href={projectListUrl(params, { phase: p.value })} aria-current={phase === p.value ? "true" : undefined} className={chip("feel", phase === p.value)}>{tPhase(p.value)}</Link>
        ))}
      </nav>

      <ListBar value="feel" base="/projects" count={t("count", { count: total })} filtered={!!(q || phase || category || sdg || need)}>
        <MoreChoices params={params} />
      </ListBar>

      {projects.length === 0 ? (
        <EmptyList value="feel" person="dream" heading={t("emptyHeading")} body={t("emptyBody")} />
      ) : (
        <ul className={GRID}>
          {projects.map((p, i) => (
            <li key={p.slug}>
              <ListCard index={i} project={{ ...p, people: new Set([p.ownerId, ...p.members.map((m) => m.userId)]).size }} />
            </li>
          ))}
        </ul>
      )}

      <PageNumbers value="feel" base="/projects" params={params} page={page} pages={Math.ceil(total / PROJECTS_PER_PAGE)} />
      <ShareDream value="dream" heading={t("ownHeading")} body={t("ownBody")} cta={t("ownCta")} />

      {Object.keys(countryCounts).length > 0 && (
        <section className="mt-16">
          <h2 className={`${display} mb-4 text-[32px] font-extrabold`}>{t("mapHeading")}</h2>
          <CountryMap counts={countryCounts} unitLabel={t("unitLabel")} />
        </section>
      )}
    </ListPage>
  );
}
