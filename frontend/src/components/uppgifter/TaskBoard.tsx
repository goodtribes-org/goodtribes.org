"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useTranslations } from "next-intl";
import { ChevronsLeftRight, ChevronsRightLeft, Plus } from "lucide-react";
import { COLUMNS, type Card, type Columns } from "@/components/kanbanShared";
import { COLUMN_LABEL_KEYS } from "@/lib/kanbanColumns";
import { DISPLAY } from "./TaskRoomBar";
import { TaskFacts, TaskWho } from "./TaskRow";

const ICON_BTN = "grid h-8 w-8 shrink-0 place-items-center rounded-full text-dark-slate/75 hover:bg-[var(--t)] hover:text-[var(--c)]";

type Shared = {
  /** Folded columns still take a card that is dropped on them. */
  folded: (key: string) => boolean;
  onFold: (key: string, fold: boolean) => void;
  canDrag: (c: Card) => boolean;
  isFree: (c: Card) => boolean;
  onOpen: (c: Card) => void;
  onNew?: (key: string) => void;
};

// Uppgifter as a board when the project is one place (#1073): the columns
// stand on the room's own surface with a thin line between them. Moving cards
// is KanbanBoard's, which holds the drag and its rules.
export default function TaskBoard({ columns, lane = "", heading, view, ...shared }: { columns: Columns; lane?: string; heading?: ReactNode; /** What is shown (scope, filter): a new view opens where its cards are. */ view: string } & Shared) {
  const board = useRef<HTMLElement>(null);
  const first = COLUMNS.find((c) => columns[c.key as keyof Columns].length > 0)?.key;
  const start = useRef(first);
  useLayoutEffect(() => { start.current = first; });
  // On a phone the first columns are often empty: begin at the first with cards.
  // Only when the view changes, so the board never moves while someone works on it.
  useLayoutEffect(() => {
    const box = board.current?.closest<HTMLElement>("[data-board-scroll]");
    if (!box || lane) return;
    const col = board.current!.querySelector<HTMLElement>(`[data-column="${start.current}"]`);
    if (!col) return;
    const [b, c] = [box.getBoundingClientRect(), col.getBoundingClientRect()];
    if (c.left < b.left || c.right > b.right) box.scrollLeft += c.left - b.left;
  }, [view, lane]);
  return (
    <section ref={board} className="min-w-fit">
      {heading && <h2 className={`${DISPLAY} px-2 pt-5 text-[23px]`}>{heading}</h2>}
      <div className="flex min-w-fit divide-x divide-dark-slate/15 pt-4">
        {COLUMNS.map((col) => <Column key={col.key} name={col.key} dot={col.color} dropId={lane ? `${lane}:${col.key}` : col.key} cards={columns[col.key as keyof Columns]} low={!!lane} {...shared} />)}
      </div>
    </section>
  );
}

function Column({ name, dot, dropId, cards, low, folded, onFold, canDrag, isFree, onOpen, onNew }: { name: string; dot: string; dropId: string; cards: Card[]; low: boolean } & Shared) {
  const t = useTranslations("OnePlace.tasks");
  const tShared = useTranslations("KanbanShared");
  const { setNodeRef, isOver } = useDroppable({ id: dropId });
  const label = tShared(COLUMN_LABEL_KEYS[name] as "columnTodo");
  const over = isOver ? "bg-[var(--t)]" : "";
  const mark = <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: dot }} />;

  if (folded(name)) {
    return (
      <div ref={setNodeRef} data-column={name} data-testid={`kanban-drop-${dropId}`} className={`w-14 shrink-0 px-1 ${over}`}>
        <button type="button" onClick={() => onFold(name, false)} aria-label={t("unfold", { column: label, count: cards.length })} title={t("unfold", { column: label, count: cards.length })} className="flex w-full flex-col items-center gap-3 rounded-2xl py-2.5 text-dark-slate hover:bg-[var(--t)]">
          <ChevronsLeftRight aria-hidden className="h-4 w-4" />{mark}
          <span className="text-[16px] font-semibold [writing-mode:vertical-rl]">{label} <span className="font-normal">{cards.length}</span></span>
        </button>
      </div>
    );
  }
  return (
    <div data-column={name} className="flex w-[236px] min-w-[212px] flex-1 flex-col px-3 first:pl-2 last:pr-2">
      <div className="flex min-h-11 items-center gap-2">
        {mark}
        <h3 className={`${DISPLAY} min-w-0 text-[19px] leading-tight`}>{label}</h3>
        <span className="mr-auto text-[15px] text-dark-slate/75">{cards.length}</span>
        {onNew && <button type="button" onClick={() => onNew(name)} aria-label={t("newIn", { column: label })} title={t("newIn", { column: label })} className={ICON_BTN}><Plus aria-hidden className="h-4 w-4" /></button>}
        <button type="button" onClick={() => onFold(name, true)} aria-label={t("fold", { column: label })} title={t("fold", { column: label })} className={`${ICON_BTN} -ml-1.5`}><ChevronsRightLeft aria-hidden className="h-4 w-4" /></button>
      </div>
      <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} data-testid={`kanban-drop-${dropId}`} className={`-mx-1.5 mt-1.5 flex flex-1 flex-col gap-2.5 rounded-2xl p-1.5 ${low ? "min-h-24" : "min-h-72"} ${over}`}>
          {cards.map((c) => <BoardCard key={c.id} card={c} drag={canDrag(c)} free={isFree(c)} onOpen={onOpen} />)}
        </div>
      </SortableContext>
    </div>
  );
}

// The card is dragged by its whole surface. Its title is a button of its own,
// so Enter there opens it, while Space or Enter on the card picks it up.
function BoardCard({ card, drag, free, onOpen }: { card: Card; drag: boolean; free: boolean; onOpen: (c: Card) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id, disabled: !drag });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
      {...(drag ? attributes : {})}
      {...(drag ? listeners : {})}
      role={drag ? "group" : undefined}
      suppressHydrationWarning
      onClick={() => onOpen(card)}
      className="cursor-pointer rounded-2xl bg-white px-3.5 py-3 ring-1 ring-dark-slate/20 hover:ring-2 hover:ring-[var(--c)]"
    >
      <button type="button" data-card-id={card.id} onClick={(e) => { e.stopPropagation(); onOpen(card); }} className={`block w-full break-words text-left text-[16px] font-semibold leading-snug ${card.column === "DONE" ? "text-dark-slate/70" : "text-dark-slate"}`}>{card.title}</button>
      <div className="mt-2 flex items-end justify-between gap-2"><TaskFacts card={card} /><TaskWho card={card} free={free} /></div>
    </div>
  );
}
