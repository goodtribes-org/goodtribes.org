"use client";

import { useTranslations } from "next-intl";
import { FOUNDER_VETO_MODES, type FounderVetoMode } from "@/lib/founderVetoRules";

// Grundarens veto (#917): the choice when a project starts (Drömguiden's
// summary and Snabbstart). The default is preselected; the founder can change
// it freely until someone else joins, and only loosen it after that.
export default function FounderVetoChoice({
  value,
  onChange,
  name = "founderVeto",
}: {
  value: FounderVetoMode;
  onChange?: (mode: FounderVetoMode) => void;
  /** The form field's name, for a plain form post. */
  name?: string;
}) {
  const t = useTranslations("FounderVeto");
  return (
    <fieldset className="mt-5 rounded-2xl border border-dark-slate/10 p-4" data-founder-veto-choice>
      <legend className="px-1 text-sm font-semibold text-dark-slate">{t("startHeading")}</legend>
      <p className="text-xs text-dark-slate/60">{t("startIntro")}</p>
      <div className="mt-3 space-y-2">
        {FOUNDER_VETO_MODES.map((m) => (
          <label key={m} className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-sm ${value === m ? "border-seagrass bg-seagrass/5" : "border-dark-slate/10 hover:border-dark-slate/25"}`}>
            <input type="radio" name={name} value={m} className="mt-1" checked={value === m} onChange={() => onChange?.(m)} />
            <span>
              <span className="font-medium text-dark-slate">{t(`mode.${m}.label`)}</span>
              <span className="block text-xs text-dark-slate/60">{t(`mode.${m}.body`)}</span>
            </span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-xs text-dark-slate/50">{t("freeWhileAlone")} {t("teamsAgreement")}</p>
    </fieldset>
  );
}
