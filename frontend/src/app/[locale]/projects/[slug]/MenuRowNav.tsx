"use client";

import { Link } from "@/i18n/navigation";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

// The project's menu row (#383) as links: the chosen entry follows the
// address, so one layout can hold the row for every page, and on a phone
// the row scrolls the chosen entry into view.
export type MenuEntry = { key: string; label: string; href: string; count?: number; divider?: boolean };

export default function MenuRowNav({ slug, entries, label }: { slug: string; entries: MenuEntry[]; label: string }) {
  const path = usePathname();
  // ".../projects/<slug>" or ".../projects/<slug>/<section>/..."
  const rest = path.split(`/projects/${slug}`)[1] ?? "";
  const section = rest.split("/")[1] ?? "";
  const active = entries.find((e) => e.key === section)?.key ?? (section === "" ? "" : null);

  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = ref.current;
    const on = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !on || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [active]);

  return (
    <nav className="sticky top-2 z-20 mx-auto mt-5 w-full max-w-[1012px] px-4 sm:max-w-[1044px] sm:px-8" aria-label={label}>
      <div ref={ref} className="relative flex items-center gap-1 overflow-x-auto rounded-[18px] bg-white px-3 shadow-[0_14px_40px_-22px_rgba(18,72,108,.45)] [scrollbar-width:none] sm:px-5 lg:justify-between">
        {entries.map((e) => {
          const on = e.key === active;
          return (
            <span key={e.key} className="contents">
              {e.divider && <span className="mx-1 h-6 w-px shrink-0 bg-[#D5D2CA]" aria-hidden />}
              <Link href={e.href} aria-current={on ? "page" : undefined} className={`shrink-0 whitespace-nowrap border-b-[3px] px-2.5 pb-[9px] pt-3 text-base ${on ? "border-[color:var(--c)] font-bold text-dark-slate" : "border-transparent font-medium text-[#4A514D] hover:text-dark-slate"}`}>
                {e.label}
                {!!e.count && <span className="ml-1 text-sm font-normal text-[#5E6561]">{e.count}</span>}
              </Link>
            </span>
          );
        })}
      </div>
    </nav>
  );
}
