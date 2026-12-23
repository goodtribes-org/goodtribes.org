import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, BadgeCheck } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { htmlToText } from "@/lib/htmlToText";
import { figureLabel, headlineFigure, pickFigures } from "@/lib/resultFigures";
import type { ResultProject } from "@/lib/results";
import { STAT_CIRCLE_MERGE_INTO } from "@/components/showroom/FoundingStory";
import { toProxyUrl } from "@/lib/storageUrl";
import { CARD, PILL, PILL_DARK, tone } from "./styles";

const display = newHomeDisplayFont.className;

// The founding association's figures, in the page's language and in fewer
// words than the reports' own descriptions.
const FACT_KEYS: Record<string, "units" | "purchaseValue" | "co2" | "volunteers"> = {
  "infos-units-total": "units",
  "infos-equipment-purchase-value": "purchaseValue",
  "infos-co2-total": "co2",
  "infos-volunteers": "volunteers",
};

// A project whose results GoodTribes has reviewed.
export function ReviewedResult({ project: p }: { project: ResultProject }) {
  const t = useTranslations("HallOfImpactPage");
  const locale = useLocale();
  // A figure that is a footnote to another one is left to the project page, like on the start page.
  const [headline, ...facts] = pickFigures(p.impactReports.filter((r) => p.impactReports.length === 1 || !(r.id in STAT_CIRCLE_MERGE_INTO)), 3);
  const label = (r: typeof headline) => (FACT_KEYS[r.id] ? { text: t(`facts.${FACT_KEYS[r.id]}`) } : { text: figureLabel(r.metricUnit, r.metricDescription), lang: p.lang });
  const main = label(headline);
  const since = headline.isCumulative ? headline.periodStart?.getUTCFullYear() : undefined;
  const reviewedAt = p.impactReports.reduce<Date | null>((latest, r) => (r.verifiedAt && (!latest || r.verifiedAt > latest) ? r.verifiedAt : latest), null);

  return (
    <article className={`flex flex-col overflow-hidden rounded-[24px] lg:flex-row ${tone("do").tint}`}>
      {p.imageUrl && (
        <div className="relative h-[240px] shrink-0 sm:h-[340px] lg:h-auto lg:w-[44%]">
          <img src={toProxyUrl(p.imageUrl)} alt={t("photoAlt", { project: p.title })} className="absolute inset-0 h-full w-full object-cover object-[50%_60%]" />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col p-7 sm:p-10">
        <h3 lang={p.lang} className="break-words text-xl font-semibold">{since ? t("since", { project: p.title, year: String(since) }) : p.title}</h3>
        <p className={`${display} mt-4 text-[56px] font-extrabold leading-[.9] tracking-tight text-watermelon sm:text-[104px]`}>{headlineFigure(headline.metricValue, headline.valueQualifier, locale, t("approx"))}</p>
        <p lang={main.lang} className="mt-2 max-w-[34ch] text-xl font-semibold leading-snug">{main.text}</p>
        {facts.length > 0 && (
          <dl className="mt-8 grid gap-6 border-t border-[#1B1F1D]/20 pt-6 sm:grid-cols-2">
            {facts.map((r) => {
              const l = label(r);
              const number = r.metricValue.toLocaleString(locale);
              return (
                <div key={r.id} className="flex flex-col-reverse justify-end">
                  <dt lang={l.lang} className="mt-1 text-base leading-snug">{l.text}</dt>
                  <dd className={`${display} text-[30px] font-bold leading-none`}>{r.valueQualifier === "AT_LEAST" ? `${t("atLeast")} ${number}` : r.valueQualifier === "APPROXIMATE" ? `${t("approx")} ${number}` : number}</dd>
                </div>
              );
            })}
          </dl>
        )}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <Link href={`/projects/${p.slug}`} className={`${PILL} ${PILL_DARK} gap-2`}>{t("readStory")} <ArrowRight className="h-5 w-5" aria-hidden /></Link>
          {reviewedAt && <span className="inline-flex items-center gap-2 text-base font-semibold"><BadgeCheck className="h-5 w-5 shrink-0" aria-hidden /> {t("reviewed", { month: reviewedAt.toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "Europe/Stockholm" }) })}</span>}
        </div>
      </div>
    </article>
  );
}

// A finished project, or one in the Impact phase, with its own first figure
// where it has one and its picture where it doesn't.
// `index` only varies which part of the meadow a project without either gets.
export function ResultCard({ project: p, index }: { project: ResultProject; index: number }) {
  const t = useTranslations("HallOfImpactPage");
  const locale = useLocale();
  const figure = p.impactMetrics[0];
  const text = htmlToText(p.summary || p.description || "").replace(/\n/g, " ");
  const status = p.archivedAt ? t("finished", { year: String(p.archivedAt.getFullYear()) }) : t("ongoing");
  return (
    <Link href={`/projects/${p.slug}`} className={`${CARD} ${tone("do").ring}`}>
      <span className={`relative flex min-h-[170px] flex-col justify-end overflow-hidden p-4 ${tone("do").tint}`}>
        {figure ? (
          <>
            <span className={`${display} break-words text-[52px] font-extrabold leading-none tracking-tight text-watermelon`}>{figure.currentValue.toLocaleString(locale)}</span>
            <span lang={p.lang} className="mt-1.5 line-clamp-3 text-base font-semibold leading-snug">{figureLabel(figure.unit, figure.label)}</span>
          </>
        ) : p.imageUrl ? (
          <img src={toProxyUrl(p.imageUrl)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 bg-repeat-x" style={{ backgroundImage: "url(/img/arbetsyta/landskap.webp)", backgroundSize: "auto 100%", backgroundPosition: `${(index * 37) % 100}% 100%` }} />
        )}
      </span>
      <span className="flex flex-1 flex-col p-4 pb-5">
        <span lang={p.lang} className={`${display} hyphens-auto break-words text-[21px] font-bold leading-tight group-hover:text-watermelon`}>{p.title}</span>
        {text && <span lang={p.lang} className="mt-1.5 line-clamp-3 text-base leading-snug text-[#4A514D]">{text}</span>}
        <span className="mt-auto pt-3 text-[15px] font-semibold text-watermelon">{p.people > 1 ? t("cocreators", { status, count: p.people }) : status}</span>
      </span>
    </Link>
  );
}
