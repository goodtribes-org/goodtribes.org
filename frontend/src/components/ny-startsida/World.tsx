"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "./fonts";
import { stepsAlong, type Curve } from "./trailSteps";
import { REGIONS, REGION_KEYS, type Place, type Region } from "./worldPlaces";

const LINK = "font-bold underline underline-offset-4 hover:text-action focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D]";

/** Where GoodTribes is, and where nobody is yet. Each point can be opened. */
export default function World({ places }: { places: Partial<Record<Region, Place[]>> }) {
  const t = useTranslations("NewHomePage.world");
  const [open, setOpen] = useState<Region | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [sx, sy] = REGIONS.europe;
  const here = (open && places[open]) || [];
  const close = () => { const k = open; setOpen(null); box.current?.querySelector<HTMLButtonElement>(`[data-place="${k}"]`)?.focus(); };

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(null); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  return (
    <div ref={box} data-trail className="relative" onKeyDown={(e) => { if (e.key === "Escape" && open) close(); }}>
      <div className="relative -mx-4 aspect-[2/1] sm:mx-0">
        <img src="/img/home/varldskarta.svg" alt="" loading="lazy" className="absolute inset-0 h-full w-full" />
        <svg viewBox="0 0 800 400" className="absolute inset-0 h-full w-full" aria-hidden>
          {REGION_KEYS.slice(1).map((key) => {
            const [x, y] = REGIONS[key];
            const up = 34 + Math.abs(x - sx) * 0.13;
            const c: Curve = [[sx, sy], [sx + (x - sx) * 0.25, sy - up], [sx + (x - sx) * 0.8, Math.min(y, sy + (y - sy) * 0.25) - up * 0.4], [x, y]];
            const steps = stepsAlong(c, { walker: 0, walkers: 1, scale: 0.36 }).slice(1, -1);
            return <g key={key} fill="#FFC79B">{steps.map((s, i) => { const a = Math.round(26 + (i * 26) / steps.length); return <use key={i} href="#gt-fotspar" transform={s} style={{ animationRange: `cover ${a}% cover ${a + 3}%` }} />; })}</g>;
          })}
        </svg>
        {REGION_KEYS.map((key) => {
          const [x, y] = REGIONS[key];
          const lit = !!places[key]?.length;
          return (
            <button key={key} data-place={key} type="button" aria-expanded={open === key} aria-label={`${t(`regions.${key}`)}: ${lit ? t("here") : t("first")}`} onClick={() => setOpen(open === key ? null : key)}
              className="group absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-white" style={{ left: `${x / 8}%`, top: `${y / 4}%` }}>
              <span className={`h-5 w-5 rounded-full transition-transform group-hover:scale-125 motion-reduce:transition-none sm:h-6 sm:w-6 ${lit ? "border-[3px] border-white bg-[#FF6500] shadow-[0_0_0_6px_rgba(255,101,0,.35)]" : "border-[2.5px] border-dashed border-[#FFC79B] bg-[#12384A]"}`} />
            </button>
          );
        })}
      </div>
      <div role="status">
        {open && (
          <div className="absolute inset-x-0 bottom-0 z-10 mx-auto max-w-[420px] rounded-[18px] bg-white p-5 text-[#1B1F1D] shadow-2xl">
            <button type="button" onClick={close} aria-label={t("close")} className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-[#F0F2EE] focus-visible:outline focus-visible:outline-[3px]"><X className="h-5 w-5" aria-hidden /></button>
            <p className={`${newHomeDisplayFont.className} pr-10 text-2xl font-extrabold`}>{t(`regions.${open}`)}</p>
            {here.length > 0 ? (
              <ul className="mt-2 space-y-2.5">{here.map((p) => <li key={p.href}><Link href={p.href} className={LINK}>{p.title}</Link><span className="block text-[15px] leading-snug text-[#4A514D]">{t(p.kind)}</span></li>)}</ul>
            ) : (
              <>
                <p className="mt-1 text-[17px] leading-snug">{t("nobody")}</p>
                <p className="mt-3 flex flex-wrap gap-x-6 gap-y-2"><Link href="/org/new" className={LINK}>{t("addOrganisation")}</Link><Link href="/projects/new" className={LINK}>{t("tellDream")}</Link></p>
              </>
            )}
          </div>
        )}
      </div>
      <p className="mt-4 flex flex-wrap justify-center gap-x-7 gap-y-2 text-[17px] font-semibold">
        <span className="inline-flex items-center gap-2.5"><span aria-hidden className="h-4 w-4 rounded-full border-2 border-white bg-[#FF6500]" />{t("here")}</span>
        <span className="inline-flex items-center gap-2.5"><span aria-hidden className="h-4 w-4 rounded-full border-2 border-dashed border-[#FFC79B]" />{t("first")}</span>
      </p>
    </div>
  );
}
