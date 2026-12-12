"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { hubForPath, tabHref, visibleTabs } from "@/lib/projectSimpleNav";

// The tabs at the top of every page in one of the project's rooms (Hem,
// Arbetet, Teamet, Pengar och beslut — lib/projectSimpleNav.ts), so five
// menu entries still reach every page.
export default function HubTabs({ slug, isCommercial, isLead }: { slug: string; isCommercial?: boolean; isLead?: boolean }) {
  const pathname = usePathname();
  const t = useTranslations("ProjectSideNav");
  const base = `/projects/${slug}`;
  const hub = hubForPath(pathname, base);
  if (!hub) return null;
  return (
    <div className="mx-auto mt-4 flex max-w-6xl flex-wrap items-center gap-1 border-b border-muted-teal/30" role="tablist" aria-label={t(hub.labelKey as Parameters<typeof t>[0])}>
      <span className="mr-2 text-xs font-semibold uppercase tracking-widest text-dark-slate/40">{t(hub.labelKey as Parameters<typeof t>[0])}</span>
      {visibleTabs(hub, isCommercial, isLead).map((tab) => {
        const href = tabHref(tab, slug);
        const own = `${base}${tab.href}`;
        const active = tab.external ? pathname.startsWith("/messages") : pathname === own || pathname.startsWith(`${own}/`);
        return (
          <Link
            key={tab.key}
            href={href}
            role="tab"
            aria-selected={active}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${active ? "border-coral font-semibold text-dark-slate" : "border-transparent text-dark-slate/60 hover:text-dark-slate"}`}
          >
            {t(tab.labelKey as Parameters<typeof t>[0])}
          </Link>
        );
      })}
    </div>
  );
}
