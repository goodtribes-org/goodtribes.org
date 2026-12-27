import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { ArrowRight, HandHeart, Store } from "lucide-react";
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

/** Establish: the footprints part for the two ways a project can go on, and
 *  meet again at what they share. */
export default async function Roads({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "NewHomePage.establish" });
  return (
    <div data-trail className="relative">
      <svg viewBox="0 0 1160 130" className="hidden h-auto w-full overflow-visible lg:block" aria-hidden>
        <Walk curve={[[545, 0], [470, 60], [290, 10], [270, 126]]} colors={[ORANGE, BLUE]} from={12} />
        <Walk curve={[[615, 0], [690, 60], [870, 10], [890, 126]]} colors={[GREEN]} from={12} />
      </svg>
      <svg viewBox="0 0 300 50" className="mx-auto block h-[50px] w-[300px] lg:hidden" aria-hidden>
        <Walk curve={[[150, 0], [150, 16], [150, 32], [150, 50]]} colors={[ORANGE, BLUE, GREEN]} from={12} scale={0.6} />
      </svg>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-16">
        {WAYS.map((w) => (
          <Link key={w.key} href="/how-it-works#establish" className="group relative flex flex-col rounded-[22px] bg-white p-5 shadow-[0_4px_18px_rgba(27,31,29,.12)] transition-[transform,box-shadow] hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(27,31,29,.2)] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#1B1F1D] motion-reduce:transition-none sm:p-8">
            <span className="flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white sm:h-16 sm:w-16" style={{ background: w.bg }}><w.icon className="h-6 w-6 sm:h-8 sm:w-8" aria-hidden /></span>
              <span className={`${display} text-2xl font-extrabold leading-tight sm:text-[34px]`}>{t(`${w.key}.title`)}</span>
              <ArrowRight className="ml-auto h-7 w-7 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden />
            </span>
            <span className="mt-3 block divide-y divide-[#DADDD8] text-[17px] font-medium sm:mt-5 sm:text-lg">
              {(["one", "two", "three"] as const).map((n) => <span key={n} className="block py-1.5 sm:py-2.5">{t(`${w.key}.${n}`)}</span>)}
            </span>
          </Link>
        ))}
      </div>
      <svg viewBox="0 0 1160 130" className="hidden h-auto w-full overflow-visible lg:block" aria-hidden>
        <Walk curve={[[270, 6], [290, 110], [470, 60], [540, 122]]} colors={[ORANGE, BLUE]} from={34} />
        <Walk curve={[[890, 6], [870, 110], [690, 60], [620, 122]]} colors={[GREEN]} from={34} />
      </svg>
      <div className="relative mx-auto mt-6 max-w-[720px] rounded-[22px] bg-[#0F6146] px-6 py-5 text-center text-white lg:mt-0">
        <p className={`${display} text-2xl font-extrabold`}>{t("sameJourney")}</p>
        <p className="mt-1 text-lg leading-snug">{t("both")}</p>
      </div>
    </div>
  );
}
