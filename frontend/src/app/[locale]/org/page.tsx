export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { Link } from "@/i18n/navigation";
import CountryMap from "@/components/CountryMap";
import DiscoverPage from "@/components/listsida/DiscoverPage";
import { EmptyList, ListBar, PageNumbers, ShareDream } from "@/components/listsida/ListPage";
import OrgCard from "@/components/listsida/OrgCard";
import SkillSelect from "@/components/listsida/SkillSelect";
import { CHIP_ROW, chip } from "@/components/listsida/styles";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { CATEGORIES, CATEGORY_KEYS } from "@/lib/categories";
import { resolveChallengeContent, resolveOrgContent } from "@/lib/contentTranslation";
import { countByCountry } from "@/lib/geo";
import { listUrl } from "@/lib/listUrl";
import { buildMetadata } from "@/lib/metadata";
import { splitOrgStory } from "@/lib/orgStory";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { skillName } from "@/lib/skillNames";

const BASE = "/org";
const PAGE_SIZE = 12;

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "OrgPage" });
  return buildMetadata({ locale, path: BASE, title: t("heading"), description: t("heroBody") });
}

// Organisationer: the people to do it with. What each one
// asks or looks for right now is on its card.
export default async function OrgListPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; skill?: string; page?: string }> }) {
  const { q, category, skill, page: pageStr } = await searchParams;
  const page = Math.max(1, parseInt(pageStr ?? "1") || 1);
  const locale = (await getLocale()) as Locale;

  const where: Prisma.OrganisationWhereInput = {
    isPublic: true,
    ...(q ? { OR: [
      { name: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
    ]} : {}),
    ...(category ? { category } : {}),
    ...(skill ? { neededSkills: { some: { skill: { slug: skill } } } } : {}),
  };

  const [t, tCategories, total, orgs, ownerCountries, skillsSought] = await Promise.all([
    getTranslations("OrgPage"),
    getTranslations("Categories"),
    prisma.organisation.count({ where }),
    prisma.organisation.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        slug: true, name: true, description: true, imageUrl: true, verified: true, category: true,
        translations: { select: { locale: true, description: true } },
        _count: { select: { projects: { where: PUBLIC_PROJECT_WHERE } } },
        neededSkills: { select: { skill: { select: { name: true } } } },
        challenges: {
          where: { publishedAt: { not: null }, closesAt: { gt: new Date() } },
          orderBy: { closesAt: "asc" },
          take: 1,
          select: { title: true, supportText: true, translations: { select: { locale: true, title: true, description: true, supportText: true } } },
        },
      },
    }),
    prisma.organisation.findMany({ where, select: { owner: { select: { country: true } } } }),
    prisma.skill.findMany({
      where: { organisations: { some: { organisation: { isPublic: true } } } },
      select: { slug: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const params = { q, category, skill };
  const countryCounts = countByCountry(ownerCountries.map((o) => o.owner.country));

  return (
    <DiscoverPage here="orgs" locale={locale} person="feel" base={BASE} params={params} heading={t("hero")} intro={t("heroBody")} searchLabel={t("searchLabel")}>
      <nav aria-label={t("categoriesLabel")} className={CHIP_ROW}>
        <Link href={listUrl(BASE, params, { category: undefined })} aria-current={!category ? "true" : undefined} className={chip("live", !category)}>{t("allCategories")}</Link>
        {CATEGORIES.map((c) => (
          <Link key={c} href={listUrl(BASE, params, { category: c })} aria-current={category === c ? "true" : undefined} className={chip("live", category === c)}>{tCategories(CATEGORY_KEYS[c])}</Link>
        ))}
      </nav>
      <ListBar value="live" base={BASE} count={t("count", { count: total })} filtered={!!(q || category || skill)}>
        {skillsSought.length > 0 && <SkillSelect base={BASE} params={params} skills={skillsSought.map((s) => ({ ...s, name: skillName(s.name, locale) }))} />}
      </ListBar>

      {orgs.length === 0 ? (
        <EmptyList value="live" person="feel" heading={t("emptyHeading")} body={t("emptyBody")} />
      ) : (
        <ul className="grid gap-5 lg:grid-cols-2">
          {orgs.map((o, i) => {
            const story = resolveOrgContent(o, o.translations, locale).description;
            const { intro, story: rest } = splitOrgStory(story.value);
            const c = o.challenges[0];
            return (
              <li key={o.slug}>
                <OrgCard index={i} org={{
                  slug: o.slug, name: o.name, verified: o.verified, imageUrl: o.imageUrl,
                  text: intro ?? rest[0] ?? "", lang: story.lang,
                  category: o.category ? (CATEGORY_KEYS[o.category] ? tCategories(CATEGORY_KEYS[o.category]) : o.category) : null,
                  projects: o._count.projects,
                  question: c ? (({ value, lang }) => ({ title: value, lang }))(resolveChallengeContent({ ...c, description: null }, c.translations, locale).title) : null,
                  skills: o.neededSkills.map((s) => skillName(s.skill.name, locale)),
                }} />
              </li>
            );
          })}
        </ul>
      )}
      <PageNumbers value="live" base={BASE} params={params} page={page} pages={Math.ceil(total / PAGE_SIZE)} />

      {/* A map with a single country says nothing. */}
      {Object.keys(countryCounts).length > 1 && (
        <section className="mt-16">
          <h2 className={`${newHomeDisplayFont.className} mb-5 text-[32px] font-extrabold`}>{t("mapHeading")}</h2>
          <CountryMap counts={countryCounts} unitLabel={t("unitLabel")} />
        </section>
      )}
      <ShareDream value="live" heading={t("joinHeading")} body={t("joinBody")} cta={t("joinCta")} href="/org/new" />
    </DiscoverPage>
  );
}
