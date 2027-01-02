"use client";

import { useEffect, useRef } from "react";
import { Link } from "@/i18n/navigation";

export type TabEntry = { key: string; label: string; href: string; count?: number; divider?: boolean };

// The one menu row on top of a public page: the lists (DiscoverTabs) and a
// project's own pages (MenuRowNav) look and sit the same (Niklas, 2026-12-23).
// No box around it, so it scrolls away with the page instead of lying over
// the text. On a phone the row scrolls, with the chosen entry in view.
export default function TabRow({ entries, active, label, color, className = "w-full", wrap = false }: { entries: readonly TabEntry[]; active: string | null; label: string; color: string; className?: string; /** Few enough to all be seen on a phone, on two rows if needed. */ wrap?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = ref.current;
    const on = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !on || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [active]);

  return (
    <nav className={`mx-auto max-w-[980px] ${className}`} aria-label={label}>
      <div ref={ref} className={`relative flex items-center gap-1 overflow-x-auto [scrollbar-width:none] ${wrap ? "flex-wrap sm:justify-center sm:gap-10" : "lg:justify-between"}`}>
        {entries.map((e) => {
          const on = e.key === active;
          return (
            <span key={e.key} className="contents">
              {e.divider && <span className="mx-1 h-6 w-px shrink-0 bg-dark-slate/30" aria-hidden />}
              <Link href={e.href} aria-current={on ? "page" : undefined} style={on ? { borderColor: color } : undefined} className={`shrink-0 whitespace-nowrap border-b-[3px] px-2.5 pb-[9px] pt-3 text-base focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-navy ${on ? "font-bold text-dark-slate" : "border-transparent font-medium text-[#3A423E] hover:text-dark-slate"}`}>
                {e.label}
                {!!e.count && <span className="ml-1 text-sm font-normal text-[#4A514D]">{e.count}</span>}
              </Link>
            </span>
          );
        })}
      </div>
    </nav>
  );
}
