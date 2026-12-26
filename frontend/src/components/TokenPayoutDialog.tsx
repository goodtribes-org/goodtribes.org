"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { isForOthers } from "@/lib/microTask";
import { cardCompletionPayouts } from "@/lib/payoutMath";
import { getPriorityTokenValue } from "@/lib/priorityTokens";
import type { Card, Member } from "./kanbanShared";
import type { MoveOverrides } from "@/lib/kanbanMove";

function fmt(tokens: number) {
  return Math.round(tokens * 10) / 10;
}

// Shown before a card actually lands in Done — previews exactly who gets
// paid and lets the approving lead reassign a subtask (or the fallback
// assignee) to the right person before any tokens actually mint, since
// awarding then reversing is more disruptive than just getting it right
// up front (see reverseCardTokens in lib/tokens.ts for the reversal path).
export function TokenPayoutDialog({
  card,
  members: team,
  approverId,
  onConfirm,
  onCancel,
}: {
  card: Card;
  members: Member[];
  /** The lead approving the card: no approver bonus for their own work (#918). */
  approverId: string | null;
  onConfirm: (overrides: MoveOverrides) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("TokenPayoutDialog");
  // A helper who took an open task isn't in the team's list (#980), but is
  // the one being paid, so they must be shown and stay selected.
  const helper = card.assignee;
  const members = (helper && !team.some((m) => m.id === helper.id) ? [...team, helper] : team).filter((m) => m.id === card.assigneeId || !isForOthers(card, m.id));
  const tokenValue = card.lockedTokenValue ?? getPriorityTokenValue(card.priority);
  const subtasks = card.subtasks ?? [];
  const hasSubtasks = subtasks.length > 0;

  const [subtaskAssignees, setSubtaskAssignees] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(subtasks.map((s) => [s.id, s.completedById ?? null]))
  );
  const [fallbackAssigneeId, setFallbackAssigneeId] = useState<string | null>(card.assigneeId);

  const previewSubtasks = subtasks.map((s) => ({ completedById: subtaskAssignees[s.id] ?? null }));
  // The same payouts the move mints (cardCompletionPayouts): neither bonus
  // is paid to someone for their own work (#918).
  const payouts = cardCompletionPayouts({
    title: card.title,
    tokenValue,
    subtasks: previewSubtasks,
    assigneeId: fallbackAssigneeId,
    createdById: card.createdById,
    approverId: approverId ?? "",
    viaAssistantUserId: card.viaAssistantUserId,
    forManyFromId: card.forManyFromId,
  });
  const payees = payouts.filter((p) => p.kind === "work");
  const creatorBonus = payouts.find((p) => p.kind === "creator");
  const approverBonus = payouts.find((p) => p.kind === "approver");

  function memberName(userId: string) {
    return members.find((m) => m.id === userId)?.name ?? t("unknownMember");
  }

  // Opens over a task card too: the keyboard comes here, and back afterwards.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    box.current?.focus();
    return () => { if (opener?.isConnected) opener.focus(); };
  }, []);
  // Before the task card behind it hears the key.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        return onCancel();
      }
      const d = box.current;
      if (e.key !== "Tab" || !d) return;
      const items = [...d.querySelectorAll<HTMLElement>("select,button")];
      const first = items[0], last = items[items.length - 1], at = document.activeElement;
      if (e.shiftKey ? at === first || at === d : at === last || !d.contains(at)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onCancel]);

  // Someone's own card of a task several people do pays them alone (#1010).
  const fixed = !!card.forManyFromId;
  function handleConfirm() {
    const overrides: MoveOverrides = {};
    if (fixed) return onConfirm(overrides);
    if (hasSubtasks) {
      overrides.subtaskCompletedBy = subtaskAssignees;
    } else {
      overrides.assigneeId = fallbackAssigneeId;
    }
    onConfirm(overrides);
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onCancel}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={t("title")}
        tabIndex={-1}
        data-payout-dialog
        className="outline-none bg-white rounded-xl shadow-xl max-w-md w-full p-5 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-bold text-gray-900 mb-1">{t("title")}</h2>
        <p className="text-sm text-gray-500 mb-4">
          {t(fixed ? "descriptionOwn" : "description", { title: card.title, tokenValue })}
        </p>

        {fixed ? null : hasSubtasks ? (
          <ul className="space-y-2 mb-4">
            {subtasks.map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-sm">
                <span className="flex-1 truncate text-gray-700">{s.title}</span>
                <select
                  value={subtaskAssignees[s.id] ?? ""}
                  onChange={(e) =>
                    setSubtaskAssignees((prev) => ({ ...prev, [s.id]: e.target.value || null }))
                  }
                  className="border border-gray-200 rounded-md px-2 py-1 text-xs bg-white focus:outline-none focus:border-blue-400"
                >
                  <option value="">{t("noAssignee")}</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>{m.name ?? m.id}</option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex items-center gap-2 text-sm mb-4">
            <span className="flex-1 text-gray-700">{t("responsibleLabel", { tokenValue })}</span>
            <select
              value={fallbackAssigneeId ?? ""}
              onChange={(e) => setFallbackAssigneeId(e.target.value || null)}
              className="border border-gray-200 rounded-md px-2 py-1 text-xs bg-white focus:outline-none focus:border-blue-400"
            >
              <option value="">{t("noAssignee")}</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.name ?? m.id}</option>
              ))}
            </select>
          </div>
        )}

        <div className="border-t border-gray-100 pt-3 mb-4">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">{t("distributedHeading")}</p>
          {payees.length === 0 ? (
            <p className="text-sm text-gray-400 italic">
              {t("noPayeesMessage")}
            </p>
          ) : (
            <ul className="space-y-1">
              {payees.map((p) => (
                <li key={p.userId} className="flex justify-between text-sm">
                  <span className="text-gray-700">{memberName(p.userId)}</span>
                  <span className="font-semibold text-seagrass">+{fmt(p.tokens)}</span>
                </li>
              ))}
            </ul>
          )}
          {(creatorBonus || approverBonus) && (
            <ul className="space-y-1 mt-2 pt-2 border-t border-gray-50">
              {creatorBonus && (
                <li className="flex justify-between text-sm text-gray-500">
                  <span>{t("creatorBonusLabel", { name: card.createdBy?.name ?? t("unknownMember") })}</span>
                  <span className="font-semibold">+{creatorBonus.tokens}</span>
                </li>
              )}
              {approverBonus && (
                <li className="flex justify-between text-sm text-gray-500">
                  <span>{t("approverBonusLabel")}</span>
                  <span className="font-semibold">+{approverBonus.tokens}</span>
                </li>
              )}
            </ul>
          )}
          {!fixed && (!creatorBonus || !approverBonus) && (
            <p className="text-xs text-gray-400 mt-2">{t("noBonusForOwnWork")}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3">
          <button type="button" onClick={onCancel} className="text-sm text-gray-500 hover:text-gray-700 transition-colors">
            {t("cancelButton")}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="text-sm font-medium px-4 py-2 rounded-lg bg-coral text-white hover:bg-watermelon transition-colors"
          >
            {t("confirmButton")}
          </button>
        </div>
      </div>
    </div>
  );
}
