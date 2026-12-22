"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import type { FounderVetoMode } from "@/lib/founderVetoRules";
import { changeFounderVeto } from "./veto-actions";

// Grundarens veto (#917) on the settings page. Every lead sees what holds;
// only the founder can change it, and only towards less veto once others
// have joined (or the project is published).
export default function FounderVetoSection({
  slug,
  mode,
  holds,
  choices,
  isFounder,
  freeChoice,
  founderName,
}: {
  slug: string;
  mode: FounderVetoMode;
  holds: boolean;
  choices: FounderVetoMode[];
  isFounder: boolean;
  /** A draft nobody else has joined: the founder may still change it either way. */
  freeChoice: boolean;
  founderName: string | null;
}) {
  const t = useTranslations("FounderVeto");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const canChange = isFounder && choices.length > 1;

  function choose(next: FounderVetoMode) {
    if (next === mode) return;
    setError(null);
    start(async () => {
      const res = await changeFounderVeto(slug, next);
      if (!res.ok) setError(t(`error.${res.reason}`));
      else router.refresh();
    });
  }

  return (
    <section className="mt-10 rounded-md border border-[#E4E4DF] bg-white p-4" data-founder-veto-section={mode}>
      <h2 className="text-sm font-semibold text-dark-slate">{t("heading")}</h2>
      <p className="mt-1 text-xs text-dark-slate/60">{t("intro", { name: founderName ?? t("theFounder") })}</p>
      <div className="mt-3 space-y-2" role="radiogroup" aria-label={t("heading")}>
        {(canChange ? (["NONE", "WHILE_MAJORITY", "ALWAYS"] as const) : [mode]).map((m) => {
          const selectable = canChange && choices.includes(m);
          const selected = m === mode;
          return (
            <label
              key={m}
              className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm ${selected ? "border-seagrass bg-seagrass/5" : "border-[#E4E4DF]"} ${selectable && !selected ? "cursor-pointer hover:border-dark-slate/30" : ""} ${!selectable && !selected ? "opacity-45" : ""}`}
            >
              {canChange && (
                <input type="radio" name="founderVeto" className="mt-1" checked={selected} disabled={!selectable || pending} onChange={() => choose(m)} />
              )}
              <span>
                <span className="font-medium text-dark-slate">{t(`mode.${m}.label`)}</span>
                <span className="block text-xs text-dark-slate/60">{t(`mode.${m}.body`)}</span>
              </span>
            </label>
          );
        })}
      </div>
      {mode === "WHILE_MAJORITY" && <p className="mt-2 text-xs text-dark-slate/60">{t(holds ? "holdsNow" : "notNow")}</p>}
      <p className="mt-2 text-xs text-dark-slate/60">{isFounder ? t(freeChoice ? "freeWhileAlone" : "onlyLoosen") : t("onlyFounder")}</p>
      {error && <p className="mt-1 text-xs text-watermelon">{error}</p>}
    </section>
  );
}
