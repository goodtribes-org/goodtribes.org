"use client";

import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { Link } from "@/i18n/navigation";

export type RowStep = { key: string; label: string; href: string; done: boolean };

// Where a long Swedish word may break in a narrow column.
const soft = (label: string) => label.replace(/(värde)(erbjudande)|(impact)(modell)|(målgrupps)(intervjuer)|(omvärlds)(bevakning)/gi, (_, ...g) => g.slice(0, 8).filter(Boolean).join("\u00AD"));

// The phase's steps across the top of its page (#1073). The six phases stand
// in the menu already, so only the steps are here, by name.
export default function StepRow({ phase, steps, current }: { phase: string; steps: RowStep[]; current: string | null }) {
  const t = useTranslations("PhaseLine");
  const tRoom = useTranslations("OnePlace.journey");
  const at = steps.findIndex((s) => s.key === current);
  return (
    <nav aria-label={t("stepsOf", { phase })} className="@container pt-3 sm:px-2 sm:pt-5">
      <p className="m-0 text-[16px] font-semibold text-dark-slate/80">
        {phase}{at >= 0 && <span className="@min-[640px]:sr-only">. {tRoom("stepAt", { at: at + 1, of: steps.length })}</span>}
      </p>
      <ol className="m-0 mt-2 grid list-none auto-cols-fr grid-flow-col gap-1.5 p-0">
        {steps.map((s, i) => (
          <li key={s.key} className="min-w-0">
            <Link
              href={s.href}
              aria-current={i === at ? "step" : undefined}
              aria-label={`${i + 1}. ${s.label}${s.done ? `, ${t("done")}` : ""}`}
              className={`group flex min-h-11 flex-col gap-1.5 rounded pt-3 ${i === at ? "text-[var(--c)]" : "text-dark-slate/80 hover:text-dark-slate"}`}
            >
              <span aria-hidden className={`h-1.5 rounded-full ${s.done || i === at ? "bg-[var(--c)]" : "bg-dark-slate/15 group-hover:bg-dark-slate/35"} ${s.done && i !== at ? "opacity-45" : ""}`} />
              <span aria-hidden className={`hidden text-[14px] leading-tight @min-[640px]:block ${i === at ? "font-bold" : "font-medium"}`}>
                {s.done && <Check className="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" strokeWidth={3} />}{soft(s.label)}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
