"use client";

import { isNotWaitedFor, staysPut } from "@/lib/microTask";
import { PHASE_OVERVIEW_PATH, phaseOfStep } from "@/lib/projectPhase";
import { setOpenCard } from "@/lib/openCard";
import { useState, useTransition, useEffect, useMemo, useCallback, useRef, type CSSProperties, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { handInVersion } from "@/lib/taskCardRules";
import { deleteCard, handInFromCard, loadCardNow, moveCard } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/actions";
import {
  ChunkErrorBoundary,
  CATEGORY_META,
  CATEGORY_ORDER,
  PRIORITY_META,
  PRIORITY_LABEL_KEYS,
  COLUMNS,
  COLUMN_ORDER,
  categoryRank,
  cardSeen,
  mapCard,
  upsertCard,
  type Card,
  type PayoutAnswer,
  type Columns,
  type Member,
  type Subtask,
} from "./kanbanShared";
import { CATEGORY_LABEL_KEYS } from "@/lib/kanbanCategories";
import NewCardForm from "./NewCardForm";
import TaskCard from "./TaskCard";
import KanbanListBody from "./KanbanListBody";
import { inScope, isFree, isMine, startScope, type TaskScope } from "@/lib/taskScope";
import { createPortal } from "react-dom";
import { useWideAsideSlot } from "@/components/workspace/WorkspaceAside";
import { pageAsideMounted } from "@/components/workspace/columns";
import { useOnePlace } from "@/components/workspace/WorkspaceMode";
import TaskAside from "./uppgifter/TaskAside";
import TaskBoard from "./uppgifter/TaskBoard";
import TaskList from "./uppgifter/TaskList";
import TaskRoomBar, { LIGHT, MAIN } from "./uppgifter/TaskRoomBar";
import { KanbanColumn } from "./KanbanColumn";
import { TokenPayoutDialog } from "./TokenPayoutDialog";
import { HiddenColumnsMenu } from "./HiddenColumnsMenu";
import type { MoveOverrides } from "@/lib/kanbanMove";
import { mayFinish } from "@/lib/ownApprovalRules";

export type { Member };

// Swimlanes group cards by category into one row per category (plus "none"
// for uncategorized) — module-level since it only depends on the static
// CATEGORY_ORDER import, not anything from the component.
const LANE_ORDER = [...CATEGORY_ORDER, "none"];

// The card being dragged hangs directly on the page: inside an enlarged frame
// (ProjectSky's zoom, #1073) its place would be enlarged too, away from the pointer.
function OnBody({ children }: { children: ReactNode }) {
  const [body, setBody] = useState<HTMLElement | null>(null);
  useEffect(() => setBody(document.body), []);
  return body && createPortal(children, body);
}

export default function KanbanBoard({
  projectSlug,
  project,
  initialColumns,
  isLoggedIn,
  currentUserId,
  isMember,
  isLead,
  mayOwn,
  members,
  requestAddColumn,
  onRequestAddDone,
  requestOpenCardId,
  initialStepFilter = null,
  showFree = false,
  leading,
  viewToggle,
  layout = "board",
  scopes = false,
}: {
  // #840: the same cards as a list (KanbanListBody) with this board's
  // toolbar, filters and card panel, and Alla/Mina/Lediga (lib/taskScope.ts).
  layout?: "board" | "list";
  scopes?: boolean;
  projectSlug: string;
  /** What the card itself shows it belongs to (#990). */
  project: { title: string; color: string };
  initialColumns: Columns;
  isLoggedIn: boolean;
  currentUserId: string | null;
  isMember: boolean;
  isLead: boolean;
  /** May approve their own tasks (#1113). */
  mayOwn: boolean;
  members: Member[];
  requestAddColumn?: string | null;
  onRequestAddDone?: () => void;
  requestOpenCardId?: string | null;
  // L3a (#762): show only the cards for this journey step (?steg=).
  initialStepFilter?: string | null;
  /** ?visa=lediga: the visit starts at Lediga. */
  showFree?: boolean;
  leading?: ReactNode;
  viewToggle?: ReactNode;
}) {
  const cardParam = useSearchParams().get("card");
  const t = useTranslations("KanbanBoard");
  const tShared = useTranslations("KanbanShared");
  const [columns, setColumns] = useState<Columns>(initialColumns);
  // Takes one query parameter out of the address, in the browser only. A
  // router.replace would fetch the whole board again (2 MB in a big project),
  // and if that second fetch was cut off the page turned into a 500 (#1024).
  const dropParam = (name: string) => {
    const url = new URL(window.location.href);
    url.searchParams.delete(name);
    window.history.replaceState(null, "", url);
  };
  // The three-column workspace's right column, when it shows (#840): the
  // chosen card opens there beside the board instead of as a dialog.
  const asideSlot = useWideAsideSlot();
  // Ett projekt, en plats (#1073): the same board drawn as one surface (uppgifter/).
  const onePlace = useOnePlace();
  const [activeCard, setActiveCard] = useState<Card | null>(null);
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  // Tell the coach which card is open (lib/openCard.ts).
  useEffect(() => {
    setOpenCard(editingCard?.id ?? null);
    return () => setOpenCard(null);
  }, [editingCard?.id]);
  // The open card has the right column to itself.
  const beside = onePlace && !!editingCard && !!asideSlot;
  useEffect(() => (beside ? pageAsideMounted() : undefined), [beside]);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [pendingDonePayout, setPendingDonePayout] = useState<{ sourceCol: string; card: Card; seen: string; handIn?: string; answer?: (a: PayoutAnswer) => void } | null>(null);
  const [isNewCard, setIsNewCard] = useState(false);
  const [runningAI, setRunningAI] = useState<Set<string>>(new Set());
  const [filterQuery, setFilterQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterPriority, setFilterPriority] = useState("");
  const [filterAssignee, setFilterAssignee] = useState("");
  // "Behöver hjälp" (steg 14b): show only the cards someone has marked.
  const [filterHelp, setFilterHelp] = useState(false);
  const [filterStep, setFilterStep] = useState<string | null>(initialStepFilter);
  // Alla / Mina / Lediga, chosen once when the page opens (startScope).
  const [scope, setScope] = useState<TaskScope>(() =>
    scopes
      ? startScope(Object.values(initialColumns).flat() as Card[], currentUserId, isMember, { directLink: !!requestOpenCardId || !!initialStepFilter, free: showFree, guests: onePlace })
      : "all",
  );
  const locale = useLocale();
  const tStep = useTranslations("ProjectPhaseChecklist");
  const tCard = useTranslations("TaskCard");
  const tRoom = useTranslations("OnePlace.tasks");
  // ?fran=mitt (Mitt GoodTribes), karta (Hem), tidslinje (its week, ?vecka=),
  // faser (its Fas och steg), oversikt (older links to it) or steg (a
  // step's task list, with ?steg=): the way back, read once from the link
  // after hydration (the server doesn't see it).
  const [backLink, setBackLink] = useState<{ href: string; label: string } | null>(null);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const from = sp.get("fran");
    const step = sp.get("steg");
    // Back to the very row of the card that was opened (#kort-<id>), so focus
    // and scroll follow it even when two projects share a task name (Codex,
    // a69830cf).
    const card = sp.get("card");
    if (from === "mitt" || from === "mitt-alla") setBackLink({ href: `/my-goodtribes?tab=tasks${from === "mitt-alla" ? "&alla=1" : ""}${card ? `#kort-${card}` : ""}`, label: t("backToMine") });
    else if (from === "karta") setBackLink({ href: `/projects/${projectSlug}/arbetsyta`, label: t("backToMap") });
    else if (from === "oversikt") setBackLink({ href: `/projects/${projectSlug}/tidslinje`, label: t("backToOverview") });
    else if (from === "tidslinje" || from === "faser") {
      const week = sp.get("vecka");
      const query = from === "faser" ? "?vy=steg" : week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? `?vecka=${week}` : "";
      setBackLink({ href: `/projects/${projectSlug}/tidslinje${query}${card ? `#rad-${card}` : ""}`, label: t("backToOverview") });
    }
    else if (from === "steg" && step) {
      // Back to the step's own phase page (Dröm to Impact), not always Dröm.
      const phase = phaseOfStep(step);
      setBackLink({ href: `/projects/${projectSlug}/${PHASE_OVERVIEW_PATH[phase ?? "IDEA"]}?step=${step}`, label: t("backToStep", { step: tStep(step as Parameters<typeof tStep>[0]) }) });
    }
    // Once, from the link the page was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A card opened from a link (?card=, a step's task list) had no opener on
  // this page, so closing it left focus nowhere (Codex, f053e24b): back to
  // the card on the board, or else the named way back.
  const backLinkRef = useRef<HTMLAnchorElement>(null);
  function returnFocusAfterCard(cardId: string | undefined) {
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== document.body) return;
      const onBoard = cardId ? document.querySelector<HTMLElement>(`[data-card-id="${CSS.escape(cardId)}"]`) : null;
      const target = onBoard && onBoard.tabIndex >= 0 ? onBoard : backLinkRef.current;
      target?.focus();
    });
  }

  const [swimlanesOn, setSwimlanesOn] = useState(!onePlace);
  const [, startTransition] = useTransition();
  // One tri-state choice per column — normal (full), narrow (still a real
  // drop target, card list just not shown, for columns like Done that
  // otherwise pile up), or hidden (not rendered at all). Stored as a single
  // per-project map so a column is always in exactly one state, never both
  // "hidden" and "narrow" at once.
  type ColumnMode = "normal" | "narrow" | "hidden";
  const [columnModes, setColumnModes] = useState<Record<string, ColumnMode>>({ DONE: "narrow" });

  const columnModesStorageKey = `kanban-column-modes-${projectSlug}`;

  useEffect(() => {
    const saved = localStorage.getItem(columnModesStorageKey);
    if (!saved) return;
    try {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === "object") setColumnModes(parsed);
    } catch {
      // ignore malformed/stale localStorage value
    }
  }, [columnModesStorageKey]);

  function setColumnMode(colKey: string, mode: ColumnMode) {
    setColumnModes((prev) => {
      // never hide the last visible column
      if (mode === "hidden") {
        const visibleCount = COLUMNS.filter((c) => (prev[c.key] ?? "normal") !== "hidden").length;
        if (visibleCount <= 1) return prev;
      }
      const next = { ...prev, [colKey]: mode };
      localStorage.setItem(columnModesStorageKey, JSON.stringify(next));
      return next;
    });
  }

  const hiddenColumnKeys = COLUMNS.filter((c) => columnModes[c.key] === "hidden").map((c) => c.key);

  function openNewCard(colKey: string, category: string | null = null) {
    setEditingCard({
      id: `new-${Date.now()}`,
      projectSlug,
      title: "",
      description: null,
      dueDate: null,
      startDate: null,
      column: colKey,
      order: 9999,
      priority: "normal",
      category,
      assigneeId: null,
      assignee: null,
      createdById: "",
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: null,
      subtasks: [],
      comments: [],
    });
    setIsNewCard(true);
  }

  // Deliberately keyed only on requestAddColumn, not on openNewCard/
  // onRequestAddDone — both get a fresh identity every render (neither is
  // memoized), so including them would re-fire this on every render for as
  // long as requestAddColumn stays truthy, reopening the new-card modal
  // repeatedly instead of once per request.
  useEffect(() => {
    if (requestAddColumn) {
      openNewCard(requestAddColumn);
      onRequestAddDone?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestAddColumn]);

  // Keyed on the address's own ?card=, which is dropped once handled: columns
  // changes on every SSE update and must not open the card again, while a new
  // link to the same card must.
  useEffect(() => {
    if (!cardParam) return;
    const found = Object.values(columns).flat().find((c) => c.id === cardParam);
    if (found) setEditingCard(found);
    // Gone, or no longer yours to see: say so, show nothing of it (#840).
    else setMoveError(t("cardUnavailable"));
    // Only that one: the step filter (?steg=) and other choices stay (Codex, #840).
    // After this tick: on a fresh page Next starts listening to the address
    // only once its own effects have run, and would miss that it is gone.
    const id = setTimeout(() => dropParam("card"), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardParam]);

  // Live sync: other users' card create/update/move/delete actions get
  // pushed here over SSE so the board updates without a reload.
  useEffect(() => {
    const es = new EventSource(`/api/projects/${projectSlug}/kanban/sse`);

    es.addEventListener("kanban-change", (e) => {
      const payload = JSON.parse((e as MessageEvent).data) as {
        action: "created" | "updated" | "moved" | "deleted";
        card?: Card;
        cardId?: string;
        column?: string;
      };

      setColumns((prev) => {
        if (payload.action === "deleted" && payload.cardId) {
          const updated = { ...prev };
          for (const key of COLUMN_ORDER) {
            const col = key as keyof Columns;
            updated[col] = (updated[col] as Card[]).filter((c) => c.id !== payload.cardId) as typeof updated[typeof col];
          }
          return updated;
        }

        if (!payload.card) return prev;
        return upsertCard(prev, payload.card);
      });
    });

    es.addEventListener("close", () => es.close());

    return () => es.close();
  }, [projectSlug]);

  const hasFilters = !!(filterQuery || filterCategory || filterPriority || filterAssignee || filterHelp || filterStep);

  const filteredColumns = useMemo(() => {
    const q = filterQuery.toLowerCase();
    // Which open cards each card still waits on (its dependencies not in Done).
    const all = Object.values(columns).flat() as Card[];
    const openTitle = new Map(all.filter((c) => c.column !== "DONE" && !isNotWaitedFor(c)).map((c) => [c.id, c.title]));
    const withWaiting = (c: Card): Card => {
      const waitingOn = (c.dependencies ?? []).map((d) => openTitle.get(d.dependsOnId)).filter((x): x is string => !!x);
      return waitingOn.length > 0 && c.column !== "DONE" ? { ...c, waitingOn } : c;
    };
    const apply = (cards: Card[]) => cards
      .map(withWaiting)
      .filter((c) => {
        if (q && !c.title.toLowerCase().includes(q)) return false;
        if (filterCategory && c.category !== filterCategory) return false;
        if (filterPriority && c.priority !== filterPriority) return false;
        if (filterAssignee && c.assigneeId !== filterAssignee) return false;
        if (filterHelp && !c.needsHelpAt) return false;
        if (filterStep && c.stepKey !== filterStep) return false;
        if (!inScope(c, scope, currentUserId, isMember)) return false;
        return true;
      })
      .sort((a, b) => categoryRank(a.category) - categoryRank(b.category));
    return {
      BACKLOG: apply(columns.BACKLOG),
      TODO:    apply(columns.TODO),
      DOING:   apply(columns.DOING),
      REVIEW:  apply(columns.REVIEW),
      DONE:    apply(columns.DONE),
    };
  }, [columns, filterQuery, filterCategory, filterPriority, filterAssignee, filterHelp, filterStep, scope, currentUserId, isMember]);
  const allCards = useMemo(() => Object.values(columns).flat() as Card[], [columns]);
  const mineCount = useMemo(() => allCards.filter((c) => isMine(c, currentUserId)).length, [allCards, currentUserId]);
  const freeCount = useMemo(() => allCards.filter((c) => isFree(c, currentUserId, isMember)).length, [allCards, currentUserId, isMember]);
  const helpCount = useMemo(() => (Object.values(columns).flat() as Card[]).filter((c) => c.needsHelpAt && c.column !== "DONE").length, [columns]);

  const totalVisible = hasFilters
    ? Object.values(filteredColumns).reduce((s, c) => s + c.length, 0)
    : null;
  const totalCards = Object.values(columns).reduce((s, c) => s + c.length, 0);

  // Only categories that actually have a matching card get a swimlane row,
  // same principle as columns never hiding themselves but empty ones just
  // not adding clutter here.
  const swimlanes = useMemo(() => {
    if (!swimlanesOn) return null;
    const lanes: Record<string, Columns> = {};
    for (const laneKey of LANE_ORDER) {
      const laneCols = {} as Columns;
      let hasAny = false;
      for (const col of COLUMN_ORDER) {
        const cardsInCol = (filteredColumns[col as keyof Columns] as Card[]).filter((c) =>
          laneKey === "none" ? !c.category : c.category === laneKey
        );
        laneCols[col as keyof Columns] = cardsInCol;
        if (cardsInCol.length > 0) hasAny = true;
      }
      if (hasAny) lanes[laneKey] = laneCols;
    }
    return lanes;
  }, [swimlanesOn, filteredColumns]);

  async function handleRunAI(cardId: string, agentType: string, additionalContext: string) {
    setRunningAI((s) => new Set(s).add(cardId));
    try {
      const res = await fetch("/api/ai-agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kanbanCardId: cardId, agentType, additionalContext }),
      });
      if (!res.ok) throw new Error(await res.text());
      window.location.reload();
    } catch {
      alert(t("aiAgentFailedAlert"));
      setRunningAI((s) => { const n = new Set(s); n.delete(cardId); return n; });
    }
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function findCardColumn(cardId: string): string | null {
    for (const col of COLUMN_ORDER) {
      if ((columns[col as keyof Columns] as Card[]).some((c) => c.id === cardId)) return col;
    }
    return null;
  }

  // Swimlane droppable ids are "laneKey:COLUMN" (see KanbanColumn's dropId
  // prop) — resolves either shape back to the real column key.
  function resolveColumnKey(id: string): string | null {
    const idx = id.lastIndexOf(":");
    const key = idx === -1 ? id : id.slice(idx + 1);
    return COLUMN_ORDER.includes(key) ? key : null;
  }

  function handleDragStart(event: DragStartEvent) {
    const col = findCardColumn(event.active.id as string);
    if (!col) return;
    const card = (columns[col as keyof Columns] as Card[]).find((c) => c.id === event.active.id);
    if (card) setActiveCard(card);
  }

  // Shared by the normal drag flow and the payout dialog's confirm button —
  // optimistic column update + the actual /api/kanban/move call, with
  // rollback on failure.
  // Your own moves of one card go one after the other: each names the hand-in
  // the one before it left behind. False: that one was refused, so the rest stop.
  const ownMoves = useRef(new Map<string, Promise<string | null | false>>());

  function performMove(card: Card, sourceCol: string, targetCol: string, overrides?: MoveOverrides, seen?: string) {
    const cardId = card.id;
    const before = ownMoves.current.get(cardId);
    let previousColumns: Columns | undefined;
    setColumns((prev) => {
      previousColumns = prev;
      const card = (prev[sourceCol as keyof Columns] as Card[]).find((c) => c.id === cardId)!;
      return {
        ...prev,
        [sourceCol]: (prev[sourceCol as keyof Columns] as Card[]).filter((c) => c.id !== cardId),
        [targetCol]: [...(prev[targetCol as keyof Columns] as Card[]), { ...card, column: targetCol }],
      };
    });

    const move = (async (): Promise<string | null | false> => {
      const left = await before;
      if (left === false) return false;
      try {
        const res = await fetch("/api/kanban/move", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cardId, newColumn: targetCol, overrides, from: sourceCol, version: left === undefined ? handInVersion(card) : left, seen }),
          keepalive: true,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(typeof body?.error === "string" ? body.error : "");
        }
        const { version } = (await res.json()) as { version: string | null };
        setColumns((prev) => mapCard(prev, cardId, (c) => ({ ...c, handedInAt: version })));
        return version;
      } catch (e) {
        if (previousColumns) setColumns(previousColumns);
        // Say why instead of a silent jump back (e.g. open subtasks).
        // A network failure (TypeError from fetch) has no reason worth showing.
        const code = e instanceof Error ? e.message : "";
        if (code === "gone" || code === "changed") {
          const now = await loadCardNow(cardId).catch(() => null);
          if (now) setColumns((prev) => upsertCard(prev, now as Card));
          setMoveError(t("moveChanged"));
          return false;
        }
        const reason = e instanceof Error && !(e instanceof TypeError) ? e.message : "";
        setMoveError(reason ? t("moveFailed", { reason }) : t("moveFailedUnknown"));
        return false;
      }
    })();
    ownMoves.current.set(cardId, move);
    void move.then(() => { if (ownMoves.current.get(cardId) === move) ownMoves.current.delete(cardId); });
  }

  // The card itself moved the task on the server (#990): show it where it is.
  const handleCardMoved = useCallback((cardId: string, column: string) => {
    setMoveError(null);
    setColumns((prev) => {
      const card = (Object.values(prev).flat() as Card[]).find((c) => c.id === cardId);
      return card && card.column !== column ? upsertCard(prev, { ...card, column }) : prev;
    });
  }, []);

  const finishes = (card: Card) => !!currentUserId && mayFinish(card, { userId: currentUserId, isLead, mayOwn });

  // The list's box (#840): the same rules as dragging. A member sends a card
  // to Granskning, a lead's tick goes through the payout dialog to Klar
  // (not for their own work, unless they may approve it, #1113), and
  // ticking a done card opens it again.
  function checkFromList(card: Card) {
    const source = card.column;
    if (source === "DONE") return performMove(card, source, "TODO");
    const target = finishes(card) ? "DONE" : "REVIEW";
    if (source === target) return;
    if (staysPut(card)) return setMoveError(tCard("for_many"));
    if (target === "DONE") return toDone(card, source);
    performMove(card, source, target);
  }

  // Who gets what is a lead's to see and change first. Someone who may only
  // approve their own work is the only one paid, so there is nothing to choose.
  function toDone(card: Card, source: string) {
    if (isLead) return askPayout(card, source);
    performMove(card, source, "DONE", undefined, cardSeen(card));
  }

  function askPayout(card: Card, sourceCol: string) {
    setMoveError(null);
    setPendingDonePayout({ card, sourceCol, seen: cardSeen(card) });
  }

  // From the open card, which stays behind the dialog and hears how it went,
  // so nothing written there is lost.
  function payoutFromCard(card: Card, seen: string, handIn?: string): Promise<PayoutAnswer> {
    return new Promise((answer) => setPendingDonePayout({ card, sourceCol: card.column, seen, handIn, answer }));
  }

  async function confirmPayout(overrides: MoveOverrides) {
    if (!pendingDonePayout) return;
    const { card, sourceCol, seen, handIn, answer } = pendingDonePayout;
    setPendingDonePayout(null);
    if (!answer) return performMove(card, sourceCol, "DONE", overrides, seen);
    const res = await (handIn === undefined
      ? moveCard(card.id, "DONE", overrides, { from: sourceCol, version: handInVersion(card), seen })
      : handInFromCard(card.id, handIn, seen, overrides)
    ).catch(() => ({ error: "failed" }));
    answer("error" in res ? { error: String(res.error) } : { column: "column" in res ? res.column : res.card.column });
  }

  function cancelPayout() {
    pendingDonePayout?.answer?.({ cancelled: true });
    setPendingDonePayout(null);
  }

  function closeCard() {
    // Escape answers the dialog on top, not the card behind it.
    if (pendingDonePayout) return cancelPayout();
    const closed = editingCard?.id;
    setEditingCard(null);
    setIsNewCard(false);
    returnFocusAfterCard(closed);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveCard(null);
    const { active, over } = event;
    if (!over) return;
    const cardId = active.id as string;
    const overId = over.id as string;
    const sourceCol = findCardColumn(cardId);
    const rawTargetCol = resolveColumnKey(overId) ?? findCardColumn(overId);
    if (!sourceCol || !rawTargetCol || sourceCol === rawTargetCol) return;
    // The card as it was when it was picked up, not as it became meanwhile.
    const card = activeCard ?? (columns[sourceCol as keyof Columns] as Card[]).find((c) => c.id === cardId);
    if (!card) return;
    // What someone else must approve lands in Review (ownApprovalRules.ts).
    const targetCol = (rawTargetCol === "DONE" && !finishes(card)) ? "REVIEW" : rawTargetCol;
    if (sourceCol === targetCol) return;

    // Done is the approval that mints tokens, so a lead sees and confirms who
    // gets paid before the card actually moves.
    // Open to several (#1010): it stays where it can be taken, and never pays.
    if (staysPut(card) && (!card.forMany || (targetCol !== "BACKLOG" && targetCol !== "TODO"))) return setMoveError(tCard("for_many"));
    if (targetCol === "DONE") return toDone(card, sourceCol);
    performMove(card, sourceCol, targetCol);
  }

  // Upserts by id: a new card arrives both from the create action's answer
  // and from the SSE broadcast, and must show up once.
  const handleAdd = useCallback((card: Card) => {
    setColumns((prev) => upsertCard(prev, card));
  }, []);

  const handleDelete = useCallback((cardId: string) => {
    setColumns((prev) => {
      for (const key of COLUMN_ORDER) {
        const col = key as keyof Columns;
        if ((prev[col] as Card[]).some((c) => c.id === cardId)) {
          return { ...prev, [col]: (prev[col] as Card[]).filter((c) => c.id !== cardId) };
        }
      }
      return prev;
    });
    startTransition(async () => { try { await deleteCard(cardId); } catch { /* ignore */ } });
  }, [startTransition]);

  const handleCardSaved = useCallback((cardId: string, patch: Partial<Card>) => {
    setColumns((prev) => {
      const updated = { ...prev };
      for (const key of COLUMN_ORDER) {
        const col = key as keyof Columns;
        const idx = (updated[col] as Card[]).findIndex((c) => c.id === cardId);
        if (idx !== -1) {
          const cards = [...(updated[col] as Card[])];
          cards[idx] = { ...cards[idx], ...patch };
          updated[col] = cards as typeof updated[typeof col];
          break;
        }
      }
      return updated;
    });
  }, []);

  const handleCardSubtasksSynced = useCallback((cardId: string, subtasks: Subtask[]) => {
    setColumns((prev) => {
      for (const key of COLUMN_ORDER) {
        const col = key as keyof Columns;
        const idx = (prev[col] as Card[]).findIndex((c) => c.id === cardId);
        if (idx !== -1) {
          if ((prev[col] as Card[])[idx].subtasks === subtasks) return prev;
          const cards = [...(prev[col] as Card[])];
          cards[idx] = { ...cards[idx], subtasks };
          return { ...prev, [col]: cards };
        }
      }
      return prev;
    });
  }, []);

  const freeForMe = (c: Card) => isFree(c, currentUserId, isMember);
  const mayMove = (c: Card) => isLoggedIn && c.source !== "github" && (isMember || c.assigneeId === currentUserId);
  const filtersEmpty = scope === "all" && !hasFilters;
  const nothing = onePlace && (
    <div className="px-2 py-12 text-center">
      <p className="mx-auto max-w-[46ch] text-[18px] leading-relaxed text-dark-slate">
        {hasFilters ? t("filtersEmpty") : tRoom(scope === "all" ? (isMember ? "emptyTeam" : "emptyVisitor") : scope === "mine" ? "emptyMine" : isMember ? "emptyFreeTeam" : "emptyFree")}
      </p>
      <div className="mt-5 flex justify-center">
        {hasFilters ? null
          : scope === "mine" ? freeCount > 0 && <button type="button" onClick={() => setScope("free")} className={LIGHT}>{tRoom("seeFree")}</button>
          : isMember ? <button type="button" onClick={() => openNewCard("TODO")} className={filtersEmpty ? MAIN : LIGHT}>{tRoom("new")}</button>
          : <Link href={`/projects/${projectSlug}/faq`} className={MAIN}>{tRoom("ask")}</Link>}
      </div>
    </div>
  );
  const board = (cols: Columns, lane?: string) => (
    <TaskBoard
      key={lane ?? "all"}
      view={[scope, filterQuery, filterCategory, filterPriority, filterAssignee, filterHelp, filterStep].join("|")}
      columns={cols}
      lane={lane}
      heading={lane && (lane === "none" ? t("uncategorized") : tShared(CATEGORY_LABEL_KEYS[lane]))}
      folded={(key) => (columnModes[key] ?? "normal") !== "normal"}
      onFold={(key, fold) => setColumnMode(key, fold ? "narrow" : "normal")}
      canDrag={mayMove}
      isFree={freeForMe}
      onOpen={setEditingCard}
      onNew={isMember ? (key) => openNewCard(key, !lane || lane === "none" ? null : lane) : undefined}
    />
  );
  const room = onePlace && (
    <>
      <TaskRoomBar
        intro={tRoom(isMember ? "introTeam" : freeCount > 0 ? "intro" : "introNone")}
        ask={!isMember && freeCount === 0 && totalCards > 0 ? `/projects/${projectSlug}/faq` : undefined}
        view={viewToggle}
        scope={scope}
        scopes={[{ key: "all", count: totalCards }, ...(currentUserId ? [{ key: "mine" as const, count: mineCount }] : []), { key: "free", count: freeCount }]}
        onScope={setScope}
        onNew={isMember ? () => openNewCard("TODO") : undefined}
        filters={{ query: filterQuery, category: filterCategory, priority: filterPriority, assignee: filterAssignee }}
        onFilters={(f) => {
          if (f.query !== undefined) setFilterQuery(f.query);
          if (f.category !== undefined) setFilterCategory(f.category);
          if (f.priority !== undefined) setFilterPriority(f.priority);
          if (f.assignee !== undefined) setFilterAssignee(f.assignee);
        }}
        members={members}
        help={{ on: filterHelp, count: helpCount, toggle: () => setFilterHelp((v) => !v) }}
        step={filterStep ? { label: t("stepFilter", { step: tStep(filterStep as Parameters<typeof tStep>[0]) }), clear: () => { setFilterStep(null); dropParam("steg"); } } : null}
        lanes={layout === "board" ? { on: swimlanesOn, toggle: () => setSwimlanesOn((v) => !v) } : null}
      />
      {layout === "list" ? (
        <TaskList columns={filteredColumns} finishes={finishes} roomForCheck={isMember} canCheck={mayMove} isFree={freeForMe} onOpen={setEditingCard} onCheck={checkFromList} empty={nothing} />
      ) : (
        <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
          {Object.values(filteredColumns).every((c) => c.length === 0) && !filtersEmpty ? nothing : (
            <div data-board-scroll className="relative overflow-x-auto pb-4">
              {swimlanes && Object.keys(swimlanes).length > 0 ? Object.entries(swimlanes).map(([lane, cols]) => board(cols, lane)) : board(filteredColumns)}
            </div>
          )}
          <OnBody>
            <DragOverlay>{activeCard && <div className="w-60 rotate-1 rounded-2xl bg-white px-3.5 py-3 text-[16px] font-semibold leading-snug text-dark-slate shadow-xl ring-2 ring-[var(--c)]" style={{ "--c": project.color } as CSSProperties}>{activeCard.title}</div>}</DragOverlay>
          </OnBody>
        </DndContext>
      )}
      {layout === "list" && !beside && (
        <TaskAside mine={scope === "mine" ? [] : allCards.filter((c) => isMine(c, currentUserId))} free={scope === "free" ? [] : allCards.filter(freeForMe)} onOpen={setEditingCard} onScope={setScope} />
      )}
    </>
  );

  return (
    <div>
      {moveError && (
        <div role="alert" className="fixed inset-x-4 bottom-20 z-40 mx-auto flex max-w-[560px] items-center gap-3 rounded-2xl bg-[#FDECE6] px-4 py-3 text-[15px] font-semibold text-[#1D2B26] shadow-lg">
          <span className="flex-1">{moveError}</span>
          <button type="button" onClick={() => setMoveError(null)} className="min-h-11 shrink-0 px-2 underline underline-offset-2">{t("dismiss")}</button>
        </div>
      )}
      {/* Where the person came from (?fran=, #840): a named way back. */}
      {backLink && (
        <Link ref={backLinkRef} href={backLink.href} className={`mb-2 inline-flex font-semibold hover:underline ${onePlace ? "min-h-11 items-center px-2 text-[15px] text-[var(--c)]" : "text-sm text-seagrass"}`}>
          ← {backLink.label}
        </Link>
      )}
      {room || <>
      {/* Toolbar: title+help, add button, filters centered, view toggle */}
      <div className="flex items-center gap-3 mb-2 flex-wrap">
        {leading}
        {isMember && (
          <button
            type="button"
            onClick={() => openNewCard("TODO")}
            className="flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-lg bg-coral text-white hover:bg-watermelon transition-colors shrink-0"
          >
            <span className="text-base leading-none font-light">+</span> {t("addCardButton")}
          </button>
        )}

        {/* Its own full-width row on a phone, so the filters never crowd the title or the add button. */}
        <div className="flex basis-full sm:basis-auto flex-1 items-center justify-start sm:justify-center gap-2 flex-wrap min-w-0">
          {scopes && currentUserId && (
            <div role="group" aria-label={t("scopeLabel")} className="flex overflow-hidden rounded-lg border border-gray-200 text-xs">
              {(["all", "mine", "free"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={scope === s}
                  onClick={() => setScope(s)}
                  className={`px-2.5 py-1.5 font-semibold transition-colors ${scope === s ? "bg-dark-slate text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}
                >
                  {s === "all" ? t("scopeAll") : s === "mine" ? t("scopeMine", { count: mineCount }) : t("scopeFree", { count: freeCount })}
                </button>
              ))}
            </div>
          )}
          {filterStep && (
            <span className="flex items-center gap-1 rounded-lg border border-action/40 bg-mint px-2.5 py-1 text-xs font-semibold text-action">
              {t("stepFilter", { step: tStep(filterStep as Parameters<typeof tStep>[0]) })}
              <button
                type="button"
                onClick={() => {
                  setFilterStep(null);
                  dropParam("steg");
                }}
                aria-label={t("stepFilterClear")}
                className="gt-control -my-2 -mr-2 flex items-center justify-center rounded-lg px-2"
              >
                ✕
              </button>
            </span>
          )}
          {(helpCount > 0 || filterHelp) && (
            <button
              type="button"
              aria-pressed={filterHelp}
              onClick={() => setFilterHelp((v) => !v)}
              className={`text-xs font-semibold rounded-lg px-2.5 py-1.5 border transition-colors ${filterHelp ? "bg-amber-600 border-amber-600 text-white" : "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100"}`}
            >
              ✋ {t("needsHelpFilter", { count: helpCount })}
            </button>
          )}
          {/* Category */}
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label={t("filterCategoryLabel")}
            className="text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white text-gray-700 focus:outline-none focus:border-blue-400"
          >
            <option value="">{t("allCategories")}</option>
            {Object.entries(CATEGORY_META).map(([key]) => (
              <option key={key} value={key}>{tShared(CATEGORY_LABEL_KEYS[key])}</option>
            ))}
          </select>

          {/* Priority */}
          <select
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            aria-label={t("filterPriorityLabel")}
            className="text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white text-gray-700 focus:outline-none focus:border-blue-400"
          >
            <option value="">{t("allPriorities")}</option>
            {Object.entries(PRIORITY_META).map(([key]) => (
              <option key={key} value={key}>{tShared(PRIORITY_LABEL_KEYS[key])}</option>
            ))}
          </select>

          {/* Assignee */}
          {members.length > 0 && (
            <select
              value={filterAssignee}
              onChange={(e) => setFilterAssignee(e.target.value)}
              aria-label={t("filterAssigneeLabel")}
              className="text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white text-gray-700 focus:outline-none focus:border-blue-400"
            >
              <option value="">{t("allAssignees")}</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.name ?? m.id}</option>
              ))}
            </select>
          )}

          {/* Search */}
          <input
            type="search"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchLabel")}
            className="text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white text-gray-700 placeholder-gray-400 focus:outline-none focus:border-blue-400 w-36"
          />

          {/* Clear + count */}
          {hasFilters && (
            <button
              type="button"
              onClick={() => { setFilterQuery(""); setFilterCategory(""); setFilterPriority(""); setFilterAssignee(""); setFilterHelp(false); if (filterStep) { setFilterStep(null); dropParam("steg"); } }}
              className="text-xs text-gray-400 hover:text-gray-700 underline transition-colors"
            >
              {t("clearFilters")}
            </button>
          )}
          {totalVisible !== null && (
            <span className="text-xs text-gray-400">{totalVisible}/{totalCards}</span>
          )}

          {layout === "board" && (
          <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={swimlanesOn}
              onChange={(e) => setSwimlanesOn(e.target.checked)}
              className="accent-seagrass"
            />
            {t("swimlanesToggle")}
          </label>
          )}
        </div>

        <HiddenColumnsMenu
          hiddenColumnKeys={hiddenColumnKeys}
          onShowColumn={(colKey) => setColumnMode(colKey, "normal")}
        />

        {viewToggle}
      </div>

      {layout === "list" ? (
        <KanbanListBody
          columns={filteredColumns}
          finishes={finishes}
          locale={locale}
          canCheck={(c) => isLoggedIn && c.source !== "github" && (isMember || c.assigneeId === currentUserId)}
          onOpenCard={setEditingCard}
          onCheck={checkFromList}
          emptyNote={
            scope === "free" ? t("scopeFreeEmpty") : scope === "mine" ? t("scopeMineEmpty") : hasFilters ? t("filtersEmpty") : null
          }
        />
      ) : (
      <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <div className="overflow-x-auto pb-4">
          {swimlanesOn && swimlanes && Object.keys(swimlanes).length > 0 ? (
            <div className="flex flex-col gap-6">
              {Object.entries(swimlanes).map(([laneKey, laneCols]) => (
                <div key={laneKey}>
                  <div
                    className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full mb-2 ${
                      laneKey === "none" ? "bg-gray-100 text-gray-500" : `${CATEGORY_META[laneKey].bg} ${CATEGORY_META[laneKey].text}`
                    }`}
                  >
                    {laneKey === "none" ? t("uncategorized") : tShared(CATEGORY_LABEL_KEYS[laneKey])}
                  </div>
                  <div className="flex gap-3 w-full">
                    {COLUMNS.filter((col) => columnModes[col.key] !== "hidden").map((col) => (
                      <KanbanColumn
                        key={`${laneKey}-${col.key}`}
                        col={col}
                        dropId={`${laneKey}:${col.key}`}
                        cards={laneCols[col.key as keyof Columns] as Card[]}
                        isLoggedIn={isLoggedIn}
                        isMember={isMember}
                        isLead={isLead}
                        currentUserId={currentUserId}
                        onOpenModal={isMember ? (colKey) => openNewCard(colKey, laneKey === "none" ? null : laneKey) : undefined}
                        onDelete={handleDelete}
                        onOpenCard={setEditingCard}
                        onAddCard={handleAdd}
                        mode={columnModes[col.key] ?? "normal"}
                        onSetMode={setColumnMode}
                        runningAI={runningAI}
                        onRunAI={handleRunAI}
                        onSubtasksChanged={handleCardSubtasksSynced}
                        onSaved={handleCardSaved}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : totalCards > 0 ? (
            <p className="text-sm text-gray-400 italic py-6 text-center">{t("noCardsMatchFilters")}</p>
          ) : (
            <div className="flex gap-3 w-full">
              {COLUMNS.filter((col) => columnModes[col.key] !== "hidden").map((col) => (
                <KanbanColumn
                  key={col.key}
                  col={col}
                  cards={filteredColumns[col.key as keyof Columns] as Card[]}
                  isLoggedIn={isLoggedIn}
                  isMember={isMember}
                  isLead={isLead}
                  currentUserId={currentUserId}
                  onOpenModal={isMember ? openNewCard : undefined}
                  onDelete={handleDelete}
                  onOpenCard={setEditingCard}
                  onAddCard={handleAdd}
                  mode={columnModes[col.key] ?? "normal"}
                  onSetMode={setColumnMode}
                  runningAI={runningAI}
                  onRunAI={handleRunAI}
                  onSubtasksChanged={handleCardSubtasksSynced}
                  onSaved={handleCardSaved}
                />
              ))}
            </div>
          )}
        </div>
        <OnBody>
        <DragOverlay>
          {activeCard && (
            <div className="bg-white border border-gray-200 rounded-lg p-3 shadow-xl rotate-1 w-72">
              <p className="text-sm font-medium text-gray-800">{activeCard.title}</p>
            </div>
          )}
        </DragOverlay>
        </OnBody>
      </DndContext>
      )}
      </>}

      <ChunkErrorBoundary>
        {editingCard && (asideSlot ? (ui: React.ReactElement) => createPortal(ui, asideSlot) : (ui: React.ReactElement) => ui)(
          isNewCard ? (
            <NewCardForm key="new" panel={!!asideSlot} card={editingCard} project={project} members={members} currentUserId={currentUserId} isLead={isLead} onClose={closeCard} onAdd={handleAdd} onOpen={(c) => { setIsNewCard(false); setEditingCard(c); }} />
          ) : (
            <TaskCard
              key={editingCard.id}
              panel={!!asideSlot}
              card={editingCard}
              project={project}
              members={members}
              currentUserId={currentUserId}
              isMember={isMember}
              isLead={isLead}
              mayOwn={mayOwn}
              onClose={closeCard}
              onSaved={handleCardSaved}
              onMoved={handleCardMoved}
              onPayout={payoutFromCard}
              onDelete={(cardId) => { handleDelete(cardId); setEditingCard(null); }}
              onAdd={handleAdd}
            />
          ),
        )}
      </ChunkErrorBoundary>

      {pendingDonePayout && (
        <TokenPayoutDialog
          card={pendingDonePayout.card}
          members={members}
          approverId={currentUserId}
          onConfirm={(overrides) => void confirmPayout(overrides)}
          onCancel={cancelPayout}
        />
      )}
    </div>
  );
}
