import { prisma } from "@/lib/prisma";
import { getAiClientFor, type AiGateBlockReason } from "@/lib/aiMode";
import { AI_MODEL_FAST } from "@/lib/aiModels";
import { wrapUntrusted } from "@/lib/untrusted";
import { logger } from "@/lib/logger";
import type { ProjectUpdateStatus } from "@prisma/client";
import type { UpdateMaterial } from "@/lib/projectUpdates";
import { hasMaterial } from "@/lib/projectUpdates";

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

const SYSTEM = `Du skriver ett utkast till en kort projektuppdatering åt någon i projektets team, till dem som följer projektet.
Regler:
- 2–4 meningar, vardagligt och konkret, i vi-form ("Vi har …").
- Använd bara det som står i underlaget. Hitta inte på siffror, namn, datum eller händelser.
- Nämn det viktigaste som blev klart, ett beslut om det finns, och nya medskapare med förnamn.
- Läget "Behöver hjälp": avsluta med vad projektet söker, bara om kompetenser står i underlaget.
- Läget "Står still": skriv ärligt och utan skuld att det gått långsamt.
- Ingen rubrik, inga punktlistor, inga emojis. Svara bara med texten.`;

const STATUS_TEXT: Record<ProjectUpdateStatus, string> = {
  ON_TRACK: "På spår",
  NEEDS_HELP: "Behöver hjälp",
  STILL: "Står still",
};

export function updateDraftPrompt(m: UpdateMaterial): string {
  const list = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "(inget)");
  return [
    `Projekt: ${m.project}`,
    `Läge som teamet valt: ${m.status ? STATUS_TEXT[m.status] : "inte valt"}`,
    wrapUntrusted("Kort som blivit klara", list(m.doneCards)),
    wrapUntrusted("Beslut i tidslinjen", list(m.decisions)),
    wrapUntrusted("Nya medskapare", list(m.newPeople)),
    wrapUntrusted("Kompetenser projektet söker", list(m.neededSkills)),
  ].join("\n\n");
}

export type DraftResult = { ok: true; text: string } | { ok: false; reason: AiGateBlockReason | "nothing" | "failed" };

export async function draftProjectUpdate(args: { projectId: string; userId: string; status: ProjectUpdateStatus | null }): Promise<DraftResult> {
  const material = await loadUpdateMaterial(args.projectId, args.status);
  if (!material || !hasMaterial(material)) return { ok: false, reason: "nothing" };
  const gate = await getAiClientFor({ task: "project-update.draft", initiator: "USER", kind: "assist", userId: args.userId, projectId: args.projectId, language: "project" });
  if (!gate.ok) return { ok: false, reason: gate.reason };
  try {
    const res = await gate.client.messages.create(
      { model: AI_MODEL_FAST, max_tokens: 400, system: SYSTEM, messages: [{ role: "user", content: updateDraftPrompt(material) }] },
      { timeout: 45_000, maxRetries: 1 },
    );
    const text = res.content.filter((b) => b.type === "text").map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    return text ? { ok: true, text: text.slice(0, 2000) } : { ok: false, reason: "failed" };
  } catch (err) {
    logger.error("project update draft failed", { projectId: args.projectId, error: err instanceof Error ? err.message : String(err) });
    return { ok: false, reason: "failed" };
  }
}
