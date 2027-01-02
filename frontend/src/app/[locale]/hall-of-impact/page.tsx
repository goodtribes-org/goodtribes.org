export const revalidate = 60;

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import DiscoverPage from "@/components/listsida/DiscoverPage";
import { ShareDream } from "@/components/listsida/ListPage";
import { ResultCard, ReviewedResult } from "@/components/listsida/ResultCards";
import { GRID, PILL, PILL_DARK, tone } from "@/components/listsida/styles";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { VALUES } from "@/components/ny-startsida/values";
import { buildMetadata } from "@/lib/metadata";
import { getResults } from "@/lib/results";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "HallOfImpactPage" });
  return buildMetadata({ locale, path: "/hall-of-impact", title: t("metaTitle"), description: t("body") });
}

const H2 = `${newHomeDisplayFont.className} text-[32px] font-extrabold leading-tight`;
const LEAD = "mb-5 mt-1 max-w-[70ch] text-lg text-[#4A514D]";

// Våra resultat (2026-12-23): what has been reviewed first, then the projects
// that are finished or in the Impact phase. No totals across projects.
export default async function ResultsPage({ params }: Props) {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "HallOfImpactPage" });
  const { reviewed, others } = await getResults(locale);

  return (
    <DiscoverPage here="finished" locale={locale} person="do" base="/hall-of-impact" heading={t("heading")} intro={t("intro")}>
      {reviewed.length > 0 && (
        <section className="mt-12">
          <h2 className={H2}>{t("reviewedHeading")}</h2>
          <p className={LEAD}>{t("reviewedBody")}</p>
          <div className="space-y-6">{reviewed.map((p) => <ReviewedResult key={p.slug} project={p} />)}</div>
        </section>
      )}

      <section className="mt-16">
        <h2 className={H2}>{t("projectsHeading")}</h2>
        <p className={LEAD}>{others.length === 0 ? t("projectsBodyEmpty") : `${t("projectsBody")}${others.some((p) => p.impactMetrics.length > 0) ? ` ${t("ownFigures")}` : ""}`}</p>
        {others.length > 0 ? (
          <ul className={GRID}>{others.map((p, i) => <li key={p.slug}><ResultCard project={p} index={i} /></li>)}</ul>
        ) : (
          <div className={`flex flex-col items-start gap-6 overflow-hidden rounded-[24px] px-7 pt-8 sm:flex-row sm:items-end sm:justify-between sm:px-10 ${tone("live").tint}`}>
            <div className="sm:pb-10">
              <h3 className={`${newHomeDisplayFont.className} text-3xl font-extrabold`}>{t("emptyHeading")}</h3>
              <p className="mt-2 max-w-[44ch] text-lg">{t("emptyBody")}</p>
              <Link href="/projects" className={`${PILL} ${PILL_DARK} mt-5`}>{t("emptyCta")}</Link>
            </div>
            <img src={VALUES.live.person} alt="" className="h-[220px] w-auto self-center sm:self-end" />
          </div>
        )}
      </section>
      <ShareDream value="dream" heading={t("dreamHeading")} body={t("dreamBody")} cta={t("dreamCta")} />
    </DiscoverPage>
  );
}
