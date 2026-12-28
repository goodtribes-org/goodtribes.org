// The site-admin menu, grouped by what an admin is doing rather than one long
// row of tabs. Shared by the site-admin layout and the overview page, so the
// two can't drift apart. Labels are hardcoded Swedish, same as the
// site-admin area itself (admin-only tooling, not run through next-intl).
// `count` names a queue in getAdminQueueCounts (lib/siteAdminCounts.ts):
// the item shows how many are waiting.

export type AdminQueue = "givenDreams" | "contentFlags" | "ethics" | "suggestions" | "impactReports" | "invoicing" | "legalType" | "profitDistribution" | "fundingCalls" | "applications" | "aiCredits";

// `short`: the menu's label where the full one doesn't fit its width.
export type AdminNavItem = { href: string; label: string; short?: string; count?: AdminQueue };
export type AdminNavGroup = { title: string; items: AdminNavItem[] };

export const SITE_ADMIN_GROUPS: AdminNavGroup[] = [
  {
    title: "Granska",
    items: [
      { href: "/site-admin/given-dreams", label: "Bortgivna drömmar", count: "givenDreams" },
      { href: "/site-admin/content-flags", label: "Innehållsflaggor", count: "contentFlags" },
      { href: "/site-admin/ethics", label: "Etikgranskning", count: "ethics" },
      { href: "/site-admin/impact-reports", label: "Impactrapporter", count: "impactReports" },
      { href: "/site-admin/suggestions", label: "Förbättringsförslag", count: "suggestions" },
    ],
  },
  {
    title: "Människor",
    items: [
      { href: "/site-admin/metrics", label: "Mätetal", short: "Mätetal" },
      { href: "/site-admin/test-journeys", label: "Provresor" },
      { href: "/site-admin/users", label: "Användare" },
      { href: "/site-admin/organisations", label: "Organisationer" },
      { href: "/site-admin/council", label: "Granskningsrådet" },
    ],
  },
  {
    title: "Projekt",
    items: [
      { href: "/site-admin/projects", label: "Alla projekt" },
      { href: "/site-admin/invoicing", label: "Ansökningar om fakturering", short: "Fakturering", count: "invoicing" },
      { href: "/site-admin/legal-type", label: "Byte av juridisk form", count: "legalType" },
      { href: "/ekonomi", label: "Stiftelsens ekonomi" },
      { href: "/site-admin/ai-credits", label: "AI-krediter", count: "aiCredits" },
    ],
  },
  {
    title: "Pengar och beslut",
    // Impactfonden and Shop are parked with the GT economy (målbilden, beslut 4).
    items: [
      { href: "/site-admin/profit-distribution", label: "Vinstfördelning", count: "profitDistribution" },
      { href: "/site-admin/funding-sources", label: "Fondkatalog" },
      { href: "/site-admin/funding-calls", label: "Utlysningar", count: "fundingCalls" },
      { href: "/site-admin/applications", label: "Ansökningar att granska", short: "Granska ansökningar", count: "applications" },
      { href: "/site-admin/entities", label: "GoodTribes-enheter" },
      { href: "/site-admin/token-backfill", label: "Token-bakfyllning" },
    ],
  },
  {
    title: "Sajtens innehåll",
    items: [
      { href: "/site-admin/hero-carousel", label: "Startsidan" },
      { href: "/site-admin/site-copy", label: "Sidtexter" },
      { href: "/site-admin/events", label: "Event (QR-kväll)", short: "Event" },
      { href: "/site-admin/feature-flags", label: "Funktionsflaggor" },
      { href: "/site-admin/api-keys", label: "API-nycklar" },
      { href: "/site-admin/agent-actions", label: "Agenternas logg" },
    ],
  },
];

export const SITE_ADMIN_NAV: AdminNavItem[] = SITE_ADMIN_GROUPS.flatMap((g) => g.items);
