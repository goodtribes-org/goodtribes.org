import type { CoachDeedKind } from "@prisma/client";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { commonGateReason, getAiClientFor } from "@/lib/aiMode";
import { getAiParticipantUser } from "@/lib/aiParticipant";
import { AI_MODEL_SMART } from "@/lib/aiModels";
import { wrapUntrusted } from "@/lib/untrusted";
import { logger } from "@/lib/logger";
import { LEAN_CANVAS_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { COACH_DOCUMENT_TOOL, coachOfferSystemPrompt } from "@/lib/prompts/coachOffer";
import { documentHtml, parseSections } from "@/lib/coachOffers";

// Running a pressed offer (#435 del 3): one forced tool call through
// getAiClientFor, charged to the project's credits, that writes a document
// in the project's Dokument (a wiki page). Only the text a person asked for;
// nothing is sent, published or decided. A CoachDeed records it so it shows
// under "Coachen har gjort" and can be undone.

export type WriteKind = Exclude<CoachDeedKind, "SCHEDULE">;
export type OfferRunResult = { ok: true; deedId: string; wikiSlug: string } | { ok: false; reason: "unavailable" | "mode" | "budget_exceeded" | "rate_limited" | "failed" };

const MAX_FIELD = 1500;
const clip = (s: string | null | undefined) => (s ?? "").trim().slice(0, MAX_FIELD);

// What the coach may build on: the project's own words.
async function material(projectId: string, slug: string, stepKey: string | undefined): Promise<string> {
  const [project, canvas, cards, decisions] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId }, select: { title: true, summary: true, description: true, vision: true, mission: true, goals: true, phase: true } }),
    prisma.leanCanvas.findUnique({ where: { projectSlug: slug } }),
    stepKey
      ? prisma.kanbanCard.findMany({ where: { projectSlug: slug, stepKey }, orderBy: { createdAt: "asc" }, take: 15, select: { title: true, description: true, column: true } })
      : Promise.resolve([]),
    prisma.projectDecision.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take: 8, select: { title: true, why: true } }),
  ]);
  if (!project) return "";
  const lines = [
    `Projekt: ${project.title}`,
    project.summary && `Kort om projektet: ${clip(project.summary)}`,
    project.description && `Beskrivning: ${clip(project.description)}`,
    project.vision && `Vision: ${clip(project.vision)}`,
    project.mission && `Mission: ${clip(project.mission)}`,
    project.goals && `Mål: ${clip(project.goals)}`,
    `Fas: ${project.phase}`,
  ];
  const c = canvas as Record<string, unknown> | null;
  const canvasLines = c ? LEAN_CANVAS_FIELDS.flatMap((f) => (typeof c[f] === "string" && (c[f] as string).trim() ? [`- ${f}: ${clip(c[f] as string)}`] : [])) : [];
  if (canvasLines.length) lines.push(`Social Lean Canvas:\n${canvasLines.join("\n")}`);
  if (cards.length) lines.push(`Uppgifter i steget:\n${cards.map((k) => `- ${k.title} (${k.column})${k.description ? `: ${clip(k.description).slice(0, 300)}` : ""}`).join("\n")}`);
  if (decisions.length) lines.push(`Beslut som tagits:\n${decisions.map((d) => `- ${d.title}${d.why ? `: ${clip(d.why).slice(0, 300)}` : ""}`).join("\n")}`);
  return lines.filter(Boolean).join("\n\n");
}

export async function runWriteOffer(args: {
  projectId: string;
  slug: string;
  userId: string;
  userName: string | null;
  kind: WriteKind;
  subject: string;
  stepKey?: string;
  request?: string;
  locale: string;
}): Promise<OfferRunResult> {
  const { projectId, slug, userId, kind, stepKey, locale } = args;
  const subject = args.subject.trim().slice(0, 200);
  const gate = await getAiClientFor({ task: "coach.write-offer", initiator: "USER", kind: "assist", userId, projectId, stepKey, language: "project" });
  if (!gate.ok) {
    const reason = commonGateReason(gate.reason);
    return { ok: false, reason: reason === "not_configured" ? "unavailable" : reason };
  }

  const content = [
    wrapUntrusted("projektets material", await material(projectId, slug, stepKey)),
    subject ? wrapUntrusted("Ämne", subject) : "",
    args.request?.trim() ? wrapUntrusted("Personens önskemål", args.request.trim().slice(0, 600)) : "",
    args.userName ? `Personen som bad om det heter ${args.userName.split(" ")[0]}.` : "",
  ].filter(Boolean).join("\n\n");

  let sections: ReturnType<typeof parseSections> = [];
  try {
    const response = await gate.client.messages.create(
      {
        model: AI_MODEL_SMART,
        max_tokens: 2500,
        system: coachOfferSystemPrompt(kind),
        tools: [COACH_DOCUMENT_TOOL],
        tool_choice: { type: "tool", name: COACH_DOCUMENT_TOOL.name },
        messages: [{ role: "user", content }],
      },
      { timeout: 90_000, maxRetries: 1 },
    );
    const use = response.content.find((b) => b.type === "tool_use");
    sections = parseSections(use && use.type === "tool_use" ? use.input : null);
  } catch (err) {
    logger.error("coach offer failed", { projectId, kind, error: err instanceof Error ? err.message : String(err) });
  }
  if (sections.length === 0) return { ok: false, reason: "failed" };

  const t = await getTranslations({ locale, namespace: "CoachOffers" });
  const title = t(`docTitle_${kind}`, { subject: subject || t("docTitleProject") }).slice(0, 180);
  const html = documentHtml(sections, { assumption: t("assumption"), footer: t(`docFooter_${kind}`, { name: args.userName?.split(" ")[0] ?? "" }) });
  const ai = await getAiParticipantUser();
  const wikiSlug = `coachen-${kind.toLowerCase().replace(/_/g, "-")}-${Date.now().toString(36)}`;
  const maxOrder = await prisma.wikiPage.aggregate({ where: { projectSlug: slug }, _max: { order: true } });
  const deed = await prisma.$transaction(async (tx) => {
    const page = await tx.wikiPage.create({ data: { projectSlug: slug, slug: wikiSlug, title, content: html, order: (maxOrder._max.order ?? -1) + 1, createdById: ai.id } });
    return tx.coachDeed.create({ data: { projectId, userId, kind, subject: subject || title, wikiPageId: page.id } });
  });
  return { ok: true, deedId: deed.id, wikiSlug };
}
