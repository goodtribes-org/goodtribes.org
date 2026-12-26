// Pure payout math shared between the server (tokens.ts, which mints for
// real) and the client (the pre-move payout preview/edit dialog). No Prisma
// import here on purpose — this file must stay safe to import from a "use
// client" component.

import { isMicroTask } from "@/lib/microTask";

export type SubtaskForPayout = { completedById: string | null };

export const CREATOR_BONUS_TOKENS = 5;
export const APPROVER_BONUS_TOKENS = 5;

// A card's fixed priority-value token pool is split between whoever completed
// its subtasks, weighted by how many subtasks each person completed. Falls
// back to the assignee when there's no subtask completer to attribute to —
// either the card has no subtasks, or (for cards finished before this field
// existed) the subtasks are done but nobody's recorded against them. Someone's
// own card of a task several people do (#1010) pays that person and nobody
// else, whoever ticked its steps, so nobody is paid twice for the same task.
export function computeCardPayees(params: {
  tokenValue: number;
  subtasks: SubtaskForPayout[];
  assigneeId: string | null;
  forManyFromId?: string | null;
}): Array<{ userId: string; tokens: number }> {
  const attributed = (params.forManyFromId ? [] : params.subtasks).filter((s): s is { completedById: string } => !!s.completedById);
  if (attributed.length > 0) {
    const counts = new Map<string, number>();
    for (const s of attributed) counts.set(s.completedById, (counts.get(s.completedById) ?? 0) + 1);
    return Array.from(counts.entries()).map(([userId, count]) => ({
      userId,
      tokens: (params.tokenValue * count) / attributed.length,
    }));
  }
  if (params.assigneeId) return [{ userId: params.assigneeId, tokens: params.tokenValue }];
  return [];
}

export type CardPayout = { userId: string; tokens: number; kind: "work" | "creator" | "approver" };

// Everything a card pays when it lands in Done: the work, plus the creator's
// and the approver's bonuses. Neither bonus is paid for one's own work
// (#918): someone the card pays for the work (or whose assistant worked on
// it) gets no creator bonus for having created it and no approver bonus for
// approving it — otherwise a lead who leads alone, and anyone creating their
// own cards, would earn extra for the same work. "Läs drömmen" is made for
// every new project, so nobody gets a creator bonus for it either; whoever
// approves the answer still does (Niklas, 2026-12-26). The same goes for a
// task several people do (#1010): written once, not once per person.
export function cardCompletionPayouts(params: {
  title: string;
  tokenValue: number;
  subtasks: SubtaskForPayout[];
  assigneeId: string | null;
  createdById: string;
  approverId: string;
  viaAssistantUserId?: string | null;
  forManyFromId?: string | null;
}): CardPayout[] {
  const work = computeCardPayees(params);
  const own = new Set(work.map((p) => p.userId));
  if (params.viaAssistantUserId) own.add(params.viaAssistantUserId);
  return [
    ...work.map((p) => ({ ...p, kind: "work" as const })),
    ...(own.has(params.createdById) || isMicroTask(params) || params.forManyFromId ? [] : [{ userId: params.createdById, tokens: CREATOR_BONUS_TOKENS, kind: "creator" as const }]),
    ...(own.has(params.approverId) ? [] : [{ userId: params.approverId, tokens: APPROVER_BONUS_TOKENS, kind: "approver" as const }]),
  ];
}
