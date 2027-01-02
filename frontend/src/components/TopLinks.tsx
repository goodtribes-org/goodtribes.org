"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { SITE_SECTIONS, sectionFor, type SiteSectionKey } from "@/lib/siteSections";

// Each word takes the colour of its own page (Niklas, 2027-01-02). The orange
// of the page is too light for small text, so the word is a darker one.
const COLOUR: Record<SiteSectionKey, { on: string; off: string }> = {
  discover: { on: "border-seagrass text-seagrass", off: "hover:text-seagrass" },
  realize: { on: "border-[#E25600] text-[#B84300]", off: "hover:text-[#B84300]" },
};

// Upptäck and Förverkliga, beside the logo on every page and every screen
// (#1115, #1117): no menu to open to see what there is.
export default function TopLinks() {
  const t = useTranslations("Nav");
  const pathname = usePathname();
  const current = sectionFor(pathname);
  return (
    <nav aria-label={t("menu")} data-tour="nav-discover" className="-mb-px flex shrink-0 self-stretch min-[900px]:ml-3 min-[900px]:gap-1.5">
      {SITE_SECTIONS.map(({ key, href }) => {
        const on = key === current;
        return (
          <Link
            key={key}
            href={href}
            aria-current={on ? (pathname === href ? "page" : "true") : undefined}
            className={`flex items-center whitespace-nowrap border-b-[3px] px-[7px] pt-[3px] text-[15px] transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-navy motion-reduce:transition-none min-[360px]:px-[9px] min-[900px]:px-3.5 ${on ? `font-semibold ${COLOUR[key].on}` : `border-transparent font-medium text-[#5F6762] ${COLOUR[key].off}`}`}
          >
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}
