"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { DISPLAY, LIGHT } from "@/components/resan/styles";
import { createCard } from "../../kanban/actions";

// Two small tasks to begin the new path with (#1100), added through the board's own way.
export default function FirstTries({ slug, titles }: { slug: string; titles: string[] }) {
  const t = useTranslations("Rethink");
  const [added, setAdded] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  const add = (title: string) => {
    setFailed(false);
    start(async () => {
      const res = await createCard(slug, title, "TODO").catch(() => ({ error: "x" }));
      if ("error" in res && res.error) setFailed(true);
      else setAdded((a) => [...a, title]);
    });
  };
  return (
    <div role="group" aria-live="polite">
      <ul className="m-0 mt-2 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
        {titles.map((title) => (
          <li key={title} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <span className={`${DISPLAY} min-w-0 flex-[1_1_240px] text-[18px] leading-snug`}>{title}</span>
            {added.includes(title) ? <b className="inline-flex min-h-11 items-center gap-1.5 text-[15px] text-[var(--c)]"><Check aria-hidden className="h-4 w-4" strokeWidth={3} />{t("inTasks")}</b> : <button type="button" disabled={busy} onClick={() => add(title)} aria-label={t("addAria", { title })} className={`${LIGHT} disabled:opacity-50`}>{t("add")}</button>}
          </li>
        ))}
      </ul>
      {failed && <p className="m-0 mt-2 text-[16px] font-semibold text-[#A3260F]">{t("error.failed")}</p>}
    </div>
  );
}
