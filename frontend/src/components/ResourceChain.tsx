import { useTranslations } from "next-intl";
import type { OfferChain, StepTotal } from "@/lib/resourceOfferRules";

// L6 (#882): offered → received → passed on, side by side and never added
// together. An unknown quantity says so; it isn't shown as 0. The line
// under it says what this is not: a measure of impact.
export default function ResourceChain({ chain }: { chain: OfferChain }) {
  const t = useTranslations("ResourceChain");
  const step = (s: StepTotal, none: string, unit: "received" | "distributed") => {
    if (!s.any) return none;
    if (s.known === 0 && s.unknown > 0) return t("unknownOnly", { count: s.unknown });
    const base = t(unit, { count: s.known });
    return s.unknown > 0 ? `${base} ${t("plusUnknown", { count: s.unknown })}` : base;
  };
  const cell = "min-w-0 rounded-lg bg-[#F6F6F3] px-3 py-2";
  return (
    // Side by side where there's room (the organisation's page), one under
    // the other in a narrow column (the project's Stöd page).
    <div className="@container">
      <dl className="m-0 grid grid-cols-1 gap-2 text-sm @md:grid-cols-3">
        <div className={cell}>
          <dt className="text-[11px] font-bold uppercase tracking-[0.06em] text-dark-slate/55">{t("offeredLabel")}</dt>
          <dd className="m-0 mt-0.5 font-semibold text-dark-slate">{chain.offered === null ? t("notStated") : t("offered", { count: chain.offered })}</dd>
        </div>
        <div className={cell}>
          <dt className="text-[11px] font-bold uppercase tracking-[0.06em] text-dark-slate/55">{t("receivedLabel")}</dt>
          <dd className="m-0 mt-0.5 font-semibold text-dark-slate">{step(chain.received, t("noneReceived"), "received")}</dd>
        </div>
        <div className={cell}>
          <dt className="text-[11px] font-bold uppercase tracking-[0.06em] text-dark-slate/55">{t("distributedLabel")}</dt>
          <dd className="m-0 mt-0.5 font-semibold text-dark-slate">{step(chain.distributed, t("noneDistributed"), "distributed")}</dd>
        </div>
      </dl>
      <p className="m-0 mt-1.5 text-xs text-dark-slate/55">{t("notImpact")}</p>
    </div>
  );
}
