"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { ChevronRight, Lock, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useWideAsideSlot } from "@/components/workspace/WorkspaceAside";
import { pageAsideMounted } from "@/components/workspace/columns";
import { DISPLAY, MAIN } from "@/components/resan/styles";

export type DocRow = { key: string; title: string; what: string; note: string; href: string | null; brief: ReactNode };

// Underlag as a list (#1073): the name opens the document; the arrow shows it
// in short, beside the list or under its row.
export default function DocRows({ rows }: { rows: DocRow[] }) {
  const t = useTranslations("OnePlace.docs");
  const [open, setOpen] = useState<string | null>(null);
  const slot = useWideAsideSlot();
  const row = rows.find((r) => r.key === open);
  const beside = !!row && !!slot;
  useEffect(() => (beside ? pageAsideMounted() : undefined), [beside]);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { if (open && beside) panel.current?.focus(); }, [open, beside]);
  const close = () => {
    document.getElementById(`dokument-${open}`)?.focus();
    setOpen(null);
  };
  const short = (r: DocRow) => <><div data-plain>{r.brief}</div>{r.href && <Link href={r.href} className={`${MAIN} mt-5`}>{t("open", { title: r.title })}</Link>}</>;
  return (
    <>
      <ul className="m-0 mt-6 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
        {rows.map((r) => (
          <li key={r.key} className={`rounded-lg ${open === r.key ? "bg-[var(--t)]" : ""}`}>
            <div className="flex items-center gap-2 px-1 sm:px-2">
              <span className="min-w-0 flex-1 py-4">
                {r.href ? <Link href={r.href} className={`${DISPLAY} text-[21px] leading-tight underline-offset-4 hover:underline`}>{r.title}</Link> : <span className={`${DISPLAY} text-[21px] leading-tight`}>{r.title}</span>}
                <span className="mt-0.5 block text-[17px] leading-snug text-dark-slate/90">{r.what}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[15px] text-dark-slate/80">{!r.href && <Lock className="h-4 w-4 shrink-0" aria-hidden />}{r.note}</span>
              </span>
              {r.href && <button id={`dokument-${r.key}`} type="button" aria-expanded={open === r.key} aria-label={t("inShort", { title: r.title })} onClick={() => setOpen(open === r.key ? null : r.key)} className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-[var(--c)] hover:bg-[var(--t)]"><ChevronRight aria-hidden className={`h-6 w-6 ${open === r.key && !beside ? "rotate-90" : ""}`} /></button>}
            </div>
            {open === r.key && !beside && <div className="px-1 pb-6 sm:px-2">{short(r)}</div>}
          </li>
        ))}
      </ul>
      {row && slot && createPortal(
        <section ref={panel} tabIndex={-1} aria-label={row.title} onKeyDown={(e) => { if (e.key === "Escape") close(); }} className="outline-none">
          <div className="flex items-start gap-3">
            <h2 className={`${DISPLAY} min-w-0 flex-1 text-[26px] leading-tight`}>{row.title}</h2>
            <button type="button" onClick={close} aria-label={t("close")} className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-dark-slate/75 hover:bg-[var(--t)]"><X aria-hidden className="h-5 w-5" /></button>
          </div>
          {short(row)}
        </section>,
        slot,
      )}
    </>
  );
}
