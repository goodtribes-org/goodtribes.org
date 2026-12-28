import { getTranslations } from "next-intl/server";
import { Check } from "lucide-react";
import { VerifiedImpactPanel } from "@/components/VerifiedImpactPanel";
import { getVerifiedImpactReports, groupReportsByKind } from "@/lib/impactReports";
import { figureLabel, headlineFigure, pickFigures } from "@/lib/resultFigures";
import { DISPLAY } from "../pageStyle";

// What the project has done, reviewed by GoodTribes: at most three figures as
// they were reported, never added up. Support received is no result, so it
// only stands with the evidence.
export default async function ResultBand({ projectId, locale }: { projectId: string; locale: string }) {
  const [reports, t] = await Promise.all([getVerifiedImpactReports(projectId), getTranslations("ProjectPage")]);
  const figures = pickFigures(groupReportsByKind(reports).delivered, 3);
  if (figures.length === 0) return <VerifiedImpactPanel projectId={projectId} locale={locale} />;
  return (
    <section aria-label={t("resultsLabel")} className="rounded-[24px] px-5 py-8 text-white sm:px-10" style={{ background: "var(--c)" }}>
      <div className={`grid gap-7 sm:gap-8 ${figures.length === 3 ? "sm:grid-cols-3" : figures.length === 2 ? "sm:grid-cols-2" : ""}`}>
        {figures.map((r) => (
          <div key={r.id} className="min-w-0">
            <p className={`${DISPLAY} m-0 text-[42px] font-extrabold leading-none tracking-tight sm:text-[48px]`}>{headlineFigure(r.metricValue, r.valueQualifier, locale, t("approx"))}</p>
            <p className="m-0 mt-2 text-[17px] font-semibold leading-snug [overflow-wrap:anywhere]">{figureLabel(r.metricUnit, r.metricDescription)}{r.isCumulative && <span className="block font-normal">{t("sinceStart")}</span>}</p>
          </div>
        ))}
      </div>
      <details className="mt-6 text-[15px]">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden"><Check aria-hidden className="h-4 w-4 shrink-0" /><span>{t("reviewed")} <span className="font-semibold underline underline-offset-4">{t("seeEvidence")}</span></span></summary>
        <div className="mt-3"><VerifiedImpactPanel projectId={projectId} locale={locale} /></div>
      </details>
    </section>
  );
}
