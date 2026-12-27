"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Pause, Play } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { SDG_COLORS, sdgIconPath } from "@/lib/sdg";
import { newHomeDisplayFont } from "./fonts";
import type { StartProject } from "./startPageData";

const display = newHomeDisplayFont.className;
const SHOWN = 6;
// Which square changes next, so that two neighbours never do in a row.
const ORDER = [0, 4, 2, 3, 1, 5];

// A wide picture is most likely a logotype: show all of it.
const fit = (img: HTMLImageElement | null) => { if (img?.naturalWidth && img.naturalWidth > img.naturalHeight * 1.9) img.style.objectFit = "contain"; };

function Face({ project: p }: { project: StartProject }) {
  const t = useTranslations("NewHomePage.tiles");
  const tStep = useTranslations("ProjectPhaseChecklist");
  const seeks = p.skills.length > 0 ? t("seeks", { skills: p.skills.join(", ") }) : p.openTasks > 0 ? t("openTasks", { count: p.openTasks }) : null;
  return (
    <span className="absolute inset-0 flex flex-col overflow-hidden rounded-[20px] bg-white">
      <span className="relative block h-[40%] w-full shrink-0" style={{ background: p.image ? undefined : `color-mix(in oklab, ${(p.sdg && SDG_COLORS[p.sdg]) || "#12486c"} 18%, white)` }}>
        {p.image
          ? <img ref={fit} onLoad={(e) => fit(e.currentTarget)} src={p.image} alt="" loading="lazy" className="h-full w-full object-cover" />
          : p.sdg && <img src={sdgIconPath(p.sdg)} alt="" loading="lazy" className="absolute left-1/2 top-1/2 w-14 -translate-x-1/2 -translate-y-1/2 rounded-lg" />}
      </span>
      <span className="flex min-h-0 flex-1 flex-col p-3 sm:p-4">
        <span lang={p.lang} className={`${display} line-clamp-2 hyphens-auto break-words text-[18px] font-bold leading-tight group-hover:text-navy sm:text-[20px]`}>{p.title}</span>
        {p.summary && <span lang={p.lang} className={`mt-1 text-[14px] leading-snug text-[#4A514D] max-[359px]:hidden sm:text-[15px] ${p.people.length > 0 && seeks ? "line-clamp-1" : "line-clamp-2"}`}>{p.summary}</span>}
        {p.stepKey && <span className="mt-2 hidden text-[15px] font-semibold leading-snug text-navy sm:line-clamp-2">{t("nextStep", { step: tStep(p.stepKey as Parameters<typeof tStep>[0]) })}</span>}
        <span className="mt-auto block pt-2 text-[14px] leading-tight sm:text-[15px]">
          {p.people.length > 0 && <span className="mb-1 flex">{p.people.map((x) => <img key={x.image} src={x.image} alt="" loading="lazy" className="-mr-2 h-9 w-9 rounded-full border-2 border-white object-cover sm:h-10 sm:w-10" />)}</span>}
          {p.people.length > 0 && p.people.length === p.count
            ? t("people", { names: p.people.map((x) => x.name).join(", ") })
            : p.count > 1 && t("cocreators", { count: p.count })}
        </span>
        {seeks && <span className="mt-2 line-clamp-2 self-start rounded-[14px] bg-[#E3EEF6] px-3 py-1 text-[13px] font-bold leading-tight text-navy sm:text-[14px]">{seeks}</span>}
      </span>
    </span>
  );
}

/** Six real projects; with more than six, one square at a time changes to the
 *  next. It rests out of view, under the pointer, with focus inside, when
 *  paused and with less motion asked for. */
export default function Tiles({ projects }: { projects: StartProject[] }) {
  const t = useTranslations("NewHomePage.tiles");
  const [slots, setSlots] = useState(() => projects.slice(0, SHOWN).map((_, i) => ({ now: i, before: null as number | null })));
  const [paused, setPaused] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const hold = useRef(false);
  const turn = useRef({ slot: 0, next: SHOWN });
  const more = projects.length > SHOWN;

  useEffect(() => {
    if (paused || !more || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let seen = false;
    const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { threshold: 0.35 });
    watch.observe(box.current!);
    const timer = setInterval(() => {
      if (!seen || hold.current || document.hidden) return;
      const { slot, next } = turn.current;
      const swap = () => {
        if (hold.current) return;
        setSlots((s) => s.map((x, i) => (i === ORDER[slot] ? { now: next, before: x.now } : x)));
        turn.current = { slot: (slot + 1) % SHOWN, next: (next + 1) % projects.length };
      };
      // The picture first, so a square never turns empty.
      const src = projects[next].image;
      if (!src) return swap();
      const img = new Image();
      img.onload = swap;
      img.onerror = () => { turn.current = { slot, next: (next + 1) % projects.length }; };
      img.src = src;
    }, 3500);
    return () => { clearInterval(timer); watch.disconnect(); };
  }, [paused, more, projects]);

  return (
    <div ref={box} className="flex flex-1 flex-col" onPointerEnter={() => { hold.current = true; }} onPointerLeave={() => { hold.current = false; }} onFocus={() => { hold.current = true; }} onBlur={() => { hold.current = false; }}>
      <style>{`@keyframes gt-tile{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}.gt-tile{animation:gt-tile .8s cubic-bezier(.2,.8,.2,1)}@media(prefers-reduced-motion:reduce){.gt-tile{animation:none}}`}</style>
      <ul className="grid flex-1 auto-rows-[290px] grid-cols-2 gap-3 sm:auto-rows-[minmax(400px,1fr)] sm:grid-cols-3 sm:gap-5">
        {slots.map(({ now, before }, i) => (
          <li key={i} className={`relative ${i > 3 ? "hidden sm:block" : ""}`}>
            {before !== null && <span aria-hidden className="absolute inset-0"><Face project={projects[before]} /></span>}
            <Link key={now} href={`/projects/${projects[now].slug}`} className={`group absolute inset-0 block rounded-[20px] shadow-[0_2px_14px_rgba(27,31,29,.10)] outline-[#1B1F1D] transition-shadow hover:shadow-[0_8px_26px_rgba(27,31,29,.18)] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 ${before !== null ? "gt-tile" : ""}`}>
              <Face project={projects[now]} />
            </Link>
          </li>
        ))}
      </ul>
      {more && (
        <button type="button" onClick={() => setPaused(!paused)} className="mt-2 inline-flex items-center gap-2 self-end rounded-full px-3 py-1.5 text-[15px] font-semibold text-[#4A514D] hover:bg-black/5 focus-visible:outline focus-visible:outline-2 motion-reduce:hidden">
          {paused ? <Play className="h-4 w-4" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />}{paused ? t("resume") : t("pause")}
        </button>
      )}
    </div>
  );
}
