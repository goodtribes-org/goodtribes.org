import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { ArrowRight, Building2, HandHeart, type LucideIcon } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "./fonts";
import HomeDreamBox from "./HomeDreamBox";
import FirstTrail from "./FirstTrail";
import HeaderHeightVar from "./HeaderHeightVar";
import { VALUES, VALUE_KEYS } from "./values";

/** A way in for those who don't come with a dream of their own. */
function Way({ href, icon: Icon, bg, title, body }: { href: string; icon: LucideIcon; bg: string; title: string; body: string }) {
  const cls = "group flex items-center gap-3 rounded-[20px] bg-white p-3 pr-4 shadow-[0_4px_16px_rgba(27,31,29,.12)] transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-[0_10px_26px_rgba(27,31,29,.2)] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D] motion-reduce:transition-none";
  const inside = (
    <>
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] text-white ${bg}`}><Icon className="h-6 w-6" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className={`${newHomeDisplayFont.className} block text-lg font-bold leading-tight`}>{title}</span>
        <span className="mt-0.5 block text-[14px] leading-snug text-[#3D4540]">{body}</span>
      </span>
      <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden />
    </>
  );
  return href.startsWith("#") ? <a href={href} className={cls}>{inside}</a> : <Link href={href} className={cls}>{inside}</Link>;
}

// The smallest picture there is, for the size of window that shows the other.
const NOTHING = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

// Where things stand on the mountain from 1024 px. Everything goes from the text
// column's left edge (--col) and how wide the heading is (--head), so the signpost and
// the hikers stay clear of the words; --lift keeps orange's feet above the dream box. cqw and cqh are the picture's own size;
// --band is about how tall the values are, in front of its lower edge, and --H what is left above them.
const PLACES = `
[data-mountain]{container-type:size}
[data-mountain]>div{
  --foot:.53;--band:160px;--H:calc(100cqh - var(--band));
  --col:max(24px,50cqw - 616px);--head:425px;--sign-h:0px;--lift:calc(var(--band) + .17*var(--H));
  --sign-x:calc(var(--col) + var(--head));--sign-w:calc(var(--sign-h)*.3854);
  --land-w:max(100cqw,264cqh);--land-h:calc(var(--land-w)*.411);
  --land-x:clamp(100cqw - var(--land-w),var(--sign-x) + var(--sign-w)/2 - .425*var(--land-w),0px);
  --land-y:clamp(100cqh - var(--land-h),var(--foot)*var(--H) - .515*var(--land-h),0px);
  --hikers-x:calc(var(--sign-x) + var(--sign-w) + 6px);
}
@media(min-width:1280px){[data-mountain]>div{--head:500px;--foot:.465;--band:134px;--sign-h:calc(.43*var(--H));--lift:calc(var(--band) + .12*var(--H))}}
@media(min-width:1280px) and (min-height:950px){[data-mountain]>div{--head:552px}}
@media(min-width:1800px){[data-mountain]>div{--lift:calc(var(--band) + .04*var(--H))}}
@media(min-width:2200px){[data-mountain]>div{--band:174px;--col:calc(50cqw - 1126px);--head:716px}}
[data-land]{left:var(--land-x);top:var(--land-y);width:var(--land-w);height:var(--land-h)}
[data-sign]{left:var(--sign-x);top:calc(var(--land-y) + .52*var(--land-h) - .97*var(--sign-h));width:var(--sign-w);height:var(--sign-h)}
[data-hikers]{left:var(--hikers-x);bottom:var(--lift);width:min(100cqw - var(--hikers-x) - 20px,1.25*var(--H));aspect-ratio:1638/1001}
@media(min-width:1024px){header[data-site-header]{background:rgb(255 255 255/.7);border-color:transparent}}
`;

// The start page's top (#939; the mountain since #1060, Niklas's idea and Codex's
// pictures): they've been up on the mountain and seen the world, and now they walk
// down into it. Green goes first with the dream, red after her, blue enjoys his coffee
// and orange waves you along. The dream is what you find up there, so its board points
// nowhere; the other five phases point the way they walk. No path: they make their own.
// The picture is in layers, so the signpost and the hikers can stand right in every
// window. On a phone it's one picture above the text, without the signpost. The
// footprints go on in Trail (#1018).
export default async function HomeScene({ locale, hasTasks }: { locale: Locale; hasTasks: boolean }) {
  const t = await getTranslations({ locale, namespace: "NewHomePage.scene" });
  // The words on the flag and the signpost are part of the pictures.
  const lang = locale === "en" ? "en" : "sv";

  return (
    <section className="relative -mt-[var(--home-header-h,var(--header-h))] flex min-h-[min(100svh,980px)] flex-col overflow-hidden lg:min-h-0">
      <HeaderHeightVar />
      <style>{PLACES}</style>
      <div data-mountain aria-hidden className="pointer-events-none absolute inset-0 hidden select-none overflow-hidden lg:block">
        <div>
          <picture>
            <source media="(max-width: 1023px)" srcSet={NOTHING} />
            <img data-land src="/img/home/berget-1920.webp" srcSet="/img/home/berget-1920.webp 1920w, /img/home/berget.webp 3360w" sizes="max(100vw, 1600px)" alt="" fetchPriority="high" className="absolute max-w-none" />
          </picture>
          {/* Light behind the words, not a white field. The menu has its own white, see-through ground (PLACES). */}
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgb(252_252_251/.74)_0%,rgb(252_252_251/.62)_calc(var(--sign-x)-90px),transparent_calc(var(--sign-x)+60px))]" />
          <picture>
            <source media="(max-width: 1279px)" srcSet={NOTHING} />
            <img data-sign src={`/img/home/vagvisare-${lang}.webp`} alt="" className="absolute max-w-none" />
          </picture>
          <picture>
            <source media="(max-width: 1023px)" srcSet={NOTHING} />
            <img data-hikers src={`/img/home/vandrarna-berget-${lang}.webp`} alt="" fetchPriority="high" className="absolute max-w-none" />
          </picture>
        </div>
      </div>
      <FirstTrail />
      <div className="relative flex flex-1 flex-col">
      {/* Decorative: the page says everything in words. */}
      <picture>
        {/* Only the pictures that show are fetched. */}
        <source media="(min-width: 1024px)" srcSet={NOTHING} />
        <img src={`/img/home/berget-mobil-${lang}.webp`} alt="" fetchPriority="high" className="pointer-events-none absolute inset-x-0 top-[var(--home-header-h,var(--header-h))] h-[78.3vw] w-full select-none object-cover object-[50%_70%] [mask-image:linear-gradient(to_bottom,black_91%,transparent)] sm:h-[min(73vw,560px)] lg:hidden" />
      </picture>
      <div className="relative mx-auto flex w-full max-w-7xl [@media(min-width:2200px)]:max-w-[2300px] flex-1 flex-col justify-center px-5 pb-9 pt-[calc(var(--home-header-h,var(--header-h))+78.3vw+2px)] sm:px-6 sm:pt-[calc(var(--home-header-h,var(--header-h))+min(73vw,560px))] lg:pb-7 lg:justify-start lg:pt-[calc(var(--home-header-h,var(--header-h))+clamp(12px,(100svh-790px)*0.2,40px))]">
        <div data-words className="flex max-w-[560px] flex-col gap-6 lg:gap-5 lg:max-w-[570px] xl:max-w-[650px] [@media(min-width:2200px)]:[zoom:1.3]">
          <h1 className={`${newHomeDisplayFont.className} text-[clamp(34px,10.6vw,44px)] font-extrabold leading-[0.98] tracking-tight sm:text-[60px] lg:max-w-[425px] xl:max-w-[490px] xl:text-[70px] xl:[@media(min-height:950px)]:text-[78px]`}>
            <span className="block text-balance">{t("heading")} </span><span className="block text-action">{t("headingHighlight")}</span>
          </h1>
          <p className="-mt-1 text-balance lg:max-w-[425px] xl:max-w-[490px] text-lg font-medium leading-snug text-[#1F2622] sm:text-xl xl:text-[22px]">{t("subline")} <strong className="mt-2 block font-bold">{t("motto")}</strong></p>
          <HomeDreamBox />
          <p className="-mt-2 text-balance text-center text-[15px] font-medium text-[#1F2622] lg:-mt-1">{t("foundation")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {/* No first task anywhere: the projects looking for people instead. */}
            <Way href={hasTasks ? "#uppgifter" : "/projects"} icon={HandHeart} bg="bg-seagrass" title={t("help")} body={t("helpBody")} />
            <Way href="#organisationer" icon={Building2} bg="bg-navy" title={t("organisation")} body={t("organisationBody")} />
          </div>
        </div>
      </div>

      </div>

      {/* The values, on a dark see-through ground with the grass behind it (Niklas,
          2026-12-31). A phone has no picture there, so the ground is solid. */}
      <nav data-values aria-label={t("valuesLabel")} className="relative bg-[#16241B] text-white lg:bg-[#12200F]/55">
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
