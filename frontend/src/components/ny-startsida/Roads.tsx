import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { ArrowRight, Coins, HandHeart, Store } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "./fonts";
import { stepsAlong, type Curve } from "./trailSteps";

const display = newHomeDisplayFont.className;
const [ORANGE, BLUE, GREEN] = ["#FF6500", "#12486C", "#0A7A0A"];
const WAYS = [
  { key: "company", icon: Store, bg: BLUE },
  { key: "nonprofit", icon: HandHeart, bg: GREEN },
] as const;

function Walk({ curve, colors, from, scale = 0.85 }: { curve: Curve; colors: string[]; from: number; scale?: number }) {
  return colors.map((color, w) => {
    const steps = stepsAlong(curve, { walker: w, walkers: colors.length, scale });
    return <g key={color} fill={color}>{steps.map((s, i) => { const a = Math.round(from + (i * 10) / steps.length); return <use key={i} href="#gt-fotspar" transform={s} style={{ animationRange: `cover ${a}% cover ${a + 3}%` }} />; })}</g>;
  });
}

/** From the company to the nonprofit way: some of what is earned goes on there
 *  (Niklas, 2027-01-01). Between the two, sideways or, on a phone, down. */
function MoneyArrow({ label }: { label: string }) {
  return (
    <div className="relative flex items-center justify-center gap-3 py-3 pr-12 lg:flex-col lg:gap-2 lg:p-0">
      <p className={`${display} order-2 flex items-center gap-2 text-balance text-lg font-extrabold leading-tight lg:order-1 lg:flex-col lg:text-center lg:text-xl`}>
        <Coins className="h-7 w-7 shrink-0 lg:h-9 lg:w-9" aria-hidden /> {label}
      </p>
      <svg viewBox="0 0 150 44" className="order-2 hidden w-full lg:block" aria-hidden><path d="M4 15H108V3L146 22 108 41V29H4Z" fill="#1B1F1D" /></svg>
      <svg viewBox="0 0 44 72" className="order-1 h-[72px] w-11 shrink-0 lg:hidden" aria-hidden><path d="M15 2V38H3L22 70 41 38H29V2Z" fill="#1B1F1D" /></svg>
    </div>
  );
}

/** Establish: the footprints part for the two ways a project can go on, one
 *  of three to the company and two to the nonprofit, and meet again at what
 *  they share. On a phone the two walk past the company card. */
export default async function Roads({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "NewHomePage.establish" });
  const [company, nonprofit] = WAYS.map((w) => (
    <Link key={w.key} href="/how-it-works#establish" className={`group relative flex flex-col rounded-[22px] bg-white p-5 shadow-[0_4px_18px_rgba(27,31,29,.12)] transition-[transform,box-shadow] hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(27,31,29,.2)] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#1B1F1D] motion-reduce:transition-none sm:p-8 ${w.key === "company" ? "mr-12 lg:mr-0" : ""}`}>
      <span className="flex items-center gap-3 sm:gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white sm:h-16 sm:w-16" style={{ background: w.bg }}><w.icon className="h-6 w-6 sm:h-8 sm:w-8" aria-hidden /></span>
        <span className={`${display} text-[22px] font-extrabold leading-tight sm:text-[34px] lg:text-[27px] xl:text-[34px]`}>{t(`${w.key}.title`)}</span>
        <ArrowRight className="ml-auto h-6 w-6 shrink-0 sm:h-7 sm:w-7 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden />
      </span>
      <span className="mt-3 block divide-y divide-[#DADDD8] text-[17px] font-medium sm:mt-5 sm:text-lg">
        {(["one", "two", "three"] as const).map((n) => <span key={n} className="block py-1.5 sm:py-2.5">{t(`${w.key}.${n}`)}</span>)}
      </span>
    </Link>
  ));
  return (
    <div data-trail className="relative">
      <svg viewBox="0 0 1160 130" className="hidden h-auto w-full overflow-visible lg:block" aria-hidden>
        <Walk curve={[[555, 0], [535, 70], [270, 10], [250, 126]]} colors={[BLUE]} from={12} />
        <Walk curve={[[593, 0], [630, 70], [890, 10], [910, 126]]} colors={[ORANGE, GREEN]} from={12} />
      </svg>
      <svg viewBox="0 0 300 76" className="block h-auto w-full overflow-visible sm:hidden" aria-hidden>
        <Walk curve={[[133, 0], [133, 30], [122, 40], [122, 74]]} colors={[BLUE]} from={8} scale={0.6} />
        <Walk curve={[[160, 0], [160, 62], [279, 8], [279, 74]]} colors={[ORANGE, GREEN]} from={8} scale={0.6} />
      </svg>
      <svg viewBox="0 0 650 90" className="hidden h-auto w-full overflow-visible sm:block lg:hidden" aria-hidden>
        <Walk curve={[[307, 0], [307, 40], [270, 40], [270, 88]]} colors={[BLUE]} from={8} scale={0.6} />
        <Walk curve={[[334, 0], [334, 84], [630, 0], [630, 88]]} colors={[ORANGE, GREEN]} from={8} scale={0.6} />
      </svg>
      <div className="relative">
        <svg className="absolute right-0 top-0 h-[calc(100%-80px)] w-10 overflow-hidden lg:hidden" aria-hidden>
          <Walk curve={[[20, 0], [20, 200], [20, 400], [20, 700]]} colors={[ORANGE, GREEN]} from={14} scale={0.6} />
        </svg>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_150px_minmax(0,1fr)] lg:gap-5">
          {company}
          <MoneyArrow label={t("money")} />
          {nonprofit}
        </div>
      </div>
      <svg viewBox="0 0 1160 130" className="hidden h-auto w-full overflow-visible lg:block" aria-hidden>
        <Walk curve={[[250, 6], [270, 120], [535, 50], [555, 122]]} colors={[BLUE]} from={34} />
        <Walk curve={[[910, 6], [890, 120], [630, 50], [593, 122]]} colors={[ORANGE, GREEN]} from={34} />
      </svg>
      <div className="relative mx-auto mt-6 max-w-[720px] rounded-[22px] bg-[#0F6146] px-6 py-5 text-center text-white lg:mt-0">
        <p className={`${display} text-2xl font-extrabold`}>{t("sameJourney")}</p>
        <p className="mt-1 text-lg leading-snug">{t("both")}</p>
      </div>
    </div>
  );
}
