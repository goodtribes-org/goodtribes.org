"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { ChevronRight, X } from "lucide-react";
import { useWideAsideSlot } from "@/components/workspace/WorkspaceAside";
import { pageAsideMounted } from "@/components/workspace/columns";
import { DISPLAY } from "./styles";

export type OpenRow = { id: string; figure: string; text: string; meta: string; detail: ReactNode };

// Results as rows (#1073): the one opened stands in the right column with its
// source and history, or under its row where there is no such column.
export default function OpenRows({ rows }: { rows: OpenRow[] }) {
  const t = useTranslations("OnePlace.journey");
  const [open, setOpen] = useState<string | null>(null);
  const slot = useWideAsideSlot();
  const row = rows.find((r) => r.id === open);
  const beside = !!row && !!slot;
  useEffect(() => (beside ? pageAsideMounted() : undefined), [beside]);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { if (open && beside) panel.current?.focus(); }, [open, beside]);
  const close = () => {
    document.getElementById(`resultat-${open}`)?.focus();
    setOpen(null);
  };
  return (
    <>
      <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
        {rows.map((r) => (
          <li key={r.id}>
            <button id={`resultat-${r.id}`} type="button" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)} className={`flex w-full items-center gap-4 rounded-lg px-1 py-4 text-left sm:px-2 ${open === r.id ? "bg-[var(--t)]" : "hover:bg-dark-slate/[.03]"}`}>
              <span className="grid min-w-0 flex-1 gap-x-6 gap-y-0.5 sm:grid-cols-[minmax(150px,14rem)_1fr]">
                <span className={`${DISPLAY} text-[24px] leading-tight`}>{r.figure}</span>
                <span className="min-w-0"><span className="block text-[17px] leading-snug text-dark-slate">{r.text}</span><span className="block text-[14.5px] text-dark-slate/80">{r.meta}</span></span>
              </span>
              <ChevronRight aria-hidden className={`h-5 w-5 shrink-0 text-[var(--c)] ${open === r.id && !beside ? "rotate-90" : ""}`} />
            </button>
            {open === r.id && !beside && <div data-result-detail data-plain className="px-1 pb-6 sm:px-2">{r.detail}</div>}
          </li>
        ))}
      </ul>
      {row && slot && createPortal(
        <section ref={panel} tabIndex={-1} aria-label={row.text} onKeyDown={(e) => { if (e.key === "Escape") close(); }} className="outline-none">
          <div className="flex items-start gap-3">
            <h2 className={`${DISPLAY} min-w-0 flex-1 text-[26px] leading-tight`}>{t("about")}</h2>
            <button type="button" onClick={close} aria-label={t("close")} className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-dark-slate/75 hover:bg-[var(--t)]"><X aria-hidden className="h-5 w-5" /></button>
          </div>
          <div data-result-detail data-plain>{row.detail}</div>
        </section>,
        slot,
      )}
    </>
  );
}
