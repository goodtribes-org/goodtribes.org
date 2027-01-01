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
 *  (Niklas, 2027-01-01). Between the two, or, where there is no room for that,
 *  out from under the one and up into the other. */
function MoneyArrow({ label }: { label: string }) {
  return (
    <div className="order-last col-span-2 lg:order-none lg:col-span-1 lg:flex lg:flex-col lg:justify-center lg:gap-2">
      <div className="relative mx-auto h-11 w-[calc(50%+14px)] rounded-b-[20px] border-x-[9px] border-b-[9px] border-[#1B1F1D] lg:hidden" aria-hidden>
        <svg viewBox="0 0 34 26" className="absolute -right-[21.5px] top-0 w-[34px]"><path d="M0 0H34V26H0Z" fill="#E6F2E4" /><path d="M17 3 33 26H1Z" fill="#1B1F1D" /></svg>
      </div>
      <p className={`${display} mt-2.5 flex items-center justify-center gap-2 text-balance text-lg font-extrabold leading-tight lg:mt-0 lg:flex-col lg:text-center lg:text-xl`}>
        <Coins className="h-7 w-7 shrink-0 lg:h-9 lg:w-9" aria-hidden /> {label}
      </p>
      <svg viewBox="0 0 150 44" className="hidden w-full lg:block" aria-hidden><path d="M4 15H108V3L146 22 108 41V29H4Z" fill="#1B1F1D" /></svg>
    </div>
  );
}

/** Establish: the footprints part for the two ways a project can go on, one
 *  of three to the company and two to the nonprofit, and meet again at what
 *  they share. */
export default async function Roads({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "NewHomePage.establish" });
  const [company, nonprofit] = WAYS.map((w) => (
    <Link key={w.key} href="/how-it-works#establish" className={`group relative flex min-w-0 flex-col rounded-[22px] bg-white p-3.5 shadow-[0_4px_18px_rgba(27,31,29,.12)] transition-[transform,box-shadow] hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(27,31,29,.2)] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#1B1F1D] motion-reduce:transition-none sm:p-6 lg:p-8`}>
      <span className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white sm:h-16 sm:w-16" style={{ background: w.bg }}><w.icon className="h-6 w-6 sm:h-8 sm:w-8" aria-hidden /></span>
        <span className={`${display} text-[18px] font-extrabold leading-tight sm:text-[27px] xl:text-[34px]`}>{t(`${w.key}.title`)}</span>
        <ArrowRight className="ml-auto hidden h-7 w-7 shrink-0 lg:block transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden />
      </span>
      <span className="mt-3 block divide-y divide-[#DADDD8] text-[15px] font-medium leading-snug sm:mt-5 sm:text-lg">
        {(["one", "two", "three"] as const).map((n) => <span key={n} className="block py-2 sm:py-2.5">{t(`${w.key}.${n}`)}</span>)}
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
        <Walk curve={[[132, 0], [132, 52], [72, 10], [72, 74]]} colors={[BLUE]} from={8} scale={0.6} />
        <Walk curve={[[159, 0], [159, 52], [228, 10], [228, 74]]} colors={[ORANGE, GREEN]} from={8} scale={0.6} />
      </svg>
      <svg viewBox="0 0 650 90" className="hidden h-auto w-full overflow-visible sm:block lg:hidden" aria-hidden>
        <Walk curve={[[307, 0], [307, 70], [160, 10], [160, 88]]} colors={[BLUE]} from={8} scale={0.6} />
        <Walk curve={[[334, 0], [334, 70], [490, 10], [490, 88]]} colors={[ORANGE, GREEN]} from={8} scale={0.6} />
      </svg>
      <div className="grid grid-cols-2 gap-x-3 lg:grid-cols-[minmax(0,1fr)_150px_minmax(0,1fr)] lg:gap-x-5">
        {company}
        <MoneyArrow label={t("money")} />
        {nonprofit}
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
