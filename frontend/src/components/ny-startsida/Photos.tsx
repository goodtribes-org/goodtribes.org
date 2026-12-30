"use client";

import { useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "./fonts";
import { stepsAlong, type Curve } from "./trailSteps";
import type { Snap } from "./album";

const display = newHomeDisplayFont.className;
const ROUND = "flex h-12 w-12 items-center justify-center rounded-full hover:bg-[#DDE2DA] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#1B1F1D]";
const CTA = "inline-flex rounded-full bg-action px-6 py-3 text-base font-bold text-white hover:bg-action-hover focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D]";

/** The photo album: one opened photo at a time, and the arrows turn the page. */
export function useAlbum(album: Snap[]): { dialog: ReactNode; open: (id: Snap["id"]) => void } {
  const t = useTranslations("NewHomePage.album");
  const ref = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0);
  const snap = album[at];
  const go = (d: number) => setAt((i) => (i + d + album.length) % album.length);
  const close = () => ref.current?.close();
  const cta = t(`${snap.id}.cta`);
  const dialog = (
    <dialog
      ref={ref}
      aria-label={t(`${snap.id}.title`)}
      onClick={(e) => { if (e.target === ref.current) close(); }}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}
      className="m-auto max-h-[94vh] w-[min(920px,calc(100vw-24px))] overflow-auto rounded-[8px] bg-white p-3 text-[#1B1F1D] shadow-2xl backdrop:bg-[#1B1F1D]/75 sm:p-5"
    >
      <div className="relative">
        <img src={snap.image} alt="" loading="lazy" className="h-[min(56vh,640px)] w-full bg-[#F0F2EE] object-cover" />
        <button type="button" onClick={close} aria-label={t("close")} className={`${ROUND} absolute right-3 top-3 bg-white`}><X className="h-6 w-6" aria-hidden /></button>
      </div>
      <div className="px-2 pb-2 pt-5">
        <div aria-live="polite">
          <p className={`${display} text-[28px] font-extrabold leading-tight sm:text-[34px]`}>{t(`${snap.id}.title`)}</p>
          <p className="mt-2 max-w-[62ch] text-lg leading-relaxed">{t(`${snap.id}.text`)}</p>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {snap.href.startsWith("#") ? <a href={snap.href} onClick={close} className={CTA}>{cta}</a> : <Link href={snap.href} className={CTA}>{cta}</Link>}
          <span className="ml-auto flex gap-2">
            <button type="button" onClick={() => go(-1)} aria-label={t("previous")} className={`${ROUND} bg-[#F0F2EE]`}><ArrowLeft className="h-6 w-6" aria-hidden /></button>
            <button type="button" onClick={() => go(1)} aria-label={t("next")} className={`${ROUND} bg-[#F0F2EE]`}><ArrowRight className="h-6 w-6" aria-hidden /></button>
          </span>
        </div>
      </div>
    </dialog>
  );
  return { dialog, open: (id) => { setAt(Math.max(0, album.findIndex((s) => s.id === id))); ref.current?.showModal(); } };
}

/** An instant photo with a strip of tape. `className` places it. */
export function Photo({ snap, onOpen, className, small = false }: { snap: Snap; onOpen: () => void; className: string; small?: boolean }) {
  const t = useTranslations("NewHomePage.album");
  return (
    <button type="button" onClick={onOpen} aria-haspopup="dialog" className={`group block cursor-zoom-in rounded-[4px] bg-white p-[3%] pb-0 text-left shadow-[0_3px_18px_rgba(27,31,29,.22)] transition-[transform,box-shadow] duration-300 hover:z-20 hover:rotate-0 hover:scale-[1.04] hover:shadow-[0_14px_40px_rgba(27,31,29,.3)] focus-visible:z-20 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#1B1F1D] motion-reduce:transition-none ${className}`}>
      <span aria-hidden className="absolute left-1/2 top-0 h-[22px] w-[74px] -translate-x-1/2 -translate-y-1/2 -rotate-2 opacity-85 sm:h-[26px] sm:w-[92px]" style={{ background: snap.tape }} />
      <img src={snap.image} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
      <span className={`${display} block hyphens-auto break-words px-1 py-2.5 text-center font-bold leading-tight ${small ? "text-[15px]" : "text-[16px] sm:text-[20px]"}`}>{t(`${snap.id}.title`)}</span>
    </button>
  );
}

function Prints({ curves, scale }: { curves: Curve[]; scale: number }) {
  const steps = curves.flatMap((c) => stepsAlong(c, { walker: 0, walkers: 1, scale }));
  return <g fill="#FF6500">{steps.map((s, i) => { const a = Math.round(18 + (i * 34) / steps.length); return <use key={i} href="#gt-fotspar" transform={s} style={{ animationRange: `cover ${a}% cover ${a + 3}%` }} />; })}</g>;
}

// Where they lie along the footprints: from a small tablet and up.
const SPOTS = [
  "left-0 top-[2%] w-[53%] -rotate-3",
  "right-[1%] top-[5%] w-[38%] rotate-3",
  "left-[4%] top-[57%] w-[38%] rotate-2",
  "right-[3%] top-[50%] w-[46%] -rotate-2",
];

/** The dream phase's photos: spread out along the first person's footprints, or in
 *  one small row (`row`) when there are dreams to look at instead. */
export default function Photos({ album, row = false }: { album: Snap[]; row?: boolean }) {
  const { dialog, open } = useAlbum(album);
  return (
    <>
    {/* A phone has them in one low row to swipe through, so the dreams come soon after (test journey 1, #1066). */}
    <ul className="-mx-5 flex snap-x scroll-px-5 gap-4 overflow-x-auto px-5 pb-5 pt-4 [scrollbar-width:none] sm:hidden">
      {album.map((snap, i) => (
        <li key={snap.id} className="flex w-[43%] shrink-0 snap-start">
          <Photo snap={snap} onOpen={() => open(snap.id)} className={`relative w-full ${i % 2 ? "rotate-2" : "-rotate-2"}`} />
        </li>
      ))}
    </ul>
    {row ? (
      <ul className="hidden grid-cols-4 gap-5 px-2 pt-4 sm:grid">
        {album.slice(0, 4).map((snap, i) => <li key={snap.id}><Photo snap={snap} small onOpen={() => open(snap.id)} className={`relative w-full ${["-rotate-2", "rotate-2", "-rotate-1", "rotate-3"][i]}`} /></li>)}
      </ul>
    ) : <div data-trail className="relative hidden aspect-[772/680] w-full sm:block">
      <svg viewBox="0 0 772 680" className="absolute inset-0 h-full w-full" aria-hidden>
        <Prints scale={0.9} curves={[[[380, 60], [440, 20], [450, 60], [500, 80]], [[600, 270], [600, 330], [500, 350], [400, 350]], [[400, 350], [250, 340], [170, 340], [170, 400]], [[330, 560], [370, 620], [400, 600], [420, 560]]]} />
      </svg>
      {SPOTS.map((spot, i) => <Photo key={album[i].id} snap={album[i]} onOpen={() => open(album[i].id)} className={`absolute ${spot}`} />)}
    </div>}
    {dialog}
    </>
  );
}
