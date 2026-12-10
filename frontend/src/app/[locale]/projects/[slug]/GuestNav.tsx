import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { DREAM_GUEST_PAGES } from "@/lib/projectGuestRules";

// The project's menu for a guest on a draft (#617): only the Dröm phase's
// pages, the ones the guest link opens. Everything else would be a 404.
export default async function GuestNav({ slug, title }: { slug: string; title: string }) {
  const t = await getTranslations("ProjectGuest");
  const label: Record<(typeof DREAM_GUEST_PAGES)[number], string> = {
    ide: t("navDream"),
    "lean-canvas": t("navCanvas"),
    "customer-model": t("navCustomerModel"),
    "market-scan": t("navMarketScan"),
  };
  return (
    <nav aria-label={t("navLabel")} className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-dark-slate/10 pb-4">
      <p className="mr-2 text-lg font-bold text-dark-slate">{title}</p>
      {DREAM_GUEST_PAGES.map((page) => (
        <Link key={page} href={`/projects/${slug}/${page}`} className="text-sm font-medium text-dark-slate/70 hover:text-coral">
          {label[page]}
        </Link>
      ))}
    </nav>
  );
}
