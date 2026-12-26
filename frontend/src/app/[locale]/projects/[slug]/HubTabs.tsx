"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { hubForPath, tabHref, visibleTabs } from "@/lib/projectSimpleNav";

// The tabs at the top of every page in one of the project's rooms (Hem,
// Arbetet, Teamet, Pengar och beslut — lib/projectSimpleNav.ts), so five
// menu entries still reach every page.
export default function HubTabs({ slug, isCommercial, isLead, threeColumns }: { slug: string; isCommercial?: boolean; isLead?: boolean; threeColumns?: boolean }) {
  const pathname = usePathname();
  const t = useTranslations("ProjectSideNav");
  const base = `/projects/${slug}`;
  const hub = hubForPath(pathname, base, threeColumns);
  if (!hub) return null;
  return (
    <nav data-hub-tabs className={`mx-auto mt-4 flex max-w-6xl flex-wrap items-center gap-1 rounded-2xl bg-white p-2 ring-1 ring-dark-slate/10 ${threeColumns ? "mb-5" : ""}`} aria-label={t(hub.labelKey as Parameters<typeof t>[0])}>
      <span className="mr-2 text-xs font-semibold uppercase tracking-widest text-secondary-ink">{t(hub.labelKey as Parameters<typeof t>[0])}</span>
      {visibleTabs(hub, isCommercial, isLead).map((tab) => {
        const href = tabHref(tab, slug);
        const own = `${base}${tab.href}`;
        const under = (p: string) => pathname === p || pathname.startsWith(`${p}/`);
        const active = tab.external ? pathname.startsWith("/messages") : under(own) || (tab.alsoActive ?? []).some((p) => under(`${base}${p}`));
        return (
          <Link
            key={tab.key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`gt-control inline-flex items-center rounded-xl px-3 py-2 text-sm ${active ? "bg-mint font-semibold text-action" : "text-secondary-ink hover:bg-mint/60 hover:text-dark-slate"}`}
          >
            {t(tab.labelKey as Parameters<typeof t>[0])}
          </Link>
        );
      })}
    </nav>
  );
}
