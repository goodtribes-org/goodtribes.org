// Sidor som hålls aktuella (#487): pure rules, importable from client
// components. lib/pageReviews.ts has the database side.

export const REVIEW_MONTHS = 6;

export type ReviewTarget = { kind: "wiki"; pageId: string } | { kind: "leanCanvas" } | { kind: "impactModel" };

export function parseReviewTarget(v: unknown): ReviewTarget | null {
  if (v === "leanCanvas" || v === "impactModel") return { kind: v };
  if (typeof v === "string" && /^wiki:[\w-]{1,60}$/.test(v)) return { kind: "wiki", pageId: v.slice(5) };
  return null;
}

export function reviewTargetKey(t: ReviewTarget): string {
  return t.kind === "wiki" ? `wiki:${t.pageId}` : t.kind;
}

export function monthsBefore(now: Date, months = REVIEW_MONTHS): Date {
  const d = new Date(now);
  d.setMonth(d.getMonth() - months);
  return d;
}

export type ReviewState = {
  // none: nobody has confirmed it (a coach's draft, say). stale: the last
  // confirmation is older than REVIEW_MONTHS. fresh: confirmed recently.
  status: "none" | "fresh" | "stale";
  // The document changed after it was confirmed.
  changedSince: boolean;
};

export function reviewState(review: { reviewedAt: Date | null } | null, contentUpdatedAt: Date | null, now: Date): ReviewState {
  const at = review?.reviewedAt ?? null;
  if (!at) return { status: "none", changedSince: false };
  return {
    status: at < monthsBefore(now) ? "stale" : "fresh",
    // A minute's grace: saving and confirming in one go isn't a change.
    changedSince: !!contentUpdatedAt && contentUpdatedAt.getTime() - at.getTime() > 60_000,
  };
}

// Whether the one responsible should be reminded: six months since the last
// confirmation, or since they took it on if nobody has confirmed it yet.
export function reviewDue(review: { ownerId: string | null; ownerSince: Date | null; reviewedAt: Date | null }, now: Date): boolean {
  if (!review.ownerId) return false;
  const since = review.reviewedAt ?? review.ownerSince;
  return !!since && since < monthsBefore(now);
}
