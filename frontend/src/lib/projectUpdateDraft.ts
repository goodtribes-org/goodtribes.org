import { prisma } from "@/lib/prisma";
import { getAiClientFor, type AiGateBlockReason } from "@/lib/aiMode";
import { TASK_MODEL } from "@/lib/aiModels";
import { logger } from "@/lib/logger";
import type { ProjectUpdateStatus } from "@prisma/client";
import type { UpdateMaterial } from "@/lib/projectUpdates";
import { hasMaterial } from "@/lib/projectUpdates";
import { UPDATE_DRAFT_SYSTEM, updateDraftPrompt } from "@/lib/prompts/projectUpdate";

export { updateDraftPrompt };

// "Gör ett utkast" for a project update (#469). The coach writes a few lines
// from what actually happened since the last update — cards done, decisions
// in the timeline, new medskapare — charged to the project's AI credits. It
// only fills the text field; the writer edits and publishes (#291: the AI never
// publishes on its own).

const MAX_ITEMS = 12;

export async function loadUpdateMaterial(projectId: string, status: ProjectUpdateStatus | null): Promise<UpdateMaterial | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      slug: true, title: true, publishedAt: true,
      blogPosts: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      neededSkills: { select: { skill: { select: { name: true } } } },
    },
  });
  if (!project) return null;
  // Since the last update; for a first update, the last 30 days.
  const since = project.blogPosts[0]?.createdAt ?? null;
  const from = since ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [cards, decisions, members] = await Promise.all([
    prisma.kanbanCard.findMany({
      where: { projectSlug: project.slug, column: "DONE", updatedAt: { gte: from } },
      orderBy: { updatedAt: "desc" }, take: MAX_ITEMS, select: { title: true },
    }),
    prisma.projectDecision.findMany({
      where: { projectId, createdAt: { gte: from } },
      orderBy: { createdAt: "desc" }, take: MAX_ITEMS, select: { title: true },
    }),
    prisma.projectMember.findMany({
      where: { projectId, joinedAt: { gte: from }, role: { not: "FOLLOWER" } },
      orderBy: { joinedAt: "desc" }, take: MAX_ITEMS, select: { user: { select: { name: true } } },
    }),
  ]);
  return {
    project: project.title,
    since,
    doneCards: cards.map((c) => c.title),
    decisions: decisions.map((d) => d.title),
    newPeople: members.map((m) => (m.user.name ?? "").split(" ")[0]).filter(Boolean),
    status,
    neededSkills: project.neededSkills.map((s) => s.skill.name),
  };
}

export type DraftResult = { ok: true; text: string } | { ok: false; reason: AiGateBlockReason | "nothing" | "failed" };

export async function draftProjectUpdate(args: { projectId: string; userId: string; status: ProjectUpdateStatus | null }): Promise<DraftResult> {
  const material = await loadUpdateMaterial(args.projectId, args.status);
  if (!material || !hasMaterial(material)) return { ok: false, reason: "nothing" };
  const gate = await getAiClientFor({ task: "project-update.draft", initiator: "USER", kind: "assist", userId: args.userId, projectId: args.projectId, language: "project" });
  if (!gate.ok) return { ok: false, reason: gate.reason };
  try {
    const res = await gate.client.messages.create(
      { model: TASK_MODEL, max_tokens: 400, system: UPDATE_DRAFT_SYSTEM, messages: [{ role: "user", content: updateDraftPrompt(material) }] },
      { timeout: 45_000, maxRetries: 1 },
    );
    const text = res.content.filter((b) => b.type === "text").map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    return text ? { ok: true, text: text.slice(0, 2000) } : { ok: false, reason: "failed" };
  } catch (err) {
    logger.error("project update draft failed", { projectId: args.projectId, error: err instanceof Error ? err.message : String(err) });
    return { ok: false, reason: "failed" };
  }
}
