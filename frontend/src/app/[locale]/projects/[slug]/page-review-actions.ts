"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getProjectRole, isLeadRole } from "@/lib/authz";
import { parseReviewTarget, reviewTargetKey, targetBelongsTo } from "@/lib/pageReviews";

// Sidor som hålls aktuella (#487). Real members (not followers) confirm a
// document ("✓ Stämmer") and take or let go of the responsibility for it.

type Result = { ok: true } | { error: "forbidden" | "invalid" };

async function context(slug: string, rawTarget: unknown) {
  const userId = (await auth())?.user?.id;
  const target = parseReviewTarget(rawTarget);
  if (!userId || !target || typeof slug !== "string") return null;
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) return null;
  const role = await getProjectRole(project.id, userId);
  if (!role || role === "FOLLOWER") return null;
  if (!(await targetBelongsTo(slug, target))) return null;
  return { userId, role, projectId: project.id, key: reviewTargetKey(target) };
}

// Revalidates the whole project, so the page itself and Att göra both update.
const refresh = (slug: string) => revalidatePath(`/projects/${slug}`, "layout");

export async function confirmPage(slug: string, target: string): Promise<Result> {
  const c = await context(slug, target);
  if (!c) return { error: "forbidden" };
  const now = new Date();
  await prisma.pageReview.upsert({
    where: { projectId_target: { projectId: c.projectId, target: c.key } },
    create: { projectId: c.projectId, target: c.key, reviewedAt: now, reviewedById: c.userId },
    update: { reviewedAt: now, reviewedById: c.userId },
  });
  refresh(slug);
  return { ok: true };
}

export async function takePage(slug: string, target: string): Promise<Result> {
  const c = await context(slug, target);
  if (!c) return { error: "forbidden" };
  const now = new Date();
  await prisma.pageReview.upsert({
    where: { projectId_target: { projectId: c.projectId, target: c.key } },
    create: { projectId: c.projectId, target: c.key, ownerId: c.userId, ownerSince: now },
    update: { ownerId: c.userId, ownerSince: now },
  });
  refresh(slug);
  return { ok: true };
}

// The one responsible, or a lead, lets go.
export async function releasePage(slug: string, target: string): Promise<Result> {
  const c = await context(slug, target);
  if (!c) return { error: "forbidden" };
  const r = await prisma.pageReview.findUnique({ where: { projectId_target: { projectId: c.projectId, target: c.key } }, select: { ownerId: true } });
  if (!r?.ownerId) return { ok: true };
  if (r.ownerId !== c.userId && !isLeadRole(c.role)) return { error: "forbidden" };
  await prisma.pageReview.update({ where: { projectId_target: { projectId: c.projectId, target: c.key } }, data: { ownerId: null, ownerSince: null } });
  refresh(slug);
  return { ok: true };
}
