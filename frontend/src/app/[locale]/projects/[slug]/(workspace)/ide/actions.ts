"use server";

import { ABOUT_DRAFT_PROMPT, ABOUT_DRAFT_TOOL } from "@/lib/prompts/aboutDraft";
import { needsMotivation, recommendationOutcome, MOTIVATION_ERROR } from "@/lib/phaseBonusRules";
import { startPhaseBonus } from "@/lib/phaseBonus";
import { auth } from "@/auth";
import { wrapUntrusted } from "@/lib/untrusted";
import { prisma } from "@/lib/prisma";
import { isForOthers, NOT_WAITED_FOR, OWN_DREAM_MESSAGE } from "@/lib/microTask";
import { cardPhaseAfterGate, countOpenPhaseTasks } from "@/lib/phaseWork";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { canEditProjectContent, hasProjectRole, isRealMember, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { isAiProjectStartAvailable } from "@/lib/aiProjectStart";
import { buildTranscript, runIdeaFill, type FillSection } from "@/lib/ideaFill";
import { InsightError, runCritique, runInterviewSynthesis } from "@/lib/ideaInsights";
import { aiGateMessage, resolveAiMode, type AiGateBlockReason } from "@/lib/aiMode";
import { startUppstartFillAtGate } from "@/lib/uppstartFill";
import { markChecklistDone } from "../../guide/actions";
import { logger } from "@/lib/logger";
import type { PhaseGateOutcome } from "@prisma/client";
import { getCanvasFieldLabels } from "@/lib/canvasFieldLabels";
import { snapshotImpactModel } from "@/lib/impactModelVersions";
import { getAgentUser } from "@/lib/aiAgents";
import { cardsForDecision, ideaGateCriteria, missingCriteria, runGateBrief, type GateBrief } from "@/lib/phaseGate";
import { latestInsight, type SynthesisContent } from "@/lib/ideaInsights";
import { LEAN_CANVAS_STORED_FIELDS } from "../lean-canvas/fields";
import { VALUE_PROPOSITION_FIELDS } from "../value-proposition/fields";
import { advanceProjectPhase } from "../edit/actions";
import { draftText, normalizeContentLocale } from "@/lib/aiLanguage";
import { TASK_MODEL } from "@/lib/aiModels";
import { mayFinish } from "@/lib/ownApprovalRules";
import { approverIn } from "@/lib/ownApproval";

const RETRYABLE: readonly FillSection[] = ["leanCanvas", "impactModel", "valueProposition", "marketScan", "interviewGuide", "critique"];

// "Försök igen" for a section the AI couldn't fill (failed, or cut short).
// Same background fill as after the conversation, for just that section.
export async function retryIdeaFillSection(projectSlug: string, section: string) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (!RETRYABLE.includes(section as FillSection)) throw new Error("Okänd sektion");
  if (!(await isAiProjectStartAvailable(session.user.id))) throw new Error("AI är inte tillgänglig just nu");

  const project = await prisma.project.findUnique({
    where: { slug: projectSlug },
    select: { id: true, slug: true, dreamConversation: { select: { id: true, roomId: true, aiMode: true } } },
  });
  if (!project?.dreamConversation) throw new Error("Projektet hittades inte");
  if (!(await canEditProjectContent(project.id, session.user.id))) throw new Error("Forbidden");

  const dream = project.dreamConversation;
  await prisma.$executeRaw`
    UPDATE "DreamConversation"
    SET "fillStatus" = COALESCE("fillStatus", '{}'::jsonb) || jsonb_build_object(${section}::text, 'pending'::text),
        "updatedAt" = NOW()
    WHERE id = ${dream.id}`;
  const transcript = await buildTranscript(dream.roomId);
  void runIdeaFill({
    dreamId: dream.id,
    projectId: project.id,
    projectSlug: project.slug,
    mode: dream.aiMode,
    transcript,
    userId: session.user.id,
    only: [section as FillSection],
  });
  revalidatePath(`/projects/${projectSlug}/ide`);
}

async function requireLeadProject(projectSlug: string) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (!(await isAiProjectStartAvailable(session.user.id))) throw new Error("AI är inte tillgänglig just nu");
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true, slug: true } });
  if (!project) throw new Error("Projektet hittades inte");
  if (!(await canEditProjectContent(project.id, session.user.id))) throw new Error("Forbidden");
  return { project, userId: session.user.id };
}

function insightErrorMessage(err: unknown): string {
  const reason = err instanceof InsightError ? err.message : "";
  if (!(err instanceof InsightError) || reason === "empty") logger.error("idea-insight failed", { err: String(err) });
  if (reason === "budget_exceeded" || reason === "rate_limited" || reason === "mode" || reason === "not_configured") {
    return aiGateMessage(reason as AiGateBlockReason);
  }
  if (reason === "no_interviews") return "Logga minst en intervju först.";
  return "Kunde inte göra det just nu — försök igen.";
}

// "Granska igen": a fresh Kritikern review of the current drafts.
export async function rerunCritique(projectSlug: string): Promise<{ error?: string }> {
  const { project, userId } = await requireLeadProject(projectSlug);
  try {
    await runCritique(project.id, userId);
  } catch (err) {
    return { error: insightErrorMessage(err) };
  }
  revalidatePath(`/projects/${projectSlug}/ide`);
  return {};
}

// "Sammanfatta intervjuerna": learnings plus a verdict per assumption,
// grounded in the logged interviews. Three or more interviews tick the
// checklist item — that's the Idé phase's minimum.
export async function synthesizeInterviews(projectSlug: string): Promise<{ error?: string }> {
  const { project, userId } = await requireLeadProject(projectSlug);
  try {
    const synthesis = await runInterviewSynthesis(project.id, project.slug, userId);
    if (synthesis.interviewCount >= 3) await markChecklistDone(project.id, "target_audience_interviews", userId);
  } catch (err) {
    return { error: insightErrorMessage(err) };
  }
  revalidatePath(`/projects/${projectSlug}/ide`);
  return {};
}

// ─── Fasgrind Idé → Uppstart ────────────────────────────────────────────────

export async function generateGateBrief(projectSlug: string): Promise<{ error?: string }> {
  const { project, userId } = await requireLeadProject(projectSlug);
  try {
    await runGateBrief(project.id, project.slug, userId);
  } catch (err) {
    return { error: insightErrorMessage(err) };
  }
  revalidatePath(`/projects/${projectSlug}/ide`);
  return {};
}

const OUTCOMES: readonly PhaseGateOutcome[] = ["CONTINUE", "ADJUST", "PIVOT", "PAUSE"];

// The initiativtagare's decision at the gate. Always recorded — with any
// unmet criteria — then: CONTINUE moves the project to Uppstart (the same
// path as the manual "advance phase", after saving the canvases as a
// version) and on to the Uppstart overview; ADJUST / PIVOT stay in Idé and put what needs testing or
// reworking on the board; PAUSE marks the project as ownerless so others
// can take over (founder only, same rule as elsewhere). Doesn't need AI.
export async function decideIdeaGate(projectSlug: string, outcome: string, note: string): Promise<{ error?: string; next?: string }> {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;
  if (!OUTCOMES.includes(outcome as PhaseGateOutcome)) return { error: "Okänt beslut" };
  const decision = outcome as PhaseGateOutcome;

  const project = await prisma.project.findUnique({
    where: { slug: projectSlug },
    select: { id: true, slug: true, phase: true, leanCanvas: true, valueProposition: true, contentLocale: true },
  });
  if (!project) return { error: "Projektet hittades inte" };
  if (project.phase !== "IDEA" && project.phase !== "SPRINT") return { error: "Projektet är inte i Drömfasen längre" };
  const allowed = decision === "PAUSE"
    ? await hasProjectRole(project.id, userId, ["FOUNDER"])
    : await hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES);
  if (!allowed) return { error: decision === "PAUSE" ? "Bara grundaren kan pausa projektet" : "Forbidden" };

  const { criteria } = await ideaGateCriteria(project.id, project.slug);
  const [synthesis, brief, fieldLabels, aiUser] = await Promise.all([
    latestInsight<SynthesisContent>(project.id, "INTERVIEW_SYNTHESIS"),
    latestInsight<GateBrief>(project.id, "PHASE_GATE"),
    getCanvasFieldLabels(normalizeContentLocale(project.contentLocale)),
    getAgentUser("strategist"),
  ]);
  const recommendation = recommendationOutcome(brief?.content.recommendation);
  if (needsMotivation(recommendation, decision, note)) return { error: MOTIVATION_ERROR };
  const labelFor = (key: string) => fieldLabels[key] ?? key;
  const cards = cardsForDecision(decision, synthesis?.content ?? null, brief?.content ?? null, labelFor, draftText(project.contentLocale));

  await prisma.$transaction(async (tx) => {
    const openTaskCount = await countOpenPhaseTasks(tx, project.slug, project.phase);
    const gate = await tx.phaseGateDecision.create({
      data: {
        projectId: project.id,
        fromPhase: project.phase,
        outcome: decision,
        note: note.trim() || null,
        missing: missingCriteria(criteria),
        openTaskCount,
        decidedById: userId,
        recommendation,
      },
    });
    if (decision === "CONTINUE") await startPhaseBonus(tx, { projectId: project.id, gateDecisionId: gate.id, phase: project.phase, decidedAt: gate.createdAt });
    if (cards.length) {
      await tx.kanbanCard.createMany({
        data: cards.map((c, i) => ({
          projectSlug: project.slug,
          title: c.title,
          description: c.description,
          column: "TODO",
          order: i,
          createdById: aiUser.id,
          createdByAi: true,
          phase: cardPhaseAfterGate(project.phase, decision),
        })),
      });
    }
    if (decision === "CONTINUE") {
      // The canvases as they were when the phase was closed.
      if (project.leanCanvas) {
        const lc = project.leanCanvas as Record<string, unknown>;
        await tx.leanCanvasVersion.create({
          data: { projectSlug: project.slug, savedById: userId, ...Object.fromEntries(LEAN_CANVAS_STORED_FIELDS.map((f) => [f, lc[f] ?? null])) },
        });
      }
      if (project.valueProposition) {
        const vp = project.valueProposition as Record<string, unknown>;
        await tx.valuePropositionVersion.create({
          data: { projectSlug: project.slug, savedById: userId, ...Object.fromEntries(VALUE_PROPOSITION_FIELDS.map((f) => [f, vp[f] ?? null])) },
        });
      }
      await snapshotImpactModel(tx, project.slug, userId);
    }
    if (decision === "PAUSE") {
      await tx.project.update({ where: { id: project.id }, data: { abandonedAt: new Date() } });
    }
  });

  revalidatePath(`/projects/${projectSlug}`, "layout");
  if (decision !== "CONTINUE") return {};

  await advanceProjectPhase(project.slug);
  // On to the Uppstart overview. In AGENT mode the AI starts drafting it
  // right away; otherwise the page offers to (or the team does it by hand).
  if (!(await isAiProjectStartAvailable(userId))) return {};
  const { mode } = await resolveAiMode({ projectId: project.id, feature: "project-plan", phase: "PILOT" });
  // What the prefill from the dream already wrote isn't run again (#723).
  if (mode === "AGENT") await startUppstartFillAtGate({ projectId: project.id, projectSlug: project.slug, userId });
  return { next: `/projects/${project.slug}/uppstart` };
}

// "+ Ny uppgift för steget" on the phase page: a card
// already tied to the Idé phase and the step it's for, so it lands in the
// step's list and counts at the gate. createCard does the membership check.
export async function createStepCard(projectSlug: string, stepKey: string, title: string) {
  const { createCard } = await import("../kanban/actions");
  const { CATEGORY_ORDER } = await import("@/lib/kanbanCategories");
  const text = title.trim();
  if (!text) return { error: "Skriv vad uppgiften är." };
  // The step's own phase: the same card list is used from Dröm to Impact.
  const { phaseOfStep } = await import("@/lib/projectPhase");
  const phase = phaseOfStep(stepKey);
  if (!phase) return { error: "Okänt steg." };
  return createCard(projectSlug, text, "TODO", undefined, undefined, undefined, undefined, undefined, undefined, CATEGORY_ORDER[0], { phase, stepKey });
}

// "Jag börjar" in a step's card list: a real member takes an open card
// (unassigned or already theirs) and moves it to Doing. The move goes
// through moveKanbanCard like every other, so the board's rules hold.
export async function startStepCard(projectSlug: string, cardId: string): Promise<{ ok: true } | { error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Inte inloggad" };
  const userId = session.user.id;
  const card = await prisma.kanbanCard.findUnique({ where: { id: cardId }, select: { projectSlug: true, column: true, assigneeId: true, title: true, createdById: true, forMany: true, forManyFromId: true } });
  if (!card || card.projectSlug !== projectSlug) return { error: "Uppgiften finns inte." };
  if (!card.assigneeId && isForOthers(card, userId)) return { error: OWN_DREAM_MESSAGE };
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project || !(await isRealMember(project.id, userId))) return { error: "Bara projektets medlemmar kan ta uppgiften." };
  if (card.assigneeId && card.assigneeId !== userId) return { error: "Någon annan har redan uppgiften." };
  if (card.column !== "TODO" && card.column !== "BACKLOG") return { error: "Uppgiften är redan påbörjad." };
  if (card.forManyFromId && !card.assigneeId) return { error: "Uppgiften är inte ledig." };
  if (card.forMany) {
    // Open to several (#1010): one's own card, which is what gets started.
    const own = await (await import("@/lib/forMany")).takeForMany(cardId, userId);
    if (!own) return { error: "Uppgiften väntar på en annan uppgift, eller är inte öppen längre." };
    if (own.isNew) await (await import("@/lib/kanbanMove")).moveKanbanCard(own.cardId, "DOING", userId);
    revalidatePath(`/projects/${projectSlug}`, "layout");
    return { ok: true };
  }
  const { moveKanbanCard } = await import("@/lib/kanbanMove");
  if (!card.assigneeId) await prisma.kanbanCard.update({ where: { id: cardId }, data: { assigneeId: userId } });
  const moved = await moveKanbanCard(cardId, "DOING", userId);
  if ("error" in moved && moved.error) {
    // Don't leave the card assigned when the move itself was refused.
    if (!card.assigneeId) await prisma.kanbanCard.update({ where: { id: cardId }, data: { assigneeId: null } });
    return { error: moved.error };
  }
  revalidatePath(`/projects/${projectSlug}`, "layout");
  return { ok: true };
}

// "Låt AI:n välja": globala mål picked by the AI from the project's
// description and canvas, on the user's click. Replaces the selection and is
// marked as an AI draft (Antagande). No call when the SDG step is MANUAL.
export async function chooseSdgGoalsWithAi(
  projectSlug: string,
): Promise<{ goals: number[]; reasoning: string } | { error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Inte inloggad" };
  const project = await prisma.project.findUnique({
    where: { slug: projectSlug },
    select: {
      id: true, title: true, summary: true, description: true, sdgGoals: true,
      leanCanvas: { select: { purpose: true, impact: true, customerSegments: true, jobsToBeDone: true, solution: true } },
    },
  });
  if (!project) return { error: "Projektet hittades inte" };
  if (!(await canEditProjectContent(project.id, session.user.id))) return { error: "Forbidden" };

  const { mode } = await resolveAiMode({ projectId: project.id, feature: "sdg-suggestion", stepKey: "ai_reviewed" });
  if (mode === "MANUAL") return { error: aiGateMessage("mode") };

  const c = project.leanCanvas;
  const text = [
    project.title,
    project.summary,
    (project.description ?? "").replace(/<[^>]+>/g, " "),
    c?.purpose && `Syfte: ${c.purpose}`,
    c?.impact && `Impact: ${c.impact}`,
    c?.customerSegments && `Kundsegment: ${c.customerSegments}`,
    c?.jobsToBeDone && `Jobs to be done: ${c.jobsToBeDone}`,
    c?.solution && `Lösning: ${c.solution}`,
  ].filter(Boolean).join("\n");

  const { suggestSdgGoals } = await import("@/lib/claude");
  const res = await suggestSdgGoals(text, session.user.id, project.id);
  if (!res || res.goals.length === 0) return { error: "AI:n kunde inte föreslå några mål just nu. Försök igen eller välj själv." };
  const goals = res.goals.slice(0, 3);

  const { recordAiWrite } = await import("@/lib/fieldProvenance");
  await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: project.id }, data: { sdgGoals: goals } });
    await recordAiWrite(tx, { projectId: project.id, entity: "project", field: "sdgGoals", status: "ANTAR" });
  });
  await markChecklistDone(project.id, "ai_reviewed", session.user.id);
  const { creditAiForStep } = await import("@/lib/ideaStepCards");
  await creditAiForStep(projectSlug, "ai_reviewed");
  revalidatePath(`/projects/${projectSlug}`, "layout");
  return { goals, reasoning: res.reasoning };
}

// The project's cover image, uploaded straight from "Om projektet".
export async function updateProjectImage(projectSlug: string, imageUrl: string): Promise<{ ok: true } | { error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Inte inloggad" };
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) return { error: "Projektet hittades inte" };
  if (!(await canEditProjectContent(project.id, session.user.id))) return { error: "Forbidden" };
  const url = imageUrl.trim();
  if (!url) return { error: "Ingen bild" };
  await prisma.project.update({ where: { id: project.id }, data: { imageUrl: url } });
  const { PROJECTS_LIST_TAG, invalidateListCache } = await import("@/lib/listCache");
  invalidateListCache(PROJECTS_LIST_TAG);
  revalidatePath(`/projects/${projectSlug}`, "layout");
  return { ok: true };
}

// "Låt AI:n skriva ett förslag" on "Om projektet": a summary and description
// drafted from what exists at this, the first step — the Drömsamtal (if the
// project started with one) and the team's own title and text. Not the
// canvas: it comes later in the phase. Only returned — nothing is written until the user picks "Använd
// förslaget" (applyAboutDraft).
export async function draftAboutText(
  projectSlug: string,
): Promise<{ summary: string; descriptionHtml: string } | { error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Inte inloggad" };
  const project = await prisma.project.findUnique({
    where: { slug: projectSlug },
    select: { id: true, title: true, summary: true, description: true, dreamConversation: { select: { roomId: true } } },
  });
  if (!project) return { error: "Projektet hittades inte" };
  if (!(await canEditProjectContent(project.id, session.user.id))) return { error: "Forbidden" };

  const { getAiClientFor } = await import("@/lib/aiMode");
  const gate = await getAiClientFor({
    task: "idea.about-text", initiator: "USER",
    kind: "assist",
    userId: session.user.id,
    projectId: project.id,
    stepKey: "dream_defined",
    language: "project",
  });
  if (!gate.ok) return { error: aiGateMessage(gate.reason) };

  const transcript = project.dreamConversation ? await buildTranscript(project.dreamConversation.roomId) : "";
  const context = [
    `Projektnamn: ${project.title}`,
    project.summary && `Nuvarande sammanfattning: ${project.summary}`,
    project.description && `Nuvarande beskrivning: ${project.description.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}`,
    transcript && `Drömsamtalet:\n${transcript}`,
  ].filter(Boolean).join("\n");
  if (!project.summary?.trim() && !project.description?.trim() && !transcript) {
    return { error: "Skriv några rader om er idé först, så har AI:n något att utgå från." };
  }

  try {
    const res = await gate.client.messages.create({
      model: TASK_MODEL,
      max_tokens: 1500,
      system: ABOUT_DRAFT_PROMPT,
      tools: [ABOUT_DRAFT_TOOL],
      tool_choice: { type: "tool", name: ABOUT_DRAFT_TOOL.name },
      messages: [{ role: "user", content: wrapUntrusted("projektets material", context) }],
    });
    const block = res.content.find((b) => b.type === "tool_use");
    const input = (block && "input" in block ? block.input : {}) as { summary?: unknown; paragraphs?: unknown };
    const summary = typeof input.summary === "string" ? input.summary.trim() : "";
    const paragraphs = Array.isArray(input.paragraphs) ? input.paragraphs.filter((p): p is string => typeof p === "string" && !!p.trim()) : [];
    if (!summary || paragraphs.length === 0) return { error: "AI:n kunde inte skriva ett förslag just nu. Försök igen." };
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return { summary, descriptionHtml: paragraphs.map((p) => `<p>${esc(p.trim())}</p>`).join("") };
  } catch (e) {
    logger.error("about draft failed", { projectSlug, error: e instanceof Error ? e.message : String(e) });
    return { error: "AI:n kunde inte skriva ett förslag just nu. Försök igen." };
  }
}

// "Använd förslaget": writes the AI's summary and description, marked as an
// AI draft (Antagande) like every other AI-written field.
export async function applyAboutDraft(projectSlug: string, summary: string, descriptionHtml: string): Promise<{ ok: true } | { error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Inte inloggad" };
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) return { error: "Projektet hittades inte" };
  if (!(await canEditProjectContent(project.id, session.user.id))) return { error: "Forbidden" };
  const { sanitizeHtml } = await import("@/lib/sanitizeHtml");
  const { recordAiWrite } = await import("@/lib/fieldProvenance");
  await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: project.id }, data: { summary: summary.trim(), description: sanitizeHtml(descriptionHtml) } });
    await recordAiWrite(tx, { projectId: project.id, entity: "project", field: "summary", status: "ANTAR" });
    await recordAiWrite(tx, { projectId: project.id, entity: "project", field: "description", status: "ANTAR" });
  });
  const { creditAiForStep } = await import("@/lib/ideaStepCards");
  await creditAiForStep(projectSlug, "dream_defined");
  const { PROJECTS_LIST_TAG, invalidateListCache } = await import("@/lib/listCache");
  invalidateListCache(PROJECTS_LIST_TAG);
  revalidatePath(`/projects/${projectSlug}`, "layout");
  return { ok: true };
}

// "Låt AI:n föreslå intervjufrågor": a guide drafted from the assumptions
// (lib/ideaFill draftInterviewGuide). Only returned; "Använd som vår
// intervjuguide" (applyInterviewGuide) saves it in the wiki.
export async function draftInterviewGuideAction(projectSlug: string): Promise<{ html: string } | { error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Inte inloggad" };
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) return { error: "Projektet hittades inte" };
  if (!(await canEditProjectContent(project.id, session.user.id))) return { error: "Forbidden" };
  const { getAiClientFor } = await import("@/lib/aiMode");
  const gate = await getAiClientFor({
    task: "idea.interview-guide", initiator: "USER",
    kind: "assist",
    userId: session.user.id,
    projectId: project.id,
    stepKey: "target_audience_interviews",
    language: "project",
  });
  if (!gate.ok) return { error: aiGateMessage(gate.reason) };
  try {
    const { draftInterviewGuide } = await import("@/lib/ideaFill");
    const html = await draftInterviewGuide(gate.client, { projectId: project.id, projectSlug });
    if (!html) return { error: "AI:n kunde inte föreslå frågor just nu. Försök igen." };
    return { html };
  } catch (e) {
    logger.error("interview guide draft failed", { projectSlug, error: e instanceof Error ? e.message : String(e) });
    return { error: "AI:n kunde inte föreslå frågor just nu. Försök igen." };
  }
}

export async function applyInterviewGuide(projectSlug: string, html: string): Promise<{ ok: true } | { error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Inte inloggad" };
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true, contentLocale: true } });
  if (!project) return { error: "Projektet hittades inte" };
  if (!(await canEditProjectContent(project.id, session.user.id))) return { error: "Forbidden" };
  const { sanitizeHtml } = await import("@/lib/sanitizeHtml");
  const content = sanitizeHtml(html);
  const existing = await prisma.wikiPage.findUnique({
    where: { projectSlug_slug: { projectSlug, slug: "intervjuguide" } },
    select: { id: true, title: true, content: true, order: true },
  });
  if (existing) {
    // The wiki keeps no history, so the old guide is saved as its own page
    // before it's replaced — nothing the team wrote is lost.
    const day = new Date().toISOString().slice(0, 10);
    await prisma.$transaction([
      prisma.wikiPage.create({
        data: {
          projectSlug,
          slug: `intervjuguide-${Date.now()}`,
          title: `${existing.title} (${day})`,
          content: existing.content,
          order: existing.order + 1,
          createdById: session.user.id,
        },
      }),
      prisma.wikiPage.update({ where: { id: existing.id }, data: { content, updatedById: session.user.id } }),
    ]);
  } else {
    const aiUser = await getAgentUser("analyst");
    const maxOrder = await prisma.wikiPage.aggregate({ where: { projectSlug }, _max: { order: true } });
    await prisma.wikiPage.create({
      data: {
        projectSlug,
        slug: "intervjuguide",
        title: draftText(project.contentLocale).titleInterviewGuide,
        content,
        order: (maxOrder._max.order ?? -1) + 1,
        createdById: aiUser.id,
      },
    });
  }
  revalidatePath(`/projects/${projectSlug}`, "layout");
  return { ok: true };
}

// "Klart med steget": marks an Idé step done in the checklist — which is what
// the header's phase bar, the step's status, the phase gate and the guide all
// read — and, if asked, moves the step's open cards to Done on the board.
// Cards move through moveKanbanCard, the board's own path: same membership,
// subtask and token rules as dragging them there. "Ångra" only un-marks the
// step; cards stay where they are.
/** What "Klar" would do with one open card of the step. */
export type StepDoneOutcome =
  /** Moves to Done and pays out. */
  | "done"
  /** The approver's own assistant worked on it: goes to Review for another lead. */
  | "review"
  /** Already waits in Review for another lead (own assistant's card): stays. */
  | "otherLead"
  /** Subtasks not done: stays where it is. */
  | "subtasks";

export type StepDonePreviewCard = {
  id: string;
  title: string;
  column: string;
  outcome: StepDoneOutcome;
  /**
   * Who gets what if the card moves to Done: the work share per person, the
   * creator's bonus and the approver's bonus, each to its actual recipient
   * (an agent's share goes to Stiftelsen GoodTribes). Rounded to a tenth.
   */
  payouts: { name: string | null; tokens: number; kind: "work" | "creator" | "approver" }[];
  awaitingDecision: boolean;
  needsHelp: boolean;
};

export type StepDonePreview = { cards: StepDonePreviewCard[]; signature: string };

/**
 * What "Klar" would do to the step's open cards (#840): each card, what
 * happens to it, and who gets its tokens, worked out with the move's own
 * rules (subtasks, another lead for one's own assistant's card,
 * computeCardPayees, cardWorth, agents' shares to the stewardship account).
 * The signature lets the confirmation refuse anything the lead didn't see
 * (Codex, 1e30ee99). Nothing is written here.
 */
async function buildStepDonePreview(projectSlug: string, projectId: string, stepKey: string, userId: string): Promise<StepDonePreview> {
  const [{ cardCompletionPayouts }, { cardWorth }, { agentUserIds, isAgentEmail, STEWARD }, { anotherLeadMustApprove }] = await Promise.all([
    import("@/lib/payoutMath"),
    import("@/lib/projectTimeline"),
    import("@/lib/aiAgents"),
    import("@/lib/assistantApprovalRules"),
  ]);
  const open = await prisma.kanbanCard.findMany({
    // "Klar" exists on the Dröm steps (setStepDone checks the key).
    where: { projectSlug, phase: { in: ["IDEA", "SPRINT"] }, stepKey, column: { not: "DONE" }, source: { not: "github" }, ...NOT_WAITED_FOR },
    select: {
      id: true, title: true, column: true, priority: true, lockedTokenValue: true, assigneeId: true, createdById: true, viaAssistantUserId: true, forManyFromId: true,
      awaitingDecisionAt: true, needsHelpAt: true, subtasks: { select: { id: true, done: true, completedById: true }, orderBy: { id: "asc" } },
    },
    orderBy: { createdAt: "asc" },
  });
  // Another lead must approve one's own work, unless one may (#1113), and one's
  // own assistant's work, unless one leads alone.
  const [otherLeads, agents] = await Promise.all([
    prisma.projectMember.findMany({ where: { projectId, role: { in: [...PROJECT_LEAD_ROLES] }, userId: { not: userId } }, select: { userId: true } }),
    agentUserIds(),
  ]);
  const me = await approverIn(projectId, userId);
  const selfApprovalBlocked = anotherLeadMustApprove(otherLeads.map((m) => m.userId), agents);

  const rows = open.map((c) => {
    const outcome: StepDoneOutcome = c.subtasks.some((st) => !st.done)
      ? "subtasks"
      : !mayFinish(c, me) || (c.viaAssistantUserId === userId && selfApprovalBlocked)
        ? c.column === "REVIEW" ? "otherLead" : "review"
        : "done";
    // The same payouts the move mints: no bonus for one's own work (#918).
    const payouts =
      outcome === "done"
        ? cardCompletionPayouts({ title: c.title, tokenValue: cardWorth(c), subtasks: c.subtasks, assigneeId: c.assigneeId, createdById: c.createdById, approverId: userId, viaAssistantUserId: c.viaAssistantUserId, forManyFromId: c.forManyFromId })
        : [];
    return { c, outcome, payouts };
  });
  const ids = [...new Set(rows.flatMap((r) => r.payouts.map((p) => p.userId)))];
  const users = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } }) : [];
  // An agent's tokens land with the stewardship account (payeeFor in lib/tokens.ts).
  const nameOf = (id: string) => {
    const u = users.find((x) => x.id === id);
    return u && isAgentEmail(u.email) && u.email !== STEWARD.email ? STEWARD.name : (u?.name ?? null);
  };
  const cards = rows.map(({ c, outcome, payouts }) => ({
    id: c.id,
    title: c.title,
    column: c.column,
    outcome,
    payouts: payouts.map((p) => ({ name: nameOf(p.userId), tokens: Math.round(p.tokens * 10) / 10, kind: p.kind })),
    awaitingDecision: !!c.awaitingDecisionAt,
    needsHelp: !!c.needsHelpAt,
  }));
  // Everything that changes what happens or who gets paid, per card (and
  // the title the lead read): checked again for each card right before it
  // moves (Codex, a5b6dd08).
  const entries = rows.map(({ c, outcome, payouts }) => [c.id, c.title, c.column, outcome, c.assigneeId, c.createdById, cardWorth(c), payouts.map((p) => [p.userId, p.tokens]), c.subtasks.map((st) => [st.id, st.done, st.completedById]), !!c.awaitingDecisionAt, !!c.needsHelpAt]);
  return { cards, signature: JSON.stringify(entries) };
}

/** A signature's per-card entries, by card id (the id is each entry's first field). */
function entriesById(signature: string | undefined): Map<string, string> {
  try {
    const list = JSON.parse(signature ?? "[]") as unknown[][];
    return new Map(list.map((e) => [String(e[0]), JSON.stringify(e)]));
  } catch {
    return new Map();
  }
}

export async function previewStepDone(projectSlug: string, stepKey: string): Promise<StepDonePreview | { error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Inte inloggad" };
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) return { error: "Projektet hittades inte" };
  if (!(await hasProjectRole(project.id, session.user.id, PROJECT_LEAD_ROLES))) return { error: "Forbidden" };
  return buildStepDonePreview(projectSlug, project.id, stepKey, session.user.id);
}

/**
 * Marks the step done and, with moveCards, approves exactly what the lead
 * saw: the preview is worked out again and must match `signature`, or
 * nothing happens and the new preview comes back to look at (Codex,
 * 1e30ee99: a card changed or added after the preview was paid out).
 */
export async function setStepDone(
  projectSlug: string,
  stepKey: string,
  done: boolean,
  moveCards: boolean,
  signature?: string,
): Promise<
  | { ok: true; moved: number; toReview: number; notMoved: string[] }
  | { changed: StepDonePreview; partial?: { moved: number; toReview: number; notMoved: string[] } }
  | { error: string }
> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Inte inloggad" };
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) return { error: "Projektet hittades inte" };
  if (!(await hasProjectRole(project.id, session.user.id, PROJECT_LEAD_ROLES))) return { error: "Forbidden" };
  const { INITIATIVE_CHECKLIST_ITEMS } = await import("@/lib/projectPhase");
  if (!INITIATIVE_CHECKLIST_ITEMS.IDEA.some((i) => i.key === stepKey)) return { error: "Okänt steg" };

  if (!done) {
    await prisma.initiativeChecklistItem.deleteMany({ where: { projectId: project.id, itemKey: stepKey } });
    revalidatePath(`/projects/${projectSlug}`, "layout");
    return { ok: true, moved: 0, toReview: 0, notMoved: [] };
  }

  let toMove: StepDonePreviewCard[] = [];
  if (moveCards) {
    const now = await buildStepDonePreview(projectSlug, project.id, stepKey, session.user.id);
    if (now.signature !== signature) return { changed: now };
    toMove = now.cards.filter((c) => c.outcome === "done" || c.outcome === "review");
  }

  await markChecklistDone(project.id, stepKey, session.user.id);
  let moved = 0;
  let toReview = 0;
  const notMoved: string[] = [];
  if (toMove.length) {
    const { moveKanbanCard } = await import("@/lib/kanbanMove");
    const seen = entriesById(signature);
    for (const card of toMove) {
      // Each card exactly as the lead saw it, right before it moves: a card
      // changed meanwhile stays, unpaid, and the new preview comes back with
      // what already happened (Codex, a5b6dd08). Cards moved before it are
      // Done, so a new attempt never pays them twice.
      const fresh = await buildStepDonePreview(projectSlug, project.id, stepKey, session.user.id);
      if (entriesById(fresh.signature).get(card.id) !== seen.get(card.id)) {
        revalidatePath(`/projects/${projectSlug}`, "layout");
        return { changed: fresh, partial: { moved, toReview, notMoved } };
      }
      const res = await moveKanbanCard(card.id, "DONE", session.user.id);
      if (res && "error" in res && res.error) notMoved.push(card.title);
      else if (card.outcome === "review") toReview++;
      else moved++;
    }
  }
  revalidatePath(`/projects/${projectSlug}`, "layout");
  return { ok: true, moved, toReview, notMoved };
}

