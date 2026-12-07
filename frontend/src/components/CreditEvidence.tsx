import { useTranslations } from "next-intl";
import type { CreditEvidence as Evidence } from "@/lib/creditEvidence";

// Underlaget vid en ansökan om AI-krediter (#538): passed gates and recent
// activity, for the lead applying and the site admin deciding.

export default function CreditEvidence({ evidence, className = "" }: { evidence: Evidence; className?: string }) {
  const t = useTranslations("CreditEvidence");
  const tPhase = useTranslations("ProjectPhase");
  return (
    <div className={`rounded-md bg-[#F6F6F3] px-3 py-2 text-xs text-dark-slate/70 ${className}`}>
      <p className="m-0">
        <strong className="text-dark-slate">{t("passedLabel")}</strong>{" "}
        {evidence.passed.length ? evidence.passed.map((p) => t("passedItem", { phase: tPhase(p.phase), date: p.date })).join(", ") : t("passedNone")}
      </p>
      <p className="m-0 mt-1">
        <strong className="text-dark-slate">{t("activityLabel", { days: evidence.days })}</strong>{" "}
        {t("activity", { cards: evidence.cardsDone, posts: evidence.posts, people: evidence.people })}
      </p>
    </div>
  );
}
