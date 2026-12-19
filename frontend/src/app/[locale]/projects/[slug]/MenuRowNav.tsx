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
    <nav className="sticky top-0 z-20 mt-8 bg-[#FCFCFB]/95 pb-2 backdrop-blur" aria-label={label}>
      <div ref={ref} className="relative mx-auto flex max-w-[1160px] items-center gap-1 overflow-x-auto px-4 sm:px-8 lg:justify-center lg:gap-1.5" style={{ scrollbarWidth: "none" }}>
        {entries.map((e) => {
          const on = e.key === active;
          return (
            <span key={e.key} className="contents">
              {e.divider && <span className="mx-2 h-6 w-px shrink-0 bg-[#D5D2CA]" aria-hidden />}
              <Link href={e.href} aria-current={on ? "page" : undefined} className={`shrink-0 px-3 pb-2 pt-4 text-[15px] font-semibold ${on ? "text-dark-slate" : "text-[#3E4541] hover:text-dark-slate"}`}>
                <span className="inline-block pb-1.5" style={{ boxShadow: on ? "inset 0 -3px 0 #E8531F" : "none" }}>
                  {e.label}
                  {!!e.count && <span className="ml-1 text-xs font-normal text-[#A3A8A5]">{e.count}</span>}
                </span>
              </Link>
            </span>
          );
        })}
      </div>
    </nav>
  );
}
