"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowUp, HandHeart, Lightbulb } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import HomeDreamBox from "./HomeDreamBox";

// Two ways in, side by side (Niklas, 2026-12-31): most people who could help
// never have an idea of their own, so helping comes first and is open from the
// start. Both ways stay in the page, one on top of the other, so nothing jumps
// when you switch and what you wrote is still there.
const DREAM_HASH = "#home-dream";
const CHIP = "inline-flex min-h-10 items-center rounded-full border border-[#B9C6BE] bg-white/90 px-3.5 text-[15px] font-semibold text-[#1B1F1D] transition-colors hover:border-action hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D]";

export default function HomeWays() {
  const t = useTranslations("NewHomePage.scene.ways");
  const router = useRouter();
  const [way, setWay] = useState<"help" | "dream">("help");
  const [q, setQ] = useState("");

  // Links further down the page lead to the dream box (#home-dream).
  useEffect(() => {
    const open = () => { if (window.location.hash === DREAM_HASH) setWay("dream"); };
    const click = (e: MouseEvent) => { if ((e.target as Element | null)?.closest?.(`a[href="${DREAM_HASH}"]`)) setWay("dream"); };
    open();
    window.addEventListener("hashchange", open);
    document.addEventListener("click", click);
    return () => {
      window.removeEventListener("hashchange", open);
      document.removeEventListener("click", click);
    };
  }, []);

  function search(e: React.FormEvent) {
    e.preventDefault();
    const word = q.trim();
    router.push(word ? `/forverkliga?q=${encodeURIComponent(word)}` : "/forverkliga");
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={t("label")} className="grid grid-cols-2 gap-1 rounded-full border border-[#C9D3CD] bg-white/90 p-1 sm:w-fit">
        {([["help", HandHeart], ["dream", Lightbulb]] as const).map(([key, Icon]) => (
          <button
            key={key}
            type="button"
            aria-pressed={way === key}
            onClick={() => setWay(key)}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-2 text-[15px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D] sm:px-5 sm:text-base ${way === key ? "bg-action text-white" : "text-[#1B1F1D] hover:bg-[#E8EFEA]"}`}
          >
            <Icon className="hidden h-5 w-5 shrink-0 sm:block" aria-hidden />{t(key)}
          </button>
        ))}
      </div>
      <div className="grid">
        <div className={`col-start-1 row-start-1 flex min-w-0 flex-col gap-3 ${way === "help" ? "" : "invisible"}`}>
          <form onSubmit={search} role="search" className="flex items-end gap-3 rounded-[22px] border border-[#C9D3CD] bg-white p-3 shadow-[0_4px_20px_rgba(27,31,29,0.08)] transition-[border-color,box-shadow] focus-within:border-[#6B756F] focus-within:shadow-[0_6px_28px_rgba(27,31,29,0.16)] hover:border-[#A9B5AE]">
            <div className="min-w-0 flex-1 px-2 pt-1">
              <label htmlFor="home-help" className="block text-lg font-semibold leading-7 text-[#1B1F1D]">{t("question")}</label>
              <input id="home-help" value={q} maxLength={100} enterKeyHint="search" onChange={(e) => setQ(e.target.value)} placeholder={t("example")} className="block h-7 w-full bg-transparent text-lg leading-7 text-[#1B1F1D] outline-none placeholder:text-[#5B6460]" />
            </div>
            <button type="submit" title={t("search")} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-action text-white transition-colors hover:bg-action/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D]">
              <span className="sr-only">{t("search")}</span><ArrowUp className="h-5 w-5" strokeWidth={2.25} aria-hidden />
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            <Link href="/forverkliga?time=quarter" className={CHIP}>{t("quarter")}</Link>
            <Link href="/forverkliga?place=remote" className={CHIP}>{t("remote")}</Link>
            <Link href="/forverkliga" className={CHIP}>{t("all")}</Link>
          </div>
        </div>
        <div className={`col-start-1 row-start-1 flex min-w-0 flex-col gap-3 ${way === "dream" ? "" : "invisible"}`}>
          <HomeDreamBox />
          <div className="flex flex-wrap gap-2">
            <Link href="/projects?behov=open" className={CHIP}>{t("openDreams")}</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
