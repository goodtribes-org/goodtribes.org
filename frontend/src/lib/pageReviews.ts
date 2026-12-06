import { prisma } from "@/lib/prisma";
import { reviewState, reviewTargetKey, type ReviewTarget } from "@/lib/pageReviewRules";

export * from "@/lib/pageReviewRules";

// Sidor som hålls aktuella (#487). What a page shows in its review row.
export type PageReviewView = {
  target: string;
  owner: { id: string; name: string | null } | null;
  reviewedBy: { name: string | null } | null;
  reviewedAt: string | null;
  status: "none" | "fresh" | "stale";
  changedSince: boolean;
};

export async function loadPageReview(projectId: string, target: ReviewTarget, contentUpdatedAt: Date | null, now = new Date()): Promise<PageReviewView> {
  const key = reviewTargetKey(target);
  const r = await prisma.pageReview.findUnique({
    where: { projectId_target: { projectId, target: key } },
    select: { reviewedAt: true, owner: { select: { id: true, name: true } }, reviewedBy: { select: { name: true } } },
  });
  const state = reviewState(r, contentUpdatedAt, now);
  return {
    target: key,
    owner: r?.owner ?? null,
    reviewedBy: r?.reviewedBy ?? null,
    reviewedAt: r?.reviewedAt?.toISOString() ?? null,
    ...state,
  };
}

// The target must be a document of this project (a wiki page of another
// project, or a hidden one, is not).
export async function targetBelongsTo(projectSlug: string, target: ReviewTarget): Promise<boolean> {
  if (target.kind !== "wiki") return true;
  const page = await prisma.wikiPage.findUnique({ where: { id: target.pageId }, select: { projectSlug: true, hiddenAt: true } });
  return !!page && page.projectSlug === projectSlug && !page.hiddenAt;
}
