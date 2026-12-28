import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { Building2, HandHeart } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "./fonts";
import HomeDreamBox from "./HomeDreamBox";
import HeaderHeightVar from "./HeaderHeightVar";
import { VALUES, VALUE_KEYS } from "./values";

const second = "inline-flex items-center justify-center min-h-12 gap-2 rounded-full border border-[#C9D3CD] bg-white px-5 py-2.5 text-base font-semibold text-[#1B1F1D] transition-colors hover:border-action hover:text-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D]";

// The smallest picture there is, for the size of window that shows the other.
const NOTHING = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

// The start page's top (#939, Niklas's pictures and sketch; the picture of the
// four walking towards you since #1048): the hikers and their dream on the
// flag, what GoodTribes is and the three ways in on the left, and the four
// values on a dark edge along the bottom. The footprints in the grass go on in
// Trail (#1018). On a phone the picture stands above the text; from 1024 px it
// lies to the right behind it, at its own proportions so nobody is cut.
export default async function HomeScene({ locale, hasTasks }: { locale: Locale; hasTasks: boolean }) {
  const t = await getTranslations({ locale, namespace: "NewHomePage.scene" });
  // The word on the flag is part of the picture, so there is one per language.
  const hikers = `/img/home/vandrarna-${locale === "en" ? "en" : "sv"}`;

  return (
    <section className="relative -mt-[var(--home-header-h,75px)] flex min-h-[min(100svh,980px)] flex-col overflow-hidden lg:min-h-0">
      <HeaderHeightVar />
      {/* On wide screens the header lies over the picture, on this page only. */}
      <style>{`@media(min-width:1024px){header[data-site-header]{background:transparent;border-color:transparent}}`}</style>
      {/* Decorative: the page says everything in words. */}
      <picture>
        {/* Only the picture that shows is fetched. */}
        <source media="(min-width: 1024px)" srcSet={NOTHING} />
        <img src={`${hikers}-mobil.webp`} alt="" fetchPriority="high" className="pointer-events-none absolute inset-x-0 top-[var(--home-header-h,75px)] h-[290px] w-full select-none object-cover object-top [mask-image:linear-gradient(to_bottom,black_91%,transparent)] sm:h-[min(73vw,560px)] lg:hidden" />
      </picture>
      {/* Its right edge is the window's, and it's never wider than what keeps the
          flag and the hikers clear of the text column (they start about a third in). The
          wrapper has the exact size, so nothing is worked out from the picture.
          The picture has sky enough for most windows; where it ends, the sky goes on.
          The light at the top keeps the menu readable. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-[min((100vw-604px)*1.5,(50vw-44px)*1.5,(min(100svh,980px)-192px)*1.95)] flex-col justify-end overflow-hidden pb-[142px] [mask-image:linear-gradient(to_right,transparent,black_34%)] lg:flex xl:pb-[84px] [@media(min-width:2200px)]:w-[1700px] [@media(min-width:2200px)]:pb-[64px]"
      >
        {/* The colours of the picture's own top edge, from left to right. */}
        <div className="absolute inset-x-0 top-0 h-1/2 bg-[linear-gradient(to_right,#FBFCFF_0%,#EFF6FF_10%,#E1EEFF_20%,#CEE5FE_25%,#AED4FE_30%,#79B6FD_38%,#6AAEFD_50%,#69AEFD_65%,#74B2FC_80%,#7DB6FC_100%)]" />
        {/* The grass goes on under the see-through edge below. */}
        <div className="absolute inset-x-0 bottom-0 h-[150px] bg-[linear-gradient(to_right,#F8F8F0_10%,#D9E0B9_25%,#7C961A_40%,#67840D_60%,#618010_80%,#5C7D15_98%)]" />
        <picture>
          <source media="(max-width: 1023px)" srcSet={NOTHING} />
          <img src={`${hikers}.webp`} alt="" fetchPriority="high" className="relative aspect-[2200/1761] w-full max-w-none shrink-0 select-none [mask-image:linear-gradient(to_bottom,transparent,black_14%)]" />
        </picture>
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-white/50 to-transparent" />
      </div>

      <div className="relative mx-auto flex w-full max-w-7xl [@media(min-width:2200px)]:max-w-[2300px] flex-1 flex-col justify-center px-5 pb-9 pt-[calc(var(--home-header-h,75px)+280px)] sm:px-6 sm:pt-[calc(var(--home-header-h,75px)+min(73vw,560px))] lg:pb-7 lg:justify-start lg:pt-[calc(var(--home-header-h,75px)+clamp(12px,(100svh-790px)*0.2,40px))]">
        <div className="flex max-w-[560px] flex-col gap-6 lg:gap-5 lg:max-w-[570px] xl:max-w-[650px] [@media(min-width:2200px)]:[zoom:1.3]">
          <h1 className={`${newHomeDisplayFont.className} text-[clamp(34px,10.6vw,44px)] font-extrabold leading-[0.98] tracking-tight sm:text-[60px] xl:text-[70px] xl:[@media(min-height:950px)]:text-[78px]`}>
            {t("heading")} <span className="block text-action">{t("headingHighlight")}</span>
          </h1>
          <p className="-mt-1 text-balance text-lg font-medium leading-snug text-[#1F2622] sm:text-xl xl:text-[22px]">{t("subline")} <strong className="mt-2 block font-bold">{t("motto")}</strong></p>
          <HomeDreamBox />
          <div className="-mt-1 flex flex-wrap gap-3">
            {/* No first task anywhere: the projects looking for people instead. */}
            {hasTasks ? (
              <a href="#uppgifter" className={second}><HandHeart className="h-5 w-5 text-seagrass" aria-hidden /> {t("help")}</a>
            ) : (
              <Link href="/projects" className={second}><HandHeart className="h-5 w-5 text-seagrass" aria-hidden /> {t("help")}</Link>
            )}
            <a href="#organisationer" className={second}><Building2 className="h-5 w-5 text-navy" aria-hidden /> {t("organisation")}</a>
          </div>
        </div>
      </div>

      {/* The dark, see-through edge along the bottom of the picture (Niklas,
          2026-12-23: better than four blocks of colour). */}
      <nav aria-label={t("valuesLabel")} className="relative bg-[#16241B] text-white lg:bg-[#16241B]/90">
        <ul className="mx-auto grid max-w-7xl [@media(min-width:2200px)]:max-w-[1769px] [@media(min-width:2200px)]:[zoom:1.3] grid-cols-2 px-2 py-2 sm:px-3 lg:grid-cols-4 lg:divide-x lg:divide-white/25 lg:py-4">
          {VALUE_KEYS.map((key) => {
            const v = VALUES[key];
            return (
              <li key={key}>
                <a href={`#${v.id}`} className="group flex h-full items-start gap-3 px-3 py-3 focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-4 focus-visible:outline-white lg:px-5 lg:py-1">
                  <v.icon className="mt-0.5 h-8 w-8 shrink-0" style={{ color: v.light }} aria-hidden />
                  <span>
                    <span className={`${newHomeDisplayFont.className} block text-xl font-bold leading-tight group-hover:underline group-hover:underline-offset-4`}>{t(`values.${key}.title`)}</span>
                    <span className="mt-1 hidden text-[15px] leading-snug text-white/90 sm:block">{t(`values.${key}.body`)}</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </section>
  );
}
