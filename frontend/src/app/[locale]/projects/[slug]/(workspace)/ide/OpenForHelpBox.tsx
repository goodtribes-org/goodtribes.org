"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { setOpenForHelpAction } from "./open-help-actions";

// "Öppen för hjälp" (#619): a published dream listed on Idéflödet, where
// anyone logged in may comment on the Dröm phase's texts. Leads switch it.
export default function OpenForHelpBox({ slug, open }: { slug: string; open: boolean }) {
  const t = useTranslations("OpenDream");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);

  function toggle() {
    setError(false);
    start(async () => {
      const res = await setOpenForHelpAction(slug, !open);
      if ("error" in res) setError(true);
      else router.refresh();
    });
  }

  return (
    <section className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${open ? "border-seagrass/40 bg-seagrass/5" : "border-dark-slate/10 bg-white"}`}>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-dark-slate">{open ? t("boxOnHeading") : t("boxOffHeading")}</p>
        <p className="text-xs text-dark-slate/65">{open ? t("boxOnBody") : t("boxOffBody")}</p>
        {error && <p className="mt-1 text-xs text-coral">{t("error")}</p>}
      </div>
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        className="shrink-0 rounded-full border border-dark-slate/15 px-3 py-1.5 text-xs font-semibold text-dark-slate/70 hover:border-coral hover:text-coral disabled:opacity-60"
      >
        {open ? t("turnOff") : t("turnOn")}
      </button>
    </section>
  );
}
