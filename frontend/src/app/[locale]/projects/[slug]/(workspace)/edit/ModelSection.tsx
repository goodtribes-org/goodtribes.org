"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { setModelAllowed } from "../../model-actions";

// Förebild (#481), on the project's settings page: let others start a
// project of their own from this one's shape.
export default function ModelSection({ slug, allowed, startedCount }: { slug: string; allowed: boolean; startedCount: number }) {
  const t = useTranslations("ProjectModel");
  const router = useRouter();
  const [on, setOn] = useState(allowed);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function toggle(next: boolean) {
    setError(null);
    setOn(next);
    start(async () => {
      const res = await setModelAllowed(slug, next);
      if ("error" in res) {
        setOn(!next);
        setError(t(`error_${res.error}`));
      } else router.refresh();
    });
  }

  return (
    <section className="mt-8 rounded-md border border-muted-teal/40 bg-white p-4">
      <label className="flex items-start gap-3">
        <input type="checkbox" checked={on} disabled={pending} onChange={(e) => toggle(e.target.checked)} className="mt-1" />
        <span>
          <span className="block font-semibold text-dark-slate">{t("toggle")}</span>
          <span className="mt-0.5 block text-sm text-dark-slate/65">{t("toggleHelp")}</span>
          {startedCount > 0 && <span className="mt-1 block text-sm text-dark-slate/65">{t("startedCount", { count: startedCount })}</span>}
        </span>
      </label>
      {error && <p className="m-0 mt-2 text-sm text-[#92400E]">{error}</p>}
    </section>
  );
}
