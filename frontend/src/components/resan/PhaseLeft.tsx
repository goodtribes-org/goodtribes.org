"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { DISPLAY } from "./styles";

type Left = { id: string; title: string; column: string; assignee: { name: string | null } | null };

/** Beside the question whether to go on (#1073): the phase's tasks that are still open. */
export default function PhaseLeft({ slug, cards, team }: { slug: string; cards: Left[]; team: boolean }) {
  const t = useTranslations("OnePlace.journey");
  const left = cards.filter((c) => c.column !== "DONE");
  return (
    <section>
      <h3 className={`${DISPLAY} text-[21px] leading-tight`}>{t("left")}</h3>
      {left.length === 0 ? <p className="mt-2 text-[16px] text-dark-slate/85">{t(cards.length === 0 ? "leftEmpty" : "leftNone")}</p> : (
        <ul className="m-0 mt-2 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
          {left.map((c) => (
            <li key={c.id}>
              <Link href={`/projects/${slug}/tasks?card=${c.id}`} className="flex min-h-12 flex-wrap items-baseline gap-x-3 py-3 text-[16px] font-semibold text-dark-slate hover:underline">
                <span className="min-w-0 flex-1">{c.title}</span>
                <span className="text-[14.5px] font-normal text-dark-slate/80">{c.assignee?.name?.split(" ")[0] ?? t(team ? "free" : "nobody")}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href={`/projects/${slug}/arbetsyta`} className="mt-2 inline-flex min-h-11 items-center text-[15px] font-semibold text-[var(--c)] underline underline-offset-4">{t("toMap")}</Link>
    </section>
  );
}
