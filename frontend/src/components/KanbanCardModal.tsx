"use client";

import React, { useState, useEffect, useRef, useTransition } from "react";
import { CARD_TEMPLATES, findCardTemplate } from "@/lib/cardTemplates";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { stepHref } from "@/lib/phaseProgress";
import type { ProjectPhaseValue } from "@/lib/projectPhase";
import { Link } from "@/i18n/navigation";
import {
  createCard,
  updateCard,
  claimCard,
  abandonCard,
  setCardOpenToPublic,
} from "@/app/[locale]/projects/[slug]/(workspace)/kanban/actions";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import GithubCardMeta, { isGithubCard } from "@/components/GithubCardMeta";
import KanbanCardModalComments from "@/components/KanbanCardModalComments";
import KanbanCardModalSubtasks from "@/components/KanbanCardModalSubtasks";
import KanbanCardModalFooter from "@/components/KanbanCardModalFooter";
import KanbanCardHandIn from "@/components/KanbanCardHandIn";
import CardHelpToggle from "@/components/CardHelpToggle";
import CardAwaitingDecision from "@/components/CardAwaitingDecision";
import FirstTaskEditor from "@/components/FirstTaskEditor";
import {
  CATEGORY_META,
  PRIORITY_META,
  PRIORITY_LABEL_KEYS,
  toDateInput,
  type Card,
  type Member,
  type Subtask,
} from "./kanbanShared";
import { CATEGORY_LABEL_KEYS } from "@/lib/kanbanCategories";
import { COLUMN_LABEL_KEYS } from "@/lib/kanbanColumns";
import { DISPLAY_PHASES, getChecklistForPhase } from "@/lib/projectPhase";

// The phase/step select encodes both in one value: "" = no phase,
// "PILOT" = the whole phase, "PILOT:core_team_formed" = a step in it.
const stepValue = (phase?: string | null, stepKey?: string | null) => (phase ? (stepKey ? `${phase}:${stepKey}` : phase) : "");
function parseStepValue(v: string) {
  const [phase, stepKey] = v.split(":");
  return { phase: phase || null, stepKey: stepKey || null };
}

const RichTextEditor = dynamic(() => import("@/components/RichTextEditor"), { ssr: false });

function CardDetailModalImpl({
  card,
  members,
  isLoggedIn,
  currentUserId,
  isMember,
  isLead,
  onClose,
  onSaved,
  onDelete,
  onHandIn,
  onSubtaskAdded,
  onSubtasksChanged,
  isNew,
  onAdd,
  panel = false,
}: {
  // In the three-column workspace's right column (#840): no overlay, no
  // focus trap, the board stays usable beside it.
  panel?: boolean;
  card: Card;
  members: Member[];
  isLoggedIn: boolean;
  currentUserId: string | null;
  isMember: boolean;
  isLead: boolean;
  onClose: () => void;
  onSaved: (cardId: string, patch: Partial<Card>) => void;
  onDelete: (cardId: string) => void;
  // Sends the card to Review for whoever has it but can't approve it.
  onHandIn?: (cardId: string) => void;
  onSubtaskAdded?: (cardId: string, subtask: Subtask) => void;
  onSubtasksChanged?: (cardId: string, subtasks: Subtask[]) => void;
  isNew?: boolean;
  onAdd?: (card: Card) => void;
}) {
  const t = useTranslations("Kanban");
  const tCard = useTranslations("KanbanCardModal");
  const tShared = useTranslations("KanbanShared");
  const tPhase = useTranslations("ProjectPhase");
  const tStep = useTranslations("ProjectPhaseChecklist");
  const tTpl = useTranslations("CardTemplates");
  // Mallar för kort (#479): which template filled in this new card, if any.
  const [templateKey, setTemplateKey] = useState<string | null>(null);
  const [title, setTitle] = useState(card.title);
  const initialStep = stepValue(card.phase, card.stepKey);
  const [step, setStep] = useState(initialStep);
  const [description, setDescription] = useState(card.description ?? "");
  const [priority, setPriority] = useState(card.priority);
  const [category, setCategory] = useState(card.category ?? "");
  const [assigneeId, setAssigneeId] = useState(card.assigneeId ?? "");
  const [startDate, setStartDate] = useState(toDateInput(card.startDate));
  const [dueDate, setDueDate] = useState(toDateInput(card.dueDate));
  const [localSubtasks, setLocalSubtasks] = useState<Subtask[]>(card.subtasks ?? []);
  // Lifted out of KanbanCardModalSubtasks (which otherwise owns all
  // subtask-widget-local state) specifically because save()'s isNew path
  // below needs to fold in whatever's typed but not yet added.
  const [newSubtaskInput, setNewSubtaskInput] = useState("");
  const subtasksMountedRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    dialogRef.current?.focus();
    // Tab stays in the dialog while it's open (not in the side panel, where
    // the board beside it stays reachable).
    const trap = (e: KeyboardEvent) => {
      const d = dialogRef.current;
      if (e.key !== "Tab" || !d || panel) return;
      const items = [...d.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[contenteditable="true"],[tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === d)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !d.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      if (opener?.isConnected) opener.focus();
    };
    // Once per opening: the board keys the card, so `panel` never changes for a mounted one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!subtasksMountedRef.current) { subtasksMountedRef.current = true; return; }
    onSubtasksChanged?.(card.id, localSubtasks);
  }, [localSubtasks, card.id, onSubtasksChanged]);
  const [openToPublic, setOpenToPublic] = useState(!!card.openToPublic);
  const [cardAssigneeId, setCardAssigneeId] = useState(card.assigneeId ?? null);
  // An assignee who isn't a member (the AI user, a claimant, someone chosen for
  // a first task): kept as an option so the select can show and keep them.
  const [extraAssignee, setExtraAssignee] = useState<Member | null>(
    card.assignee && card.assigneeId && !members.some((m) => m.id === card.assigneeId) ? card.assignee : null,
  );
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimPending, setClaimPending] = useState(false);
  const [, startTransition] = useTransition();

  // Cards mirrored from GitHub are read-only: GitHub owns the title, state and
  // column, so any edit here would be reverted by the next sync. Comments and
  // likes stay available — they are local and never leave the app.
  const isGithub = isGithubCard(card);
  const canEdit = isLoggedIn && !isGithub;
  const canDelete = (currentUserId === card.createdById || isLead) && !isGithub;
  const canDeleteSubtask = (s: Subtask) => !isGithub && (currentUserId === card.createdById || isLead || s.id.startsWith("temp-"));
  const isClaimant = openToPublic && !!currentUserId && cardAssigneeId === currentUserId;
  const canInteractWithCard = isMember || isClaimant;

  const claimErrorKeys: Record<string, string> = {
    "This task is not open for public claiming": "claimErrorNotOpen",
    "This task is already done": "claimErrorDone",
    "Someone already claimed this task": "claimErrorAlreadyClaimed",
    "Members should assign themselves via the card editor": "claimErrorMember",
    "Not your claimed task": "abandonErrorNotYours",
  };
  function translateClaimError(error: string): string {
    const key = claimErrorKeys[error];
    return key ? t(key) : error;
  }

  async function handleClaim() {
    setClaimPending(true);
    setClaimError(null);
    const result = await claimCard(card.id);
    if (result && "error" in result && result.error) {
      setClaimError(translateClaimError(result.error));
    } else if (result && "card" in result && result.card) {
      setCardAssigneeId(result.card.assigneeId ?? null);
      onSaved(card.id, { assigneeId: result.card.assigneeId ?? null, claimedAt: result.card.claimedAt ?? null });
    }
    setClaimPending(false);
  }

  async function handleAbandon() {
    setClaimPending(true);
    setClaimError(null);
    const result = await abandonCard(card.id);
    if (result && "error" in result && result.error) {
      setClaimError(translateClaimError(result.error));
    } else {
      setCardAssigneeId(null);
      onSaved(card.id, { assigneeId: null, claimedAt: null });
    }
    setClaimPending(false);
  }

  async function handleToggleOpenToPublic(next: boolean) {
    setOpenToPublic(next);
    onSaved(card.id, { openToPublic: next });
    const result = await setCardOpenToPublic(card.id, next);
    if (result && "error" in result && result.error) {
      setOpenToPublic(!next);
      onSaved(card.id, { openToPublic: !next });
    }
  }

  const columnLabel = COLUMN_LABEL_KEYS[card.column] ? tShared(COLUMN_LABEL_KEYS[card.column]) : card.column;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  // Fills the new card from a template; everything stays editable. Choosing
  // "Blank" empties what the last template filled in.
  function applyTemplate(key: string | null) {
    const tpl = findCardTemplate(key);
    setTemplateKey(tpl?.key ?? null);
    if (!tpl) {
      setTitle("");
      setDescription("");
      setCategory("");
      setLocalSubtasks([]);
      return;
    }
    const subtaskTitles = tTpl.raw(`${tpl.key}.subtasks`) as string[];
    setTitle(tTpl(`${tpl.key}.title` as Parameters<typeof tTpl>[0]));
    setDescription(tTpl.raw(`${tpl.key}.description`) as string);
    setCategory(tpl.category);
    setLocalSubtasks(subtaskTitles.map((title, i) => ({ id: `temp-${tpl.key}-${i}`, title, done: false, order: i })));
  }

  function save() {
    if (!title.trim()) return;
    if (isNew && !category) return;
    if (isNew) {
      const pendingSubtask = newSubtaskInput.trim();
      const allSubtasks = pendingSubtask
        ? [...localSubtasks, { id: `temp-${Date.now()}`, title: pendingSubtask, done: false, order: localSubtasks.length }]
        : localSubtasks;
      const subtaskTitles = allSubtasks.map((s) => s.title).filter(Boolean);
      // No optimistic append under a temp id — that raced the SSE broadcast
      // and showed up as a second, avatar-less card. The real card comes
      // from the action's answer and from the broadcast; the board upserts
      // by id, so whichever arrives first wins and the other just replaces it.
      createCard(
        card.projectSlug,
        title.trim(),
        card.column,
        description.trim() || undefined,
        dueDate || undefined,
        priority,
        assigneeId || undefined,
        startDate || undefined,
        subtaskTitles.length ? subtaskTitles : undefined,
        category || undefined,
        undefined,
        templateKey ?? undefined,
      )
        .then((r) => { if (r?.card) onAdd?.({ ...r.card, projectSlug: card.projectSlug } as Card); })
        .catch(() => alert(tCard("createCardError")));
    } else {
      startTransition(async () => {
        try {
          await updateCard(card.id, {
            title: title.trim(),
            description: description.trim() || null,
            priority,
            category: category || null,
            assigneeId: assigneeId || null,
            startDate: startDate || null,
            dueDate: dueDate || null,
            ...(step !== initialStep ? { step: parseStepValue(step) } : {}),
          });
        } catch { /* server error — optimistic update stays, page won't crash */ }
      });
      onSaved(card.id, {
        title: title.trim(),
        description: description.trim() || null,
        priority,
        category: category || null,
        assigneeId: assigneeId || null,
        ...parseStepValue(step),
      });
    }
    onClose();
  }

  return (
    <div className={panel ? "contents" : "fixed inset-0 z-50 flex items-center justify-center"}>
      {!panel && <div className="absolute inset-0 bg-black/30 backdrop-blur-[1px]" onClick={onClose} />}
      {/* A real dialog (L4 read-through 19 Dec): announced as one, focus moves
          into it when it opens and back when it closes. In the side panel a
          named region instead, beside the board. */}
      <div
        ref={dialogRef}
        role={panel ? "region" : "dialog"}
        aria-modal={panel ? undefined : "true"}
        aria-label={card.title || tCard("newCardBadge")}
        tabIndex={-1}
        className={
          panel
            ? "relative bg-white w-full max-h-[calc(100vh-2.5rem)] flex flex-col rounded-xl border border-[#E2E2E0] outline-none focus-visible:ring-2 focus-visible:ring-seagrass"
            : "relative bg-white w-full max-w-2xl max-h-[90vh] shadow-2xl flex flex-col rounded-xl mx-4 outline-none"
        }
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-gray-100 shrink-0">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{isNew ? tCard("newCardBadge") : columnLabel}</span>
          <button onClick={onClose} aria-label={tCard("closeAria")} className="-mr-2 flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 transition-colors text-xl leading-none">×</button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 pt-3 pb-5 space-y-1">
          {isGithub && (
            <div className="rounded-lg bg-dark-slate/5 px-3 py-2 mb-2 text-xs text-dark-slate/70">
              {tCard("githubMirroredNotice")}
              <GithubCardMeta card={card} />
            </div>
          )}

          {isNew && canEdit && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-gray-400">{tTpl("heading")}</span>
              {CARD_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => applyTemplate(tpl.key)}
                  aria-pressed={templateKey === tpl.key}
                  className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${templateKey === tpl.key ? "border-coral bg-coral/10 font-semibold text-dark-slate" : "border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50"}`}
                >
                  {tTpl(`${tpl.key}.name` as Parameters<typeof tTpl>[0])}
                </button>
              ))}
              {templateKey && (
                <button type="button" onClick={() => applyTemplate(null)} className="rounded-full px-2 py-1 text-xs text-gray-400 hover:text-gray-700">
                  {tTpl("clear")}
                </button>
              )}
            </div>
          )}

          {!isNew && !isGithub && !isLead && onHandIn && !!currentUserId && cardAssigneeId === currentUserId && ["TODO", "IN_PROGRESS", "REVIEW"].includes(card.column) && (
            <KanbanCardHandIn
              card={card}
              openSubtasks={localSubtasks.filter((s) => !s.done).length}
              onSaved={(patch) => onSaved(card.id, patch)}
              // save() keeps what was changed in the other fields and closes.
              onHandIn={() => { save(); onHandIn(card.id); }}
            />
          )}

          {/* Title */}
          <textarea
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={!canEdit}
            rows={1}
            className="w-full [field-sizing:content] text-lg font-semibold text-gray-900 resize-none border-0 border-b border-transparent hover:border-gray-200 focus:border-blue-400 outline-none bg-white placeholder-gray-300 focus:ring-0 leading-tight transition-colors"
            placeholder={tCard("titlePlaceholder")}
          />

          {/* Metadata grid */}
          <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-y-3 gap-x-3 text-sm [&_select]:max-w-full [&_input]:max-w-full">
            <span className="text-gray-400 pt-1">{tCard("priorityLabel")}</span>
            {isLead ? (
              <div>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  disabled={!canEdit}
                  className="border border-gray-200 rounded-md px-2 py-1 text-sm text-gray-700 focus:outline-none focus:border-blue-400 bg-white disabled:opacity-60"
                >
                  {Object.entries(PRIORITY_META).map(([k, v]) => (
                    <option key={k} value={k}>{tCard("priorityOptionTokens", { label: tShared(PRIORITY_LABEL_KEYS[k]), tokens: v.tokenValue })}</option>
                  ))}
                </select>
                {card.priorityLockedAt && !isNew && (
                  <p className="text-xs text-gray-400 mt-1">
                    {tCard("priorityLockedNotice")}
                  </p>
                )}
              </div>
            ) : card.priorityLockedAt && !isNew ? (
              <div className="flex items-center gap-1.5 text-sm text-gray-500 pt-1" title={tCard("priorityLockedTooltip")}>
                <svg className="w-3.5 h-3.5 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                <span>{tCard("priorityLockedDisplay", { label: PRIORITY_META[priority] ? tShared(PRIORITY_LABEL_KEYS[priority]) : priority, tokens: card.lockedTokenValue ?? PRIORITY_META[priority]?.tokenValue })}</span>
              </div>
            ) : (
              <p className="text-sm text-gray-400 pt-1">
                {tCard("priorityDisplay", { label: PRIORITY_META[priority] ? tShared(PRIORITY_LABEL_KEYS[priority]) : priority, tokens: PRIORITY_META[priority]?.tokenValue })}
              </p>
            )}

            <span className="text-gray-400 pt-2">{tCard("categoryLabel")}{isNew && <span className="text-red-400"> {tCard("categoryRequiredMark")}</span>}</span>
            <div>
            <div className="flex flex-wrap gap-1.5">
              {!isNew && (
                <button
                  type="button"
                  onClick={() => canEdit && setCategory("")}
                  className={`text-xs font-medium px-2.5 py-1 rounded-full border transition-colors ${
                    !category ? "border-gray-400 bg-gray-100 text-gray-600" : "border-gray-200 text-gray-400 hover:border-gray-300"
                  }`}
                >
                  {tCard("categoryNone")}
                </button>
              )}
              {Object.entries(CATEGORY_META).map(([key, meta]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => canEdit && setCategory(category === key && !isNew ? "" : key)}
                  style={category === key ? { backgroundColor: meta.hex + "22", borderColor: meta.hex, color: meta.hex } : {}}
                  className={`text-xs font-medium px-2.5 py-1 rounded-full border transition-colors ${
                    category === key ? "" : "border-gray-200 text-gray-400 hover:border-gray-300"
                  }`}
                >
                  {tShared(CATEGORY_LABEL_KEYS[key])}
                </button>
              ))}
            </div>
            {isNew && !category && (
              <p className="text-xs text-red-400 mt-1">{tCard("categoryRequiredHint")}</p>
            )}
            </div>

            {/* New cards get the project's current phase on the server. */}
            {!isNew && (
              <>
                <span className="text-gray-400 pt-1">{tCard("stepLabel")}</span>
                {canEdit && isMember ? (
                  <select
                    value={step}
                    onChange={(e) => setStep(e.target.value)}
                    className="border border-gray-200 rounded-md px-2 py-1 text-sm text-gray-700 focus:outline-none focus:border-blue-400 bg-white max-w-full"
                  >
                    <option value="">{tCard("stepNone")}</option>
                    {DISPLAY_PHASES.map((p) => (
                      <optgroup key={p.value} label={tPhase(p.value)}>
                        <option value={p.value}>{tPhase(p.value)} — {tCard("stepPhaseOnly")}</option>
                        {getChecklistForPhase(p.value).map((i) => (
                          <option key={i.key} value={`${p.value}:${i.key}`}>{tPhase(p.value)} — {tStep(i.key as Parameters<typeof tStep>[0])}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                ) : (
                  <p className="text-sm text-gray-500 pt-1">
                    {card.phase
                      ? [tPhase(card.phase), card.stepKey ? tStep(card.stepKey as Parameters<typeof tStep>[0]) : null].filter(Boolean).join(" — ")
                      : tCard("stepNone")}
                  </p>
                )}
                {/* The way to the step the card is work for (#840). */}
                {!isNew && card.phase && card.stepKey && (
                  <>
                    <span aria-hidden />
                    <Link
                      href={stepHref(card.projectSlug, card.phase as ProjectPhaseValue, { key: card.stepKey })}
                      className="-mt-1 text-sm font-medium text-seagrass hover:underline"
                    >
                      {tCard("openStep", { step: tStep(card.stepKey as Parameters<typeof tStep>[0]) })} →
                    </Link>
                  </>
                )}
              </>
            )}

            <span className="text-gray-400 pt-1">{tCard("assigneeLabel")}</span>
            {isMember || isNew ? (
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                disabled={!canEdit}
                className="border border-gray-200 rounded-md px-2 py-1 text-sm text-gray-700 focus:outline-none focus:border-blue-400 bg-white disabled:opacity-60"
              >
                <option value="">{tCard("assigneeNoneOption")}</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name ?? m.id}</option>
                ))}
                {/* The assignee may not be a member (GoodTribes' AI user, or someone
                    who claimed an open card): keep them selectable, or saving
                    would silently clear who the card is assigned to. */}
                {extraAssignee && (
                  <option value={extraAssignee.id}>{extraAssignee.name ?? extraAssignee.id}</option>
                )}
              </select>
            ) : openToPublic && !cardAssigneeId && canEdit ? (
              <div>
                <button
                  type="button"
                  onClick={handleClaim}
                  disabled={claimPending}
                  className="text-sm font-medium text-white bg-seagrass px-3 py-1.5 rounded-lg hover:bg-seagrass/80 disabled:opacity-50 transition-colors"
                >
                  {claimPending ? t("claimButtonPending") : t("claimButton")}
                </button>
                {claimError && <p className="text-xs text-red-500 mt-1">{claimError}</p>}
              </div>
            ) : isClaimant ? (
              <div>
                <p className="text-sm text-gray-700">{t("claimedByYou")}</p>
                <button
                  type="button"
                  onClick={handleAbandon}
                  disabled={claimPending}
                  className="text-xs font-medium text-gray-400 hover:text-red-500 transition-colors mt-1"
                >
                  {claimPending ? t("abandonButtonPending") : t("abandonButton")}
                </button>
                {claimError && <p className="text-xs text-red-500 mt-1">{claimError}</p>}
              </div>
            ) : (
              <p className="text-sm text-gray-400 pt-1">
                {card.assignee?.name
                  ?? (openToPublic && !cardAssigneeId
                    ? t("claimedLoginPrompt")
                    : openToPublic
                    ? t("openTaskTooltipClaimed")
                    : t("noAssignee"))}
              </p>
            )}

            {isLead && (
              <>
                <span className="text-gray-400 pt-1">{t("openToPublicLabel")}</span>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={openToPublic}
                    onChange={(e) => handleToggleOpenToPublic(e.target.checked)}
                    disabled={isNew}
                    className="w-4 h-4 accent-seagrass"
                  />
                  <span className="text-xs text-gray-500">{t("openToPublicHelp")}</span>
                </label>
                {openToPublic && !isNew && card.source !== "github" && (
                  <FirstTaskEditor
                    card={card}
                    onSaved={(patch) => {
                      onSaved(card.id, patch);
                      if (patch.assignee) {
                        if (!members.some((m) => m.id === patch.assignee!.id)) setExtraAssignee(patch.assignee);
                        setAssigneeId(patch.assignee.id);
                        setCardAssigneeId(patch.assignee.id);
                      }
                    }}
                  />
                )}
              </>
            )}

            {!isNew && card.source !== "github" && card.column !== "DONE" && (isMember || (openToPublic && cardAssigneeId === currentUserId)) && (
              <CardHelpToggle card={card} onSaved={(patch) => onSaved(card.id, patch)} />
            )}
            {/* Shown to whoever may work on the card, and (read only) to anyone who sees it while it waits. */}
            {!isNew && card.source !== "github" && <CardAwaitingDecision card={card} onSaved={(patch) => onSaved(card.id, patch)} />}

            <span className="text-gray-400 pt-1">{tCard("startDateLabel")}</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              disabled={!canEdit}
              className="border border-gray-200 rounded-md px-2 py-1 text-sm text-gray-700 focus:outline-none focus:border-blue-400 disabled:opacity-60"
            />

            <span className="text-gray-400 pt-1">{tCard("dueDateLabel")}</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              disabled={!canEdit}
              className="border border-gray-200 rounded-md px-2 py-1 text-sm text-gray-700 focus:outline-none focus:border-blue-400 disabled:opacity-60"
            />
          </div>

          {/* Description */}
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">{tCard("descriptionLabel")}</p>
            {canEdit ? (
              <RichTextEditor content={description} onChange={setDescription} />
            ) : description ? (
              <div
                className="prose prose-sm max-w-none text-gray-700"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(description) }}
              />
            ) : (
              <p className="text-sm text-gray-300 italic">{tCard("descriptionEmpty")}</p>
            )}
          </div>

          {/* Subtasks */}
          <KanbanCardModalSubtasks
            subtasks={localSubtasks}
            onChange={setLocalSubtasks}
            newSubtaskInput={newSubtaskInput}
            onNewSubtaskInputChange={setNewSubtaskInput}
            canEdit={canEdit}
            isNew={isNew}
            cardId={card.id}
            currentUserId={currentUserId}
            canDeleteSubtask={canDeleteSubtask}
            onSubtaskAdded={onSubtaskAdded}
            onAdd={onAdd}
          />

          {/* Comments */}
          {!isNew && (
            <KanbanCardModalComments
              cardId={card.id}
              initialComments={card.comments ?? []}
              initialLiked={!!card.likedByMe}
              initialLikeCount={card.likeCount ?? 0}
              isLoggedIn={isLoggedIn}
              currentUserId={currentUserId}
              canInteractWithCard={canInteractWithCard}
              onSaved={onSaved}
            />
          )}
        </div>

        {/* Footer */}
        <KanbanCardModalFooter
          isLoggedIn={isLoggedIn}
          canDelete={canDelete}
          canSave={!!title.trim() && !(isNew && !category)}
          saveDisabledTitle={isNew && !category ? tCard("categoryRequiredTitle") : undefined}
          isNew={isNew}
          onSave={save}
          onClose={onClose}
          onConfirmDelete={() => { onDelete(card.id); onClose(); }}
        />
      </div>
    </div>
  );
}

export const CardDetailModal = React.memo(CardDetailModalImpl);
