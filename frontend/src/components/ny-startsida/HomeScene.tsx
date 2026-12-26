import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { Timer } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "./fonts";
import HomeDreamBox from "./HomeDreamBox";
import HeaderHeightVar from "./HeaderHeightVar";
import { VALUES, VALUE_KEYS } from "./values";

const second = "inline-flex items-center justify-center gap-2 self-start rounded-full border border-[#C9D3CD] bg-white px-5 py-2.5 text-base font-semibold text-[#1B1F1D] transition-colors hover:border-action hover:text-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D]";

// The start page's top (#939, Niklas's pictures and sketch, 2026-12-23): the
// hill with the four hikers and the phases' signposts, the promise and the
// dream box on the left, and the four values on a dark edge along the bottom.
// On a phone the picture stands above the text; from 1024 px it lies to the
// right behind it, at its own proportions so no signpost is cut, with a
// blurred stretch of the same lake filling the rest of the window.
export default async function HomeScene({ locale, tasks }: { locale: Locale; tasks: "quarter" | "any" | "none" }) {
  const t = await getTranslations({ locale, namespace: "NewHomePage.scene" });
  // The signposts are part of the picture, so there is one per language.
  const hill = `/img/home/kullen-${locale === "en" ? "en" : "sv"}.webp`;

  return (
    <section className="relative -mt-[var(--home-header-h,75px)] flex min-h-[min(100svh,980px)] flex-col overflow-hidden">
      <HeaderHeightVar />
      {/* On wide screens the header lies over the picture, on this page only. */}
      <style>{`@media(min-width:1024px){header[data-site-header]{background:transparent;border-color:transparent}}`}</style>
      {/* Decorative: the page says everything in words. */}
      <img src={hill} alt="" fetchPriority="high" className="pointer-events-none absolute inset-x-0 top-[var(--home-header-h,75px)] h-[310px] w-full select-none object-cover object-[79%_50%] [mask-image:linear-gradient(to_bottom,black_82%,transparent)] sm:h-[480px] lg:hidden" />
      <img src="/img/home/kullen-sjo.webp" alt="" className="pointer-events-none absolute inset-y-0 left-0 hidden h-full w-full select-none object-cover lg:block" />
      {/* Always whole: its right edge is the window's, and it's never wider than
          what keeps its first signpost (35 % in) clear of the text column. The
          wrapper has the exact size, so nothing is worked out from the picture.
          --edge is the dark edge's height: the picture is lifted just enough
          for the lowest signpost to stand above it. */}
      <div
        aria-hidden
        className="pointer-events-none absolute right-0 hidden aspect-[1669/942] [--edge:156px] [mask-image:linear-gradient(to_bottom,transparent,black_9%,black_90%,transparent)] lg:block xl:[--edge:132px]"
        style={{
          ["--w" as string]: "min((100vw - 590px) * 1.54, (50vw + 50px) * 1.54, (min(100svh, 980px) - 170px) * 2.044)",
          width: "var(--w)",
          bottom: "max(0px, var(--edge) - var(--w) * 0.075)",
        }}
      >
        <img src={hill} alt="" className="h-full w-full max-w-none select-none [mask-image:linear-gradient(to_right,transparent_2%,black_30%)]" />
      </div>
      <div aria-hidden className="absolute inset-0 hidden bg-gradient-to-r lg:block lg:from-white/85 lg:via-white/35 lg:to-transparent" />

      <div className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-5 pb-9 pt-[calc(var(--home-header-h,75px)+306px)] sm:px-6 sm:pt-[calc(var(--home-header-h,75px)+480px)] lg:pb-10 lg:justify-start lg:pt-[calc(var(--home-header-h,75px)+clamp(20px,(100svh-790px)*0.55,130px))]">
        <div className="flex max-w-[560px] flex-col gap-6">
          <h1 className={`${newHomeDisplayFont.className} text-[44px] font-extrabold leading-[0.98] tracking-tight sm:text-[64px] lg:text-[76px]`}>
            {t("heading")} <span className="block text-action">{t("headingHighlight")}</span>
          </h1>
          <p className="-mt-1 text-xl font-medium text-[#1F2622] sm:text-2xl">{t("subline")}</p>
          <HomeDreamBox />
          {/* No first task anywhere: the projects looking for people instead. */}
          {tasks === "none" ? (
            <Link href="/projects" className={second}>{t("helpInstead")}</Link>
          ) : (
            <a href="#uppgifter" className={second}>
              <Timer className="h-5 w-5 text-action" aria-hidden /> {t(tasks === "quarter" ? "noDream" : "noDreamTask")}
            </a>
          )}
        </div>
      </div>

      {/* The dark, see-through edge along the bottom of the picture (Niklas,
          2026-12-23: better than four blocks of colour). */}
      <nav aria-label={t("valuesLabel")} className="relative bg-[#16241B] text-white lg:bg-[#16241B]/70 lg:backdrop-blur-sm">
        <ul className="mx-auto grid max-w-7xl grid-cols-2 px-2 py-2 sm:px-3 lg:grid-cols-4 lg:divide-x lg:divide-white/25 lg:py-4">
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
