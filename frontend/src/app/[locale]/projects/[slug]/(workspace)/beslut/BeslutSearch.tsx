"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export type DecisionRow = { id: string; href: string; title: string; text: string; where: string; meta: string; date: string };

// The decision register's list with a search over the words in each
// decision (#840). Searching only hides rows; it never changes anything.
export default function BeslutSearch({ rows }: { rows: DecisionRow[] }) {
  const t = useTranslations("DecisionRegister");
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((r) => `${r.title} ${r.text} ${r.where}`.toLowerCase().includes(needle));
  }, [rows, q]);
  return (
    <div className="flex flex-col gap-3">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label={t("searchLabel")}
        placeholder={t("searchPlaceholder")}
        className="w-full max-w-sm rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-seagrass focus:outline-none"
      />
      <p className="m-0 text-xs text-dark-slate/55" aria-live="polite">{t("count", { shown: shown.length, total: rows.length })}</p>
      <ul className="m-0 flex list-none flex-col divide-y divide-[#E2E2E0] overflow-hidden rounded-xl border border-[#E2E2E0] bg-white p-0">
        {shown.map((r) => (
          <li key={r.id}>
            <Link href={r.href} className="flex flex-col gap-0.5 px-4 py-3 hover:bg-dry-sage/15">
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-semibold text-dark-slate">{r.title}</span>
                <span className="shrink-0 text-xs text-dark-slate/50">{r.date}</span>
              </span>
              {r.text && <span className="line-clamp-2 text-sm text-dark-slate/70">{r.text}</span>}
              <span className="text-[11px] text-dark-slate/50">{[r.where, r.meta].filter(Boolean).join(" · ")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
