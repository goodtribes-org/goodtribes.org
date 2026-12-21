import type { Metadata, Viewport } from "next";
import { siteSansFont } from "@/lib/fonts";
import { hasLocale, type Locale } from "next-intl";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import "../globals.css";
import { routing } from "@/i18n/routing";
import { Link } from "@/i18n/navigation";
import Image from "next/image";
import SessionProvider from "@/components/SessionProvider";
import BackCacheGuard from "@/components/BackCacheGuard";
import AuthNav from "@/components/AuthNav";
import SearchButton from "@/components/SearchButton";
import PersonalBar from "@/components/PersonalBar";
import EventBar from "@/components/EventBar";
import HeaderMine from "@/components/HeaderMine";
import ConversationsPanel from "@/components/ConversationsPanel";
import CoachDock from "@/components/CoachDock";
import PresenceHeartbeat from "@/components/PresenceHeartbeat";
import PageVisitBeacon from "@/components/PageVisitBeacon";
import UserEventsProvider from "@/components/UserEventsProvider";
import SideMenu from "@/components/SideMenu";
import FooterPageManager from "@/components/FooterPageManager";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import ConsentGate from "@/components/ConsentGate";
import StaleVersionReload from "@/components/StaleVersionReload";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import LogoMark from "@/components/LogoMark";
import { auth } from "@/auth";
import { isSiteAdmin } from "@/lib/authz";
import { getFooterPages } from "@/lib/sitePages";
import { heroTaglineFont } from "@/lib/fonts";

const APP_URL = process.env.NEXTAUTH_URL ?? "https://goodtribes.org";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata" });

  return {
    title: {
      default: t("title"),
      template: `%s — ${t("title")}`,
    },
    description: t("description"),
    metadataBase: new URL(APP_URL),
    openGraph: {
      siteName: "GoodTribes.org",
      type: "website",
      locale,
      title: t("title"),
      description: t("description"),
      url: APP_URL,
      images: [{ url: "/img/goodtribes-logo.svg", width: 2000, height: 1231, alt: "GoodTribes.org" }],
    },
    twitter: {
      card: "summary_large_image",
      title: t("title"),
      description: t("description"),
      images: ["/img/goodtribes-logo.svg"],
    },
    icons: {
      // ?v=N busts the year-long immutable cache public/ files get in
      // production (see next's router-server.js) — bump the number on any
      // future icon content update, even though the filename stays the same.
      icon: [
        // SVG first: browsers that support it (Chrome, Firefox, Edge) use this
        // crisp vector at any zoom/DPI instead of the PNGs below, which stay
        // as the fallback for Safari and older browsers with no SVG support.
        { url: "/img/goodtribes-mark.svg", type: "image/svg+xml" },
        { url: "/icons/favicon-32.png?v=4", sizes: "32x32", type: "image/png" },
        { url: "/icons/favicon-16.png?v=4", sizes: "16x16", type: "image/png" },
      ],
      apple: [{ url: "/icons/apple-touch-icon.png?v=4", sizes: "180x180", type: "image/png" }],
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#254441",
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale as Locale);

  const [session, t, rawFooterPages] = await Promise.all([auth(), getTranslations("Footer"), getFooterPages(locale as Locale)]);
  const canEditFooter = session?.user?.id ? await isSiteAdmin(session.user.id) : false;
  // Fixed pages (about/privacy/terms) keep their translated nav label
  // regardless of whatever H1 title is set on the page itself; only
  // footer-created custom pages use their own title as the link text.
  const footerPages = rawFooterPages.map((p) => ({
    ...p,
    title: p.locked ? t(p.slug as "about" | "privacy" | "terms" | "participant-agreement" | "code-of-conduct") : p.title,
  }));
  // Split into two footer columns: the fixed about/privacy/terms pages read
  // as organisational/legal info, custom admin-added pages read as more
  // product-ish content alongside the other feature links — the underlying
  // reorder list in FooterPageManager stays a single flat list either way,
  // this split is purely how it's grouped for display.
  const organisationPages = footerPages.filter((p) => p.locked);
  const customFooterPages = footerPages.filter((p) => !p.locked);

  // Organisation/NGO structured data (schema.org) — locale-invariant facts about the
  // foundation itself, same convention as the hardcoded org info in the footer below.
  // Next.js doesn't require this to live inside a literal <head>; crawlers parse JSON-LD
  // anywhere in the document. Improves rich-result eligibility and nonprofit verification
  // (e.g. Google for Nonprofits) since none of this was previously machine-readable.
  const organisationJsonLd = {
    "@context": "https://schema.org",
    "@type": "NGO",
    name: "GoodTribes Foundation",
    alternateName: "GoodTribes.org",
    url: APP_URL,
    logo: `${APP_URL}/img/goodtribes-logo.svg`,
    email: "info@goodtribes.org",
    address: {
      "@type": "PostalAddress",
      streetAddress: "Högbergsgatan 52",
      postalCode: "118 26",
      addressLocality: "Stockholm",
      addressCountry: "SE",
    },
    identifier: "802481-8497",
  };

  return (
    <html lang={locale} className={`bg-[#FCFCFB] ${siteSansFont.className}`}>
      <body className="min-h-screen overflow-x-clip bg-[#FCFCFB] text-dark-slate flex flex-col">
        {/* Static, locally-constructed object — no user input reaches this __html. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organisationJsonLd) }}
        />
        <NextIntlClientProvider>
          <StaleVersionReload version={process.env.APP_VERSION ?? null} />
          <SessionProvider session={session}>
          <BackCacheGuard userId={session?.user?.id ?? null} />
            {/* Besök per sida och dag (#683): the page pattern only, no cookie. */}
            <PageVisitBeacon />
          <UserEventsProvider enabled={!!session?.user}>
            <ConsentGate needsAgreementConsent={!!session?.user?.needsAgreementConsent} />
            <SiteHeader>
              <nav className="relative w-full h-[74px] pl-3 pr-6 flex items-center gap-4">
                <SideMenu />
                {/* Project pages portal their name into #project-title-slot and set
                    data-project on this wrapper (ProjectTopNav), which swaps
                    "GoodTribes BETA" for just the project name. */}
                <div id="site-brand" className="group/brand flex min-w-0 shrink items-center gap-2.5">
                  <Link href="/" aria-label="GoodTribes.org" className="shrink-0 flex items-center gap-2.5">
                    <LogoMark size={36} />
                    <span className="hidden sm:inline group-data-[project]/brand:hidden text-dark-slate font-semibold text-[22px] tracking-tight">GoodTribes</span>
                  </Link>
                  <div id="project-title-slot" className="hidden md:flex md:empty:hidden min-w-0 max-w-[24rem] shrink items-center gap-2" />
                  <span className="hidden sm:inline group-data-[project]/brand:hidden shrink-0 text-[10px] font-semibold uppercase tracking-wide text-seagrass bg-seagrass/10 border border-seagrass/30 rounded-full px-2 py-0.5">
                    Beta
                  </span>
                </div>
                {/* Spacer between logo and icons. Project pages portal their tab bar in
                    here (ProjectTopNav), centred; "safe center" so it scrolls from the
                    start instead of clipping both ends when it doesn't fit. */}
                <div
                  id="project-nav-slot"
                  className="flex-1 min-w-0 self-stretch flex [justify-content:safe_center] overflow-x-auto"
                  style={{ scrollbarWidth: "none" }}
                />
                {/* Members: Search · 💬 conversations · ⌂ your page · your picture
                    (#366). Language lives in the footer, sharing on what you share,
                    the tools inside each project. Visitors keep SV/EN up here —
                    their header has room, and it's how an English visitor finds it. */}
                {!session?.user && <LocaleSwitcher />}
                <SearchButton />
                {session?.user && <HeaderMine />}
                {session?.user && <PresenceHeartbeat />}
                <AuthNav />
              </nav>
            </SiteHeader>
            <EventBar />
            <main className="max-w-6xl mx-auto px-6 pt-8 pb-12 w-full flex-1 flex flex-col">{children}</main>
            <SiteFooter>
              <div className="max-w-6xl mx-auto px-6 pt-12 pb-10">
                <div className="flex flex-col items-center justify-center gap-4 mb-12 sm:flex-row">
                  <Image
                    src="/img/goodtribes-logo.svg"
                    alt="GoodTribes.org"
                    height={90}
                    width={146}
                    unoptimized
                    className="object-contain"
                  />
                  {/* On one line from sm up; on a phone it sits under the logo and may
                      wrap, or the whole page scrolls sideways. */}
                  <h2 className={`${heroTaglineFont.className} text-dark-slate text-center leading-tight sm:leading-none sm:whitespace-nowrap`} style={{ fontSize: "clamp(26px,3vw,40px)", fontWeight: 400 }}>
                    {t("taglineStart")}{" "}
                    <span className="relative inline-block isolate">
                      <span className="relative z-[1]">{t("taglineHighlight")}</span>
                      {/* Hand-drawn coral brush stroke, like the underline on goodtribes.org's hero —
                          drawn behind the word so descenders (the g) stay on top */}
                      <svg aria-hidden viewBox="0 0 200 20" preserveAspectRatio="none" fill="none" className="absolute left-[-4%] w-[108%] pointer-events-none z-0" style={{ bottom: "-0.26em", height: "0.4em" }}>
                        <path d="M3 13 C 40 9.5, 90 7, 140 7.5 C 165 7.8, 185 9, 197 10.5" stroke="var(--color-coral)" strokeWidth="5" strokeLinecap="round" />
                        <path d="M18 15.5 C 70 11.5, 130 10.5, 186 12.5" stroke="var(--color-coral)" strokeWidth="2.6" strokeLinecap="round" opacity="0.75" />
                      </svg>
                    </span>
                    .
                  </h2>
                </div>

                <div className="grid gap-10 md:grid-cols-4 text-sm text-center">
                  <div>
                    <div className="flex items-center justify-center gap-2 mb-1">
                      <div className="rounded-full flex items-center justify-center flex-shrink-0" style={{ width: 26, height: 26, background: "var(--color-leaf)" }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 20s-7-4.4-9-9a5 5 0 019-3 5 5 0 019 3c-2 4.6-9 9-9 9z" />
                        </svg>
                      </div>
                      <p className="text-xs font-semibold text-dark-slate uppercase tracking-wider">{t("foundationTitle")}</p>
                    </div>
                    <p className="text-dark-slate/75 leading-relaxed text-[13px]" style={{ marginTop: 8 }}>{t("foundationBlurb")}</p>
                  </div>

                  {/* Organisational transparency info (Google for Nonprofits requirement) —
                      locale-invariant facts, hardcoded like the mailto link above rather
                      than run through t(), same as this file's existing convention. */}
                  <div className="flex flex-col items-center gap-2 text-[13px] text-dark-slate/75">
                    <div className="flex items-center justify-center gap-2 mb-1">
                      <div className="rounded-full flex items-center justify-center flex-shrink-0" style={{ width: 26, height: 26, background: "var(--color-navy)" }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                          <path d="M4 21V9l8-6 8 6v12M9 21v-7h6v7" />
                        </svg>
                      </div>
                      <p className="font-semibold text-dark-slate uppercase tracking-wider">{t("contactDetailsTitle")}</p>
                    </div>
                    <p>Stiftelsen GoodTribes</p>
                    <p>Org.nr 802481-8497</p>
                    <p>Högbergsgatan 52</p>
                    <p>118 26 Stockholm</p>
                    <p>{t("country")}</p>
                    <a href="mailto:info@goodtribes.org" className="underline hover:text-dark-slate transition-colors">
                      info@goodtribes.org
                    </a>
                  </div>

                  <nav className="flex flex-col items-center gap-1 text-[13px] text-dark-slate/75">
                    <div className="flex items-center justify-center gap-2 mb-1">
                      <div className="rounded-full flex items-center justify-center flex-shrink-0" style={{ width: 26, height: 26, background: "var(--color-coral)" }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                          <rect x="4" y="4" width="16" height="16" rx="1" /><path d="M8 9h8M8 13h8M8 17h5" />
                        </svg>
                      </div>
                      <p className="font-semibold text-dark-slate uppercase tracking-wider">{t("organisationTitle")}</p>
                    </div>
                    {organisationPages.map((p) => (
                      <Link key={p.slug} href={p.href} className="py-2 sm:py-1 hover:text-coral transition-colors">{p.title}</Link>
                    ))}
                    <a href="mailto:info@goodtribes.org" className="py-2 sm:py-1 hover:text-coral transition-colors">{t("contact")}</a>
                  </nav>

                  <nav className="flex flex-col items-center gap-1 text-[13px] text-dark-slate/75">
                    <div className="flex items-center justify-center gap-2 mb-1">
                      <div className="rounded-full flex items-center justify-center flex-shrink-0" style={{ width: 26, height: 26, background: "var(--color-seagrass)" }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 2l2.7 6.6 7.1.6-5.4 4.6 1.7 6.9-6.1-3.8-6.1 3.8 1.7-6.9-5.4-4.6 7.1-.6z" />
                        </svg>
                      </div>
                      <p className="font-semibold text-dark-slate uppercase tracking-wider">{t("servicesTitle")}</p>
                      {canEditFooter && (
                        <FooterPageManager
                          pages={footerPages}
                          lockedLabels={[t("hallOfImpact"), t("contact"), t("suggestions")]}
                          locale={locale as Locale}
                        />
                      )}
                    </div>
                    <Link href="/hall-of-impact" className="py-2 sm:py-1 hover:text-seagrass transition-colors">{t("hallOfImpact")}</Link>
                    {/* Academy and Drömväggen are parked (målbilden, beslut 2): src/lib/parkedRoutes.ts. */}
                    {customFooterPages.map((p) => (
                      <Link key={p.slug} href={p.href} className="py-2 sm:py-1 hover:text-seagrass transition-colors">{p.title}</Link>
                    ))}
                    <Link href="/suggestions" className="py-2 sm:py-1 hover:text-seagrass transition-colors">{t("suggestions")}</Link>
                  </nav>
                </div>
                <div className="mt-10 flex justify-center">
                  <LocaleSwitcher />
                </div>
              </div>
            </SiteFooter>
            {/* Personal bar along the bottom of every page on a phone: Att göra · Mina projekt · Kalender · Hjälp */}
            {session?.user && <PersonalBar />}
            {session?.user && <ConversationsPanel />}
            {session?.user && <CoachDock />}
          </UserEventsProvider>
          </SessionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
