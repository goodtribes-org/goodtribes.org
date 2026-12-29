"use client";

import { useTranslations } from "next-intl";
import type { Card } from "@/components/kanbanShared";
import WorkspaceAside from "@/components/workspace/WorkspaceAside";
import { DISPLAY } from "./TaskRoomBar";
import { TaskRow } from "./TaskRow";

const SHOWN = 6;

// Beside the list while no task is open (#1073): one's own tasks and the ones
// to take. What the list itself is showing is left out by the board.
export default function TaskAside({ mine, free, onOpen, onScope }: { mine: Card[]; free: Card[]; onOpen: (c: Card) => void; onScope: (s: "mine" | "free") => void }) {
  const t = useTranslations("OnePlace.tasks");
  if (mine.length + free.length === 0) return null;
  return (
    <WorkspaceAside title={t("aside")} columnOnly>
      <div className="flex flex-wrap gap-x-10 gap-y-7">
        {([["mine", mine], ["free", free]] as const).map(([key, cards]) => cards.length > 0 && (
          <section key={key} className="min-w-0 flex-[1_1_280px]">
            <h3 className={`${DISPLAY} text-[21px] leading-tight`}>{t(`aside_${key}`)}</h3>
            <ul className="m-0 mt-2 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
              {cards.slice(0, SHOWN).map((c) => <TaskRow key={c.id} card={c} free={false} who={false} onOpen={onOpen} />)}
            </ul>
            {cards.length > SHOWN && <button type="button" onClick={() => onScope(key)} className="min-h-11 text-[15px] font-semibold text-[var(--c)] underline underline-offset-4">{t("seeAll", { count: cards.length })}</button>}
          </section>
        ))}
      </div>
    </WorkspaceAside>
  );
}
