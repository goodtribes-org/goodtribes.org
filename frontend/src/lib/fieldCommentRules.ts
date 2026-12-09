import type { DocumentEntity } from "@/lib/proposableFields";

// Kommentarer på varje fält (#595), the pure part: what a comment may say,
// how comments become threads, and who hears about a new one.

export const MAX_FIELD_COMMENT = 4000;

export type CommentCheck = { ok: true; value: string } | { ok: false; error: "empty" | "too_long" };

export function checkCommentBody(raw: unknown): CommentCheck {
  if (typeof raw !== "string") return { ok: false, error: "empty" };
  const value = raw.trim();
  if (!value) return { ok: false, error: "empty" };
  if (value.length > MAX_FIELD_COMMENT) return { ok: false, error: "too_long" };
  return { ok: true, value };
}

export type CommentRow = {
  id: string;
  field: string;
  parentId: string | null;
  authorId: string;
  body: string;
  viaAssistant: boolean;
  resolvedAt: Date | null;
  createdAt: Date;
};

export type Thread<R extends CommentRow = CommentRow> = { root: R; replies: R[]; resolved: boolean };

// Threads in the order they were started, replies oldest first. A reply whose
// first comment isn't in the rows (shouldn't happen) is left out.
export function buildThreads<R extends CommentRow>(rows: R[]): Thread<R>[] {
  const sorted = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const threads = new Map<string, Thread<R>>();
  for (const r of sorted) if (!r.parentId) threads.set(r.id, { root: r, replies: [], resolved: !!r.resolvedAt });
  for (const r of sorted) if (r.parentId) threads.get(r.parentId)?.replies.push(r);
  return [...threads.values()];
}

// The leads, whoever is responsible for the document (Sidor som hålls
// aktuella, #487) and everyone already in the thread, never the author.
export function commentRecipients(input: { authorId: string; leadIds: string[]; ownerId: string | null; participantIds: string[] }): string[] {
  const all = new Set([...input.leadIds, ...(input.ownerId ? [input.ownerId] : []), ...input.participantIds]);
  all.delete(input.authorId);
  return [...all];
}

// The PageReview target of a document that has someone responsible, if any.
export function reviewTargetFor(entity: DocumentEntity | "project"): string | null {
  return entity === "leanCanvas" || entity === "impactModel" ? entity : null;
}
