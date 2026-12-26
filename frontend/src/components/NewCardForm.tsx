"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { createCard } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/actions";
import CardDialog from "@/components/CardDialog";
import KanbanCardModalSubtasks from "@/components/KanbanCardModalSubtasks";
import { CARD_TEMPLATES, findCardTemplate } from "@/lib/cardTemplates";
import { CATEGORY_LABEL_KEYS } from "@/lib/kanbanCategories";
import { CATEGORY_META, PRIORITY_LABEL_KEYS, PRIORITY_META, toDateInput, type Card, type Member, type Subtask } from "./kanbanShared";

const RichTextEditor = dynamic(() => import("@/components/RichTextEditor"), { ssr: false });
const SELECT = "border border-gray-200 rounded-md px-2 py-1 text-sm text-gray-700 focus:outline-none focus:border-blue-400 bg-white";

// The form for a new card on the board. A card that exists opens as TaskCard (#990).
export default function NewCardForm({ card, members, isLead, panel = false, onClose, onAdd }: {
  card: Card;
  members: Member[];
  isLead: boolean;
  panel?: boolean;
  onClose: () => void;
  onAdd?: (card: Card) => void;
}) {
  const tCard = useTranslations("KanbanCardModal");
  const tShared = useTranslations("KanbanShared");
  const tTpl = useTranslations("CardTemplates");
  // Mallar för kort (#479): which template filled in this card, if any.
  const [templateKey, setTemplateKey] = useState<string | null>(null);
  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description ?? "");
  const [priority, setPriority] = useState(card.priority);
  const [category, setCategory] = useState(card.category ?? "");
  const [assigneeId, setAssigneeId] = useState(card.assigneeId ?? "");
  const [startDate, setStartDate] = useState(toDateInput(card.startDate));
  const [dueDate, setDueDate] = useState(toDateInput(card.dueDate));
  const [subtasks, setSubtasks] = useState<Subtask[]>(card.subtasks ?? []);
  // Here and not in the list: save() also takes what is typed but not added yet.
  const [newSubtask, setNewSubtask] = useState("");

  // Fills the new card from a template; everything stays editable. Choosing
  // "Blank" empties what the last template filled in.
  function applyTemplate(key: string | null) {
    const tpl = findCardTemplate(key);
    setTemplateKey(tpl?.key ?? null);
    if (!tpl) {
      setTitle("");
      setDescription("");
      setCategory("");
      setSubtasks([]);
      return;
    }
    const subtaskTitles = tTpl.raw(`${tpl.key}.subtasks`) as string[];
    setTitle(tTpl(`${tpl.key}.title` as Parameters<typeof tTpl>[0]));
    setDescription(tTpl.raw(`${tpl.key}.description`) as string);
    setCategory(tpl.category);
    setSubtasks(subtaskTitles.map((title, i) => ({ id: `temp-${tpl.key}-${i}`, title, done: false, order: i })));
  }

  function save() {
    if (!title.trim() || !category) return;
    const titles = [...subtasks.map((s) => s.title), newSubtask.trim()].filter(Boolean);
    // No optimistic append under a temp id — that raced the SSE broadcast and
    // showed up as a second, avatar-less card. The real card comes from the
    // action's answer and from the broadcast; the board upserts by id.
    createCard(
      card.projectSlug,
      title.trim(),
      card.column,
      description.trim() || undefined,
      dueDate || undefined,
      priority,
      assigneeId || undefined,
      startDate || undefined,
      titles.length ? titles : undefined,
      category,
      undefined,
      templateKey ?? undefined,
    )
      .then((r) => { if (r?.card) onAdd?.({ ...r.card, projectSlug: card.projectSlug } as Card); })
      .catch(() => alert(tCard("createCardError")));
    onClose();
  }

  return (
    <CardDialog label={title || tCard("newCardBadge")} panel={panel} onClose={onClose}>
      <div className="flex items-center justify-between px-6 py-3 border-b border-gray-100 shrink-0">
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{tCard("newCardBadge")}</span>
        <button type="button" onClick={onClose} aria-label={tCard("closeAria")} className="-mr-2 flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 transition-colors text-xl leading-none">×</button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 pt-3 pb-5 space-y-1">
          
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
        
        <textarea
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          rows={1}
          className="w-full [field-sizing:content] text-lg font-semibold text-gray-900 resize-none border-0 border-b border-transparent hover:border-gray-200 focus:border-blue-400 outline-none bg-white placeholder-gray-300 focus:ring-0 leading-tight transition-colors"
          placeholder={tCard("titlePlaceholder")}
        />

        <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-y-3 gap-x-3 text-sm [&_select]:max-w-full [&_input]:max-w-full">
          <span className="text-gray-400 pt-1">{tCard("priorityLabel")}</span>
          {isLead ? (
            <div>
              <select value={priority} onChange={(e) => setPriority(e.target.value)} className={SELECT}>
                {Object.entries(PRIORITY_META).map(([k, v]) => (
                  <option key={k} value={k}>{tCard("priorityOptionTokens", { label: tShared(PRIORITY_LABEL_KEYS[k]), tokens: v.tokenValue })}</option>
                ))}
              </select>
            </div>
          ) : (
            <p className="text-sm text-gray-400 pt-1">
              {tCard("priorityDisplay", { label: PRIORITY_META[priority] ? tShared(PRIORITY_LABEL_KEYS[priority]) : priority, tokens: PRIORITY_META[priority]?.tokenValue })}
            </p>
          )}

          <span className="text-gray-400 pt-2">{tCard("categoryLabel")}<span className="text-red-400"> {tCard("categoryRequiredMark")}</span></span>
          <div>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(CATEGORY_META).map(([key, meta]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={category === key}
                  onClick={() => setCategory(key)}
                  style={category === key ? { backgroundColor: meta.hex + "22", borderColor: meta.hex, color: meta.hex } : {}}
                  className={`text-xs font-medium px-2.5 py-1 rounded-full border transition-colors ${category === key ? "" : "border-gray-200 text-gray-400 hover:border-gray-300"}`}
                >
                  {tShared(CATEGORY_LABEL_KEYS[key])}
                </button>
              ))}
            </div>
            {!category && <p className="text-xs text-red-400 mt-1">{tCard("categoryRequiredHint")}</p>}
          </div>

          <span className="text-gray-400 pt-1">{tCard("assigneeLabel")}</span>
          <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={SELECT}>
            <option value="">{tCard("assigneeNoneOption")}</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name ?? m.id}</option>)}
          </select>

          <span className="text-gray-400 pt-1">{tCard("startDateLabel")}</span>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={SELECT} />
          <span className="text-gray-400 pt-1">{tCard("dueDateLabel")}</span>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={SELECT} />
        </div>

        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">{tCard("descriptionLabel")}</p>
          <RichTextEditor content={description} onChange={setDescription} />
        </div>

        <KanbanCardModalSubtasks
          subtasks={subtasks}
          onChange={setSubtasks}
          newSubtaskInput={newSubtask}
          onNewSubtaskInputChange={setNewSubtask}
          canEdit
          isNew
          cardId={card.id}
          currentUserId={null}
          canDeleteSubtask={() => true}
        />
      </div>

      <div className="flex items-center gap-3 px-6 py-4 border-t border-gray-100 shrink-0">
        <button
          type="button"
          onClick={save}
          disabled={!title.trim() || !category}
          title={!category ? tCard("categoryRequiredTitle") : undefined}
          className="bg-seagrass text-white text-sm font-medium px-5 py-2 rounded-lg hover:bg-seagrass/80 disabled:opacity-40 transition-colors"
        >
          {tCard("saveButtonCreate")}
        </button>
        <button type="button" onClick={onClose} className="text-sm font-medium text-gray-500 px-4 py-2 rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors">
          {tCard("cancelButton")}
        </button>
      </div>
    </CardDialog>
  );
}
