"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { useState } from "react";
import { Search } from "lucide-react";
import TabRow from "@/components/TabRow";
import { provenPageOpen } from "@/lib/provenOpen";

// Upptäck (målbilden, steg B, #685): one page with tabs. The lists stay where
// they are (their filters, sorting and addresses unchanged); this bar on top
// of each makes them one place, with the site search first.
export const DISCOVER_TABS = [
  { key: "projects", href: "/projects", labelKey: "projects" },
  { key: "tasks", href: "/micro-tasks", labelKey: "tasks" },
  { key: "dreams", href: "/ideas", labelKey: "dreams" },
  { key: "challenges", href: "/challenges", labelKey: "challenges" },
  // Only once someone else can open it (#1028).
  ...(provenPageOpen() ? [{ key: "proven", href: "/det-fungerar-redan", labelKey: "proven" } as const] : []),
  { key: "calls", href: "/utlysningar", labelKey: "calls" },
  { key: "finished", href: "/hall-of-impact", labelKey: "finished" },
] as const;

export function activeDiscoverTab(pathname: string): string | null {
  return DISCOVER_TABS.find((tab) => pathname === tab.href)?.key ?? null;
}

// The line under the tab is in the list's colour (components/listsida).
const LINE: Record<string, string> = { projects: "navy", tasks: "seagrass", dreams: "coral", challenges: "watermelon", proven: "seagrass", calls: "seagrass", finished: "watermelon" };

// search: false on /search itself, which has its own box. large: the start
// page's look, on the lists that have it (/projects), which bring their own search.
export default function DiscoverTabs({ query = "", search = true, large = false }: { query?: string; search?: boolean; large?: boolean }) {
  const t = useTranslations("DiscoverTabs");
  const pathname = usePathname();
  const router = useRouter();
  const [q, setQ] = useState(query);
  const active = activeDiscoverTab(pathname);

  if (large) {
    return <TabRow entries={DISCOVER_TABS.map((tab) => ({ key: tab.key, label: t(tab.labelKey), href: tab.href }))} active={active} label={t("heading")} color={`var(--color-${LINE[active ?? ""] ?? "dark-slate"})`} />;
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
