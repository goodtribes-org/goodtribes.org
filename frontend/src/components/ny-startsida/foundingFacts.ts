import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { getFoundingStoryData } from "@/lib/impactReports";
import { STAT_CIRCLE_HIDE_APPROX_SYMBOL, STAT_CIRCLE_MERGE_INTO, STAT_CIRCLE_UNIT_OVERRIDES, formatStatNumber } from "@/components/showroom/FoundingStory";

// Report id → its words in the page's language; the figures themselves are
// always the project's verified reports, shown as reported and never summed.
const FACT_KEYS: Record<string, "units" | "purchaseValue" | "co2" | "volunteers"> = {
  "infos-units-total": "units",
  "infos-equipment-purchase-value": "purchaseValue",
  "infos-co2-total": "co2",
  "infos-volunteers": "volunteers",
};

/** The founding project's figures, the same on the start page and /about. The first is the headline. */
export async function foundingFacts(founding: Awaited<ReturnType<typeof getFoundingStoryData>>, locale: Locale) {
  const t = await getTranslations({ locale, namespace: "NewHomePage.valueSections.do.facts" });
  return (founding?.delivered ?? [])
    .filter((r) => !(r.id in STAT_CIRCLE_MERGE_INTO))
    .slice(0, 4)
    .map((r) => ({
      id: r.id,
      number: formatStatNumber(r.metricValue, r.valueQualifier, locale, {
        hideApprox: STAT_CIRCLE_HIDE_APPROX_SYMBOL.has(r.id),
        millionsInUnit: r.id in STAT_CIRCLE_UNIT_OVERRIDES && r.metricValue >= 1_000_000,
      }),
      label: FACT_KEYS[r.id] ? t(FACT_KEYS[r.id]) : r.metricUnit,
    }));
}
