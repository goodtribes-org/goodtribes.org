"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { ChevronRight, X } from "lucide-react";
import { pageAsideMounted } from "@/components/workspace/columns";
import { useWideAsideSlot } from "@/components/workspace/WorkspaceAside";
import { DISPLAY } from "@/components/resan/styles";

export type PollRow = { id: string; title: string; result: string; meta: string; body: ReactNode };

/** Finished votes (#1073): the one opened stands to the right, or under its row. */
export default function PollRows({ rows }: { rows: PollRow[] }) {
  const t = useTranslations("OnePlace.decisions");
  const [open, setOpen] = useState<string | null>(null);
  const slot = useWideAsideSlot();
  const row = rows.find((r) => r.id === open);
  const beside = !!row && !!slot;
  useEffect(() => (beside ? pageAsideMounted() : undefined), [beside]);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { if (open && beside) panel.current?.focus(); }, [open, beside]);
  const close = () => { document.getElementById(`rost-${open}`)?.focus(); setOpen(null); };
  return (
    <>
      <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
        {rows.map((r) => (
          <li key={r.id}>
            <button id={`rost-${r.id}`} type="button" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)} className={`flex w-full items-center gap-4 rounded-lg px-1 py-4 text-left sm:px-2 ${open === r.id ? "bg-[var(--t)]" : "hover:bg-dark-slate/[.03]"}`}>
              <span className="min-w-0 flex-1"><span className={`${DISPLAY} block text-[21px] leading-tight`}>{r.title}</span><span className="mt-1 block text-[17px]">{r.result}</span><span className="block text-[15px] text-dark-slate/85">{r.meta}</span></span>
              <ChevronRight aria-hidden className={`h-6 w-6 shrink-0 text-[var(--c)] ${open === r.id && !beside ? "rotate-90" : ""}`} />
            </button>
            {open === r.id && !beside && <div className="px-1 pb-6 sm:px-2">{r.body}</div>}
          </li>
        ))}
      </ul>
      {row && slot && createPortal(
        <section ref={panel} tabIndex={-1} aria-label={row.title} onKeyDown={(e) => { if (e.key === "Escape") close(); }} className="outline-none">
          <div className="flex items-start gap-3"><h2 className={`${DISPLAY} m-0 min-w-0 flex-1 text-[26px] leading-tight`}>{row.title}</h2><button type="button" onClick={close} aria-label={t("closePanel")} className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-dark-slate/75 hover:bg-[var(--t)]"><X aria-hidden className="h-5 w-5" /></button></div>
          {row.body}
        </section>, slot)}
    </>
  );
}
