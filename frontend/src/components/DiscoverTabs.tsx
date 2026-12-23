"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { useState } from "react";
import { Search } from "lucide-react";

// Upptäck (målbilden, steg B, #685): one page with tabs. The lists stay where
// they are (their filters, sorting and addresses unchanged); this bar on top
// of each makes them one place, with the site search first.
export const DISCOVER_TABS = [
  { key: "projects", href: "/projects", labelKey: "projects" },
  { key: "tasks", href: "/micro-tasks", labelKey: "tasks" },
  { key: "dreams", href: "/ideas", labelKey: "dreams" },
  { key: "challenges", href: "/challenges", labelKey: "challenges" },
  { key: "calls", href: "/utlysningar", labelKey: "calls" },
  { key: "finished", href: "/hall-of-impact", labelKey: "finished" },
] as const;

export function activeDiscoverTab(pathname: string): string | null {
  return DISCOVER_TABS.find((tab) => pathname === tab.href)?.key ?? null;
}

// The line under the tab is in the list's colour (components/listsida).
const LARGE_LINE: Partial<Record<string, string>> = { projects: "border-navy", tasks: "border-seagrass", dreams: "border-coral", challenges: "border-watermelon", calls: "border-seagrass", finished: "border-watermelon" };

// search: false on /search itself, which has its own box. large: the start
// page's look, on the lists that have it (/projects), which bring their own search.
export default function DiscoverTabs({ query = "", search = true, large = false }: { query?: string; search?: boolean; large?: boolean }) {
  const t = useTranslations("DiscoverTabs");
  const pathname = usePathname();
  const router = useRouter();
  const [q, setQ] = useState(query);
  const active = activeDiscoverTab(pathname);

  if (large) {
    return (
      <nav aria-label={t("heading")} className="-mx-5 mb-5 flex gap-7 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {DISCOVER_TABS.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={tab.key === active ? "page" : undefined}
            className={`shrink-0 border-b-[3px] py-2 text-lg focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-navy ${tab.key === active ? `${LARGE_LINE[tab.key] ?? "border-[#1B1F1D]"} font-bold` : "border-transparent text-[#4A514D] hover:border-[#C9CEC9]"}`}
          >
            {t(tab.labelKey)}
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <div className="mb-6 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold uppercase tracking-[.12em] text-dark-slate/50">{t("heading")}</p>
        {search && (
        <form
          role="search"
          className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-sm"
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
          }}
        >
          <label className="relative flex-1">
            <span className="sr-only">{t("searchLabel")}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dark-slate/40" aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("searchPlaceholder")}
              className="w-full rounded-full border border-muted-teal/50 bg-white py-2 pl-9 pr-3 text-sm focus:border-seagrass focus:outline-none"
            />
          </label>
        </form>
        )}
      </div>
      <nav aria-label={t("heading")} className="mt-3 flex gap-1 overflow-x-auto border-b border-muted-teal/30">
        {DISCOVER_TABS.map((tab) => {
          const on = tab.key === active;
          return (
            <Link
              key={tab.key}
              href={tab.href}
              aria-current={on ? "page" : undefined}
              className={`-mb-px shrink-0 border-b-2 px-3 py-2 text-sm ${on ? "border-coral font-semibold text-dark-slate" : "border-transparent text-dark-slate/60 hover:text-dark-slate"}`}
            >
              {t(tab.labelKey)}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
