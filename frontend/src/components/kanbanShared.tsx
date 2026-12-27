"use client";

import React, { useState } from "react";
import type { useTranslations } from "next-intl";
import { toProxyUrl } from "@/lib/storageUrl";
import { getPriorityTokenValue, PRIORITY_TOKEN_VALUES } from "@/lib/priorityTokens";
import { handInSeen } from "@/lib/taskCardRules";

export type CardCreator = { name: string | null; image?: string | null };

export type Member = { id: string; name: string | null; image?: string | null };

export type TaskEstimate = {
  aiHours: number;
  aiConfidence: string;
  aiReasoning: string;
} | null;

export type Subtask = { id: string; title: string; done: boolean; order: number; completedById?: string | null };

export type Comment = {
  id: string;
  authorId: string;
  author: { id: string; name: string | null };
  body: string;
  // Written by the author's own assistant (#590).
  viaAssistant?: boolean;
  createdAt: Date | string;
  likeCount?: number;
  likedByMe?: boolean;
};

export type Card = {
  id: string;
  projectSlug: string;
  title: string;
  description: string | null;
  dueDate: Date | string | null;
  startDate?: Date | string | null;
  column: string;
  order: number;
  priority: string;
  priorityLockedAt?: Date | string | null;
  lockedTokenValue?: number | null;
  category?: string | null;
  assigneeId: string | null;
  assignee: Member | null;
  openToPublic?: boolean;
  claimedAt?: Date | string | null;
  // Första uppgift (#277): how an openToPublic card reads to someone from outside.
  firstTaskWhy?: string | null;
  firstTaskTime?: string | null;
  firstTaskPlace?: string | null;
  firstTaskChoose?: boolean;
  firstTaskQuestion?: string | null;
  firstTaskMaxOffers?: number | null;
  // Open to several, each on a card of their own; that card says where it came from (#1010).
  forMany?: boolean;
  forManyFromId?: string | null;
  createdById: string;
  createdByAi?: boolean;
  // Created or sent to Review by a member's own assistant (#590).
  viaAssistantUserId?: string | null;
  // The last hand-in and its words (#1000).
  handedInAt?: Date | string | null;
  handInCommentId?: string | null;
  // "Behöver hjälp" (steg 14b): a marker, the card keeps its column.
  needsHelpAt?: Date | string | null;
  needsHelpNote?: string | null;
  // "Väntar på beslut" (#845); the rest is loaded by the card dialog.
  awaitingDecisionAt?: Date | string | null;
  awaitingDecisionNote?: string | null;
  // Which phase/step of the journey the card is work for (lib/phaseWork.ts).
  phase?: string | null;
  stepKey?: string | null;
  dependencies?: Array<{ dependsOnId: string }>;
  // Titles of the cards this one waits on that aren't done yet, worked out
  // on the board from the cards it already has (#467).
  waitingOn?: string[];
  createdAt: Date | string;
  updatedAt: Date | string;
  createdBy: CardCreator | null;
  // Present only on cards mirrored from GitHub (source === "github"). Those are
  // read-only in the app — GitHub owns their title, state and column.
  source?: string;
  githubItemId?: string | null;
  githubRepoName?: string | null;
  githubStatus?: string | null;
  githubNumber?: number | null;
  githubType?: string | null;
  githubUrl?: string | null;
  githubState?: string | null;
  githubMerged?: boolean;
  githubDraft?: boolean;
  githubLabels?: string[];
  githubAuthor?: string | null;
  githubAssignees?: string[];
  estimate?: TaskEstimate;
  subtasks?: Subtask[];
  comments?: Comment[];
  likeCount?: number;
  likedByMe?: boolean;
  aiTaskRuns?: Array<{
    id: string;
    agentType: string;
    status: string;
    outputMarkdown: string | null;
    attemptNumber: number;
    completedAt: Date | string | null;
  }>;
};

export type Columns = {
  BACKLOG: Card[];
  TODO: Card[];
  DOING: Card[];
  REVIEW: Card[];
  DONE: Card[];
};

export { CATEGORY_META, CATEGORY_ORDER } from "@/lib/kanbanCategories";
import { CATEGORY_ORDER } from "@/lib/kanbanCategories";

export function categoryRank(category?: string | null): number {
  const idx = CATEGORY_ORDER.indexOf(category ?? "");
  return idx === -1 ? CATEGORY_ORDER.length : idx;
}

export const PRIORITY_META: Record<string, { label: string; color: string; dot: string; bottomHex: string; tokenValue: number }> = {
  low:    { label: "Low",    color: "text-gray-400",   dot: "bg-gray-300",   bottomHex: "#d1d5db", tokenValue: PRIORITY_TOKEN_VALUES.low },
  normal: { label: "Normal", color: "text-blue-500",   dot: "bg-blue-400",   bottomHex: "#60a5fa", tokenValue: PRIORITY_TOKEN_VALUES.normal },
  high:   { label: "High",   color: "text-orange-500", dot: "bg-orange-400", bottomHex: "#fb923c", tokenValue: PRIORITY_TOKEN_VALUES.high },
  urgent: { label: "Urgent", color: "text-red-500",    dot: "bg-red-500",    bottomHex: "#ef4444", tokenValue: PRIORITY_TOKEN_VALUES.urgent },
  showstopper: { label: "Showstopper", color: "text-gray-900", dot: "bg-gray-900", bottomHex: "#111827", tokenValue: PRIORITY_TOKEN_VALUES.showstopper },
};

// `label` above stays the raw stored value; consumers should call
// t(PRIORITY_LABEL_KEYS[key]) via the "KanbanShared" namespace for display.
export const PRIORITY_LABEL_KEYS: Record<string, string> = {
  low: "priorityLow",
  normal: "priorityNormal",
  high: "priorityHigh",
  urgent: "priorityUrgent",
  showstopper: "priorityShowstopper",
};

// Defined in @/lib/kanbanColumns so server code can share them; re-exported here
// because every board component imports them from this module.
export { COLUMNS, COLUMN_ORDER } from "@/lib/kanbanColumns";
import { COLUMN_ORDER as BOARD_COLUMNS } from "@/lib/kanbanColumns";

// Puts a card in its column, replacing any copy with the same id (in any
// column). A published row may lack relations, so it's merged onto the copy
// the board already has, keeping avatar/subtasks/comments.
/** What this card shows of its hand-in and pay (handInSeen), sent along when it is approved or handed in. */
export function cardSeen(c: Card): string {
  const words = c.comments?.some((x) => x.id === c.handInCommentId) ? c.handInCommentId : null;
  return handInSeen({ ...c, handInCommentId: words, tokens: c.lockedTokenValue ?? getPriorityTokenValue(c.priority), steps: c.subtasks ?? [] });
}

/** What the payout dialog is asked about: the card, as it was when it opened, and how it went if a lead finishes it. */
export type PayoutAnswer = { error?: string; column?: string; cancelled?: true };

export function mapCard(prev: Columns, id: string, change: (c: Card) => Card): Columns {
  return Object.fromEntries(Object.entries(prev).map(([k, cards]) => [k, cards.map((c) => (c.id === id ? change(c) : c))])) as Columns;
}

export function upsertCard(prev: Columns, incoming: Card): Columns {
  const existing = Object.values(prev).flat().find((c) => c.id === incoming.id);
  const merged = existing ? { ...existing, ...incoming } : incoming;
  const updated = { ...prev };
  for (const key of BOARD_COLUMNS) {
    const col = key as keyof Columns;
    updated[col] = updated[col].filter((c) => c.id !== incoming.id);
  }
  const target = merged.column as keyof Columns;
  updated[target] = [...(updated[target] ?? []), merged];
  return updated;
}

export function timeAgo(date: Date | string, t: ReturnType<typeof useTranslations>): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diff < 60) return t("timeSecondsAgo", { seconds: diff });
  if (diff < 3600) return t("timeMinutesAgo", { minutes: Math.floor(diff / 60) });
  if (diff < 86400) return t("timeHoursAgo", { hours: Math.floor(diff / 3600) });
  return t("timeDaysAgo", { days: Math.floor(diff / 86400) });
}

export function formatDate(date: Date | string | null): string | null {
  if (!date) return null;
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm", day: "numeric", month: "short" });
}

export function toDateInput(val: Date | string | null | undefined): string {
  if (!val) return "";
  const d = typeof val === "string" ? new Date(val) : val;
  return d.toISOString().slice(0, 10);
}

export function Avatar({ name, image }: { name: string | null; image?: string | null }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = name
    ? name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()
    : "?";
  if (image && !imgFailed) {
    return (
      <img
        src={toProxyUrl(image)}
        alt={name ?? ""}
        className="w-5 h-5 rounded-full object-cover shrink-0"
        onError={() => setImgFailed(true)}
      />
    );
  }
  return (
    <div className="w-5 h-5 rounded-full bg-seagrass flex items-center justify-center text-white text-[9px] font-bold shrink-0">
      {initials}
    </div>
  );
}

export class ChunkErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { crashed: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { crashed: false };
  }
  static getDerivedStateFromError(error: unknown) {
    if (typeof window !== "undefined" && error instanceof Error && error.name === "ChunkLoadError") {
      window.location.reload();
    }
    return { crashed: true };
  }
  render() {
    if (this.state.crashed) return null;
    return this.props.children;
  }
}
