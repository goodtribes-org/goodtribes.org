"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { DISPLAY } from "@/components/resan/styles";

export type Thing = { id: string; /** Older addresses that lead here, like #vision. */ also?: string[]; title: string; now?: ReactNode; image?: ReactNode; body: ReactNode };

/**
 * One thing at a time (#1073): rows where the one opened stands under its own
 * row. What one has written stays when another row is opened, and the address
 * says which one is open, so a link and a reload come back to it.
 */
export default function OneThing({ things, first }: { things: Thing[]; /** Open from the start. */ first?: string }) {
  const [open, setOpen] = useState<string | null>(first ?? null);
  const [seen, setSeen] = useState<string[]>(first ? [first] : []);
  const show = useCallback((id: string) => { setOpen(id); setSeen((s) => (s.includes(id) ? s : [...s, id])); }, []);
  const ids = things.flatMap((x) => [x.id, ...(x.also ?? [])]).join(" ");
  useEffect(() => {
    const read = () => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      const thing = hash && things.find((x) => x.id === hash || x.also?.includes(hash));
      if (!thing) return;
      show(thing.id);
      requestAnimationFrame(() => document.getElementById(`rad-${thing.id}`)?.scrollIntoView({ block: "start" }));
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
    // Only when the rows themselves change, not on every render of the page.
    // eslint-disable-next-line
  }, [ids, show]);
  const toggle = (id: string) => {
    const next = open === id ? null : id;
    if (next) show(next); else setOpen(null);
    // The one above that closed may have pulled this row in under the menus.
    if (next) requestAnimationFrame(() => {
      const row = document.getElementById(`rad-${next}`);
      if (row && row.getBoundingClientRect().top < parseFloat(getComputedStyle(row).scrollMarginTop)) row.scrollIntoView({ block: "start" });
    });
    window.history.replaceState(window.history.state, "", next ? `#${next}` : window.location.pathname + window.location.search);
  };
  return (
    <ul className="m-0 mt-4 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
      {things.map((x) => {
        const on = open === x.id;
        return (
          <li key={x.id}>
            <h3 className="m-0">
              <button id={`rad-${x.id}`} type="button" aria-expanded={on} aria-controls={`del-${x.id}`} onClick={() => toggle(x.id)} className={`flex min-h-16 w-full scroll-mt-60 items-center lg:scroll-mt-28 gap-4 rounded-lg px-1 py-3 text-left sm:px-2 ${on ? "bg-[var(--t)]" : "hover:bg-dark-slate/[.03]"}`}>
                {x.image}
                <span className="min-w-0 flex-1"><span className={`${DISPLAY} block text-[20px] leading-tight [overflow-wrap:anywhere]`}>{x.title}</span>{x.now && <span className="mt-0.5 block text-[16px] font-normal text-dark-slate/85 [overflow-wrap:anywhere]">{x.now}</span>}</span>
                <ChevronDown aria-hidden className={`h-6 w-6 shrink-0 text-[var(--c)] ${on ? "rotate-180" : ""}`} />
              </button>
            </h3>
            <div id={`del-${x.id}`} hidden={!on} data-settings data-plain className="px-1 pb-8 pt-4 sm:px-2">{seen.includes(x.id) && x.body}</div>
          </li>
        );
      })}
    </ul>
  );
}
