export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import CountryMap from "@/components/CountryMap";
import GivenDreamCard from "@/components/listsida/GivenDreamCard";
import DiscoverPage from "@/components/listsida/DiscoverPage";
import { EmptyList, ListBar, PageNumbers, ShareDream } from "@/components/listsida/ListPage";
import { GRID } from "@/components/listsida/styles";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import ListCard from "@/components/projektlista/ListCard";
import { loadDreamCards, loadDreamRows } from "@/lib/dreamList";
import { chosen, parseGoal, parseNeedChoice, parsePhase, parseSort, sorted } from "@/lib/dreamListRules";
import type { ListParams } from "@/lib/listUrl";
import { buildMetadata } from "@/lib/metadata";
import { REALIZE } from "@/lib/siteSections";

// Upptäck (Niklas 2027-01-02, #1117): every dream in one list, whether it is a
// project under way, an open dream or one given away. Choosing and sorting
// belong to Förverkliga; older links with a choice in them (?phase=, ?sdg=,
// ?category=, ?behov=, ?sort=) still work here.

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "DiscoverDreams" });
  return buildMetadata({ locale, path: "/projects", title: t("pageTitle"), description: t("intro") });
}

const BASE = "/projects";
const PER_PAGE = 16;

export default async function DreamsPage({ params: routeParams, searchParams }: { params: Promise<{ locale: Locale }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ locale }, sp] = await Promise.all([routeParams, searchParams]);
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k].trim().slice(0, 100) || undefined : undefined);
  const q = one("q");
  const category = one("category");
  const f = { behov: parseNeedChoice(sp.behov), phase: parsePhase(sp.phase), sdg: parseGoal(sp.sdg) };
  const sort = parseSort(sp.sort);
  const page = Math.max(1, parseInt(one("page") ?? "1") || 1);
  const params: ListParams = { q, category, behov: f.behov, phase: f.phase, sdg: f.sdg ? String(f.sdg) : undefined, sort: sort === "need" ? undefined : sort };

  const [t, tPage, { rows, countries }] = await Promise.all([getTranslations("DiscoverDreams"), getTranslations("ProjectsPage"), loadDreamRows({ q, category }, locale)]);
  const found = sorted(chosen(rows, f), sort, locale);
  const cards = await loadDreamCards(found.slice((page - 1) * PER_PAGE, page * PER_PAGE), locale, f.behov);
  const filtered = !!(q || category || f.behov || f.phase || f.sdg);

  return (
    <DiscoverPage here="dreams" locale={locale} person="live" base={BASE} params={params} heading={t("heading")} intro={t("intro")} searchLabel={t("searchLabel")} beside={<Link href={REALIZE} className="inline-flex min-h-11 items-center gap-2 text-[17px] font-semibold text-seagrass underline underline-offset-4 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-navy">{t("toTasks")} <ArrowRight className="h-5 w-5" aria-hidden /></Link>}>
      <ListBar value="live" base={BASE} count={t("count", { count: found.length })} filtered={filtered}>
        {!filtered && sort === "need" && found.length > 1 && <p className="w-full text-base text-[#4A514D] sm:w-auto">{t("order")}</p>}
      </ListBar>

      {cards.length === 0 ? (
        <EmptyList value="live" person="dream" heading={t("emptyHeading")} body={t("emptyBody")} />
      ) : (
        <ul className={GRID}>
          {cards.map((c, i) => <li key={c.id}>{c.kind === "given" ? <GivenDreamCard dream={c.dream} /> : <ListCard index={i} project={c.project} />}</li>)}
        </ul>
      )}

      <PageNumbers value="live" base={BASE} params={params} page={page} pages={Math.ceil(found.length / PER_PAGE)} />
      <ShareDream value="dream" heading={t("helpHeading")} body={t("helpBody")} cta={t("helpCta")} href={REALIZE} />

      {Object.keys(countries).length > 0 && (
        <section className="mt-16">
          <h2 className={`${newHomeDisplayFont.className} mb-4 text-[32px] font-extrabold`}>{tPage("mapHeading")}</h2>
          <CountryMap counts={countries} unitLabel={tPage("unitLabel")} />
        </section>
      )}
    </DiscoverPage>
  );
}
