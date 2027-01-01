"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { SITE_SECTIONS, sectionFor } from "@/lib/siteSections";

// Upptäck and Skapa, beside the logo on every page and every screen (#1115):
// no menu to open to see what there is. The pages of each are the row on top
// of the page (DiscoverTabs).
export default function TopLinks() {
  const t = useTranslations("Nav");
  const pathname = usePathname();
  const current = sectionFor(pathname);
  return (
    <nav aria-label={t("menu")} data-tour="nav-discover" className="-mb-px flex shrink-0 self-stretch min-[900px]:ml-3 min-[900px]:gap-1.5">
      {SITE_SECTIONS.map(({ key, tabs }) => {
        const on = key === current;
        return (
          <Link
            key={key}
            href={tabs[0].href}
            aria-current={on ? (pathname === tabs[0].href ? "page" : "true") : undefined}
            className={`flex items-center whitespace-nowrap border-b-[3px] px-[7px] pt-[3px] text-base focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-navy min-[360px]:px-[9px] min-[900px]:px-3.5 min-[900px]:text-[17px] ${on ? "border-action font-bold text-dark-slate" : "border-transparent font-medium text-[#3A423E] hover:text-dark-slate"}`}
          >
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}
