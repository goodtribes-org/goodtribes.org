import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { DISCOVER_TABS } from "@/lib/siteSections";

// The pages of Upptäck as a row, on /search, which belongs there. The pages
// themselves have them as boxes (listsida/DiscoverPage.tsx).
export default function DiscoverTabs() {
  const t = useTranslations("DiscoverTabs");
  const heading = useTranslations("Nav")("discover");
  return (
    <div className="mb-6 w-full">
      <p className="text-sm font-bold uppercase tracking-[.12em] text-dark-slate/50">{heading}</p>
      <nav aria-label={heading} className="mt-3 flex gap-1 overflow-x-auto border-b border-muted-teal/30">
        {DISCOVER_TABS.map((tab) => (
          <Link key={tab.key} href={tab.href} className="-mb-px shrink-0 border-b-2 border-transparent px-3 py-2 text-sm text-dark-slate/60 hover:text-dark-slate">{t(tab.labelKey)}</Link>
        ))}
      </nav>
    </div>
  );
}
