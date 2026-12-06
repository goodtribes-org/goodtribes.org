"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import type { Slide } from "@/lib/projectPresentation";

// Full screen over everything (above the spotlight tour's z-[9999]). Arrow
// keys, space and clicks move between slides; Esc goes back to the project.
export default function PresentationView({ slides, backHref }: { slides: Slide[]; backHref: string }) {
  const t = useTranslations("ProjectPresentation");
  const router = useRouter();
  const [i, setI] = useState(0);
  const next = useCallback(() => setI((x) => Math.min(x + 1, slides.length - 1)), [slides.length]);
  const prev = useCallback(() => setI((x) => Math.max(x - 1, 0)), []);
  const close = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    router.push(backHref);
  }, [router, backHref]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); prev(); }
      else if (e.key === "Home") setI(0);
      else if (e.key === "End") setI(slides.length - 1);
      else if (e.key === "Escape" && !document.fullscreenElement) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, close, slides.length]);

  const s = slides[i];
  return (
    <div className="fixed inset-0 z-[10000] flex flex-col bg-[#1D2624] text-white" role="dialog" aria-modal="true" aria-label={t("label")}>
      <div className="flex items-center gap-3 px-6 pt-5 text-sm text-white/60">
        <span>{t("label")}</span>
        <button onClick={() => void document.documentElement.requestFullscreen?.()} className="ml-auto inline-flex items-center gap-1 hover:text-white" title={t("fullscreen")}>
          <Maximize2 size={16} /> <span className="hidden sm:inline">{t("fullscreen")}</span>
        </button>
        <button onClick={close} className="inline-flex items-center gap-1 hover:text-white" title={t("close")}>
          <X size={18} /> <span className="hidden sm:inline">{t("close")}</span>
        </button>
      </div>

      <div className="flex flex-1 cursor-pointer items-center justify-center px-8 sm:px-16" onClick={next}>
        <div key={s.key} className="w-full max-w-[1000px]">
          <p className="m-0 text-lg font-bold text-[#F6A27E] sm:text-xl">{s.kicker}</p>
          <h1 className="m-0 mt-3 text-3xl font-bold leading-tight sm:text-5xl">{s.title}</h1>
          {s.steps && (
            <ol className="m-0 mt-8 grid list-none gap-3 p-0 sm:grid-flow-col sm:auto-cols-fr">
              {s.steps.map((st, n) => (
                <li key={st.label} className="relative rounded-2xl bg-white/10 p-4">
                  <p className="m-0 text-xs font-bold uppercase tracking-wider text-[#F6A27E]">{n + 1}. {st.label}</p>
                  <p className="m-0 mt-2 text-base leading-snug text-white/90">{st.text}</p>
                </li>
              ))}
            </ol>
          )}
          {s.figures && (
            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              {s.figures.map((f) => (
                <div key={f.text}>
                  <p className="m-0 text-4xl font-bold text-[#9AD3A0] sm:text-5xl">{f.value}</p>
                  <p className="m-0 mt-1 text-lg text-white/85">{f.text}</p>
                  {f.note && <p className="m-0 mt-0.5 text-sm text-white/50">{f.note}</p>}
                </div>
              ))}
            </div>
          )}
          {s.list && (
            <ul className="m-0 mt-8 list-none space-y-2 p-0 text-xl text-white/90 sm:text-2xl">
              {s.list.map((x) => <li key={x}>• {x}</li>)}
            </ul>
          )}
          {s.body && <p className="m-0 mt-6 text-lg leading-snug text-white/75 sm:text-2xl">{s.body}</p>}
        </div>
      </div>

      <div className="flex items-center justify-center gap-5 pb-6 text-sm text-white/60">
        <button onClick={prev} disabled={i === 0} aria-label={t("previous")} className="disabled:opacity-30 hover:text-white"><ChevronLeft /></button>
        <span>{i + 1} / {slides.length}</span>
        <button onClick={next} disabled={i === slides.length - 1} aria-label={t("next")} className="disabled:opacity-30 hover:text-white"><ChevronRight /></button>
      </div>
    </div>
  );
}
