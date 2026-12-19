"use client";

import { useLocale, useTranslations } from "next-intl";

interface Props {
  sort: string;
  q?: string;
  phase?: string;
  category?: string;
  sdg?: string;
  behov?: string;
  basePath?: string;
  /** Called with the built URL instead of navigating directly, so this component has no router/Link dependency. */
  onNavigate: (url: string) => void;
}

export default function SortToggle({ sort, q, phase, category, sdg, behov, basePath, onNavigate }: Props) {
  const t = useTranslations("Filters");
  // The href is for reading and opening in a new tab; a click goes through
  // onNavigate, whose router adds the language itself.
  const locale = useLocale();
  const SORT_OPTIONS = [
    { value: "new", label: t("sortNew") },
    { value: "top", label: t("sortTop") },
    { value: "trending", label: t("sortTrending") },
  ];

  function buildUrl(newSort: string) {
    const params = new URLSearchParams();
    const current: Record<string, string | undefined> = { sort: newSort, q, phase, category, sdg, behov };
    for (const [k, v] of Object.entries(current)) {
      if (v) params.set(k, v);
    }
    const qs = params.toString();
    return `${basePath ?? "/projects"}${qs ? `?${qs}` : ""}`;
  }

  return (
    <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
      {SORT_OPTIONS.map((s) => {
        const href = buildUrl(s.value);
        return (
          <a
            key={s.value}
            href={`/${locale}${href}`}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(href);
            }}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
              sort === s.value
                ? "bg-white text-dark-slate shadow-sm"
                : "text-dark-slate/60 hover:text-dark-slate"
            }`}
          >
            {s.label}
          </a>
        );
      })}
    </div>
  );
}
