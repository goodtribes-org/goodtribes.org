"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { History, MessageSquare, PenLine, X } from "lucide-react";
import { useWideAsideSlot } from "@/components/workspace/WorkspaceAside";
import { pageAsideMounted, setAsideClosed } from "@/components/workspace/columns";
import { DISPLAY, LIGHT } from "@/components/resan/styles";

export type DocPanel = { key: "comments" | "proposals" | "history"; count?: number; body: ReactNode };
const ICON = { comments: MessageSquare, proposals: PenLine, history: History };
const WIDE = "(min-width: 1280px)";

// A document's comments, proposals and earlier versions (#1073), by its
// heading. The one opened stands beside the text, or right here where there is
// no right column. A link to a comment (#c-…) or a proposal (#r-…) opens its own.
export default function DocTools({ panels }: { panels: DocPanel[] }) {
  const t = useTranslations("OnePlace.docs");
  const [open, setOpen] = useState<DocPanel["key"] | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const slot = useWideAsideSlot();
  const panel = useRef<HTMLElement>(null);
  const shown = panels.find((p) => p.key === open);
  const beside = !!shown && !!slot;
  useEffect(() => (beside ? pageAsideMounted() : undefined), [beside]);
  const keys = panels.map((p) => p.key).join();
  useEffect(() => {
    const go = () => {
      const id = window.location.hash.slice(1);
      const key = id.startsWith("c-") ? "comments" : id.startsWith("r-") ? "proposals" : null;
      if (!key || !keys.split(",").includes(key)) return;
      if (window.matchMedia(WIDE).matches) setAsideClosed(false);
      setOpen(key);
      setTarget(id);
    };
    go();
    window.addEventListener("hashchange", go);
    // The same link pressed again changes no hash.
    const again = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.('a[href^="#c-"], a[href^="#r-"]');
      if (a?.getAttribute("href") === window.location.hash) go();
    };
    document.addEventListener("click", again);
    return () => { window.removeEventListener("hashchange", go); document.removeEventListener("click", again); };
  }, [keys]);
  useEffect(() => {
    if (!open) return;
    const el = target ? document.getElementById(target) : null;
    if (el) { el.tabIndex = -1; el.scrollIntoView({ block: "center" }); }
    else if (!beside) panel.current?.scrollIntoView({ block: "start" });
    (el ?? panel.current)?.focus({ preventScroll: true });
    setTarget(null);
    // Only when a panel opens, or a link points at something in it.
    // eslint-disable-next-line
  }, [open, beside, target !== null]);
  const close = () => {
    document.getElementById(`doc-tool-${open}`)?.focus();
    setOpen(null);
  };
  if (panels.length === 0) return null;
  const body = shown && (
    <section ref={panel} tabIndex={-1} aria-label={t(shown.key)} data-doc-panel onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) close(); }} className="outline-none">
      <div className="flex items-start gap-3">
        <h2 className={`${DISPLAY} min-w-0 flex-1 text-[26px] leading-tight`}>{t(shown.key)}</h2>
        <button type="button" onClick={close} aria-label={t("close")} className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-dark-slate/75 hover:bg-[var(--t)]"><X aria-hidden className="h-5 w-5" /></button>
      </div>
      <div data-plain>{shown.body}</div>
    </section>
  );
  return (
    <>
      <div className="flex flex-wrap gap-2" data-doc-tools>
        {panels.map((p) => {
          const Icon = ICON[p.key];
          return (
            <button key={p.key} id={`doc-tool-${p.key}`} type="button" aria-expanded={open === p.key} onClick={() => { setTarget(null); setOpen(open === p.key ? null : p.key); }} className={`${LIGHT} ${open === p.key ? "!bg-[var(--t)]" : ""}`}>
              <Icon aria-hidden className="h-[18px] w-[18px]" />{t(p.key)}{!!p.count && <span className="rounded-full bg-[var(--c)] px-2 text-[13px] font-bold text-white">{p.count}</span>}
            </button>
          );
        })}
      </div>
      {body && (slot ? createPortal(body, slot) : <div className="mt-5 border-y border-dark-slate/15 py-5">{body}</div>)}
    </>
  );
}
