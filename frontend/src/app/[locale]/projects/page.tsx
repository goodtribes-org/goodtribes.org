export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { Link } from "@/i18n/navigation";

import { getTranslations, getLocale } from "next-intl/server";
import { auth } from "@/auth";
import ProjectFilters from "@/components/ProjectFiltersContainer";
import { parseNeedFilter } from "@/lib/projectNeedRules";
import Pagination from "@/components/Pagination";
import ProjectCard from "@/components/ProjectCard";
import CountryMap from "@/components/CountryMap";
import { isValidProjectPhase } from "@/lib/projectPhase";
import { getCachedProjectsPage } from "@/lib/listCache";
import { buildMetadata } from "@/lib/metadata";
import type { Locale } from "next-intl";
import type { ProjectPhase } from "@prisma/client";
import DiscoverTabs from "@/components/DiscoverTabs";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "ProjectsPage" });
  return buildMetadata({ locale, path: "/projects", title: t("heading"), description: t("metaDescription") });
}

const PAGE_SIZE = 15;

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; q?: string; phase?: string; category?: string; sdg?: string; behov?: string; page?: string }>;
}) {
  const { sort: sortParam, q, phase, category, sdg, behov, page: pageStr } = await searchParams;
  const need = parseNeedFilter(behov);
  const sort = sortParam === "top" ? "top" : sortParam === "trending" ? "trending" : "new";
  const sdgNum = sdg ? parseInt(sdg) : undefined;
  const page = Math.max(1, parseInt(pageStr ?? "1") || 1);
  const validPhase = phase && isValidProjectPhase(phase) ? (phase as ProjectPhase) : undefined;

  const locale = (await getLocale()) as Locale;

  const [session, t, tFilters, { total, projects: projectsWithLikes, countryCounts }] = await Promise.all([
    auth(),
    getTranslations("ProjectsPage"),
    getTranslations("Filters"),
    getCachedProjectsPage(sort, q, validPhase, category, sdgNum, page, locale, need),
  ]);

  const rawParams = { sort: sortParam, q, phase, category, sdg, behov: need, page: pageStr };

  return (
    // On a phone the projects come before the map (L5 read-through 19 Dec:
    // the map and filters filled the first screen). The map has nothing to
    // focus, so moving it with CSS order leaves the tab order intact.
    <div className="flex flex-col">
      <DiscoverTabs query={q ?? ""} />
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-dark-slate">
          {t("heading")}{" "}
          <span className="text-dark-slate/40 font-normal">({total})</span>
        </h1>
        {session?.user?.id && (
          <Link
            href="/projects/new"
            className="px-4 py-2 bg-coral text-white text-sm font-medium rounded hover:bg-watermelon transition-colors"
          >
            {t("newProjectCta")}
          </Link>
        )}
      </div>

      {Object.keys(countryCounts).length > 0 && (
        <div className="order-last mt-6 sm:order-none sm:mt-0 sm:mb-6">
          <CountryMap counts={countryCounts} unitLabel={t("unitLabel")} />
        </div>
      )}

      <ProjectFilters sort={sort} q={q} phase={phase} category={category} sdg={sdg} behov={need} />

      {projectsWithLikes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <p className="text-dark-slate/50 mb-4">{t("noProjectsMatch")}</p>
          <Link href="/projects" className="text-coral hover:underline text-sm">{tFilters("clearFilters")}</Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 mb-4">
            {projectsWithLikes.map((project) => (
              <ProjectCard key={project.slug} project={project} />
            ))}
          </div>
          <Pagination
            page={page}
            total={total}
            perPage={PAGE_SIZE}
            searchParams={rawParams}
            basePath="/projects"
          />
        </>
      )}
    </div>
  );
}
