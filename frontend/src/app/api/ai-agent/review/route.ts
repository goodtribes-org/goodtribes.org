import { NextRequest, NextResponse } from "next/server";
import { wrapUntrusted } from "@/lib/untrusted";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { getAiClientFor, aiGateStatus, aiGateMessage } from "@/lib/aiMode";
import { hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { GITHUB_CARD_LOCKED_MESSAGE } from "@/lib/githubSync";
import { awardTokens } from "@/lib/tokens";
import { AI_MODEL_SMART, responseText } from "@/lib/aiModels";


function buildSystemPrompt(projectTitle: string, projectDescription: string | null, agentType: string): string {
  const base = `Du är en professionell projektmedlem i projektet '${projectTitle}'.
Projektbeskrivning: ${projectDescription ?? "Ej angiven"}
Leverera alltid ett strukturerat svar i markdown-format.`;

  const typeAddition: Record<string, string> = {
    writer: "Du är en professionell skribent. Skriv tydlig, engagerande text.",
    analyst: "Du är en analytiker. Analysera noggrant och presentera slutsatser strukturerat.",
    researcher: "Du är en researcher. Sammanfatta relevant information tydligt med källhänvisningar där möjligt.",
  };

  const addition = typeAddition[agentType] ?? "";
  return addition ? `${base}\n${addition}` : base;
}

export async function POST(req: NextRequest) {
  // No blanket AI check here: approve/reject never call the model, so they
  // keep working even when AI is unconfigured or the project is MANUAL.
  // Only the revision branch goes through the AI gate.
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { aiTaskRunId, decision, feedback } = body as {
    aiTaskRunId: string;
    decision: "approved" | "revision" | "rejected";
    feedback?: string;
  };

  const aiTaskRun = await prisma.aiTaskRun.findUnique({
    where: { id: aiTaskRunId },
    include: {
      kanbanCard: {
        include: {
          project: { select: { id: true, title: true, description: true, slug: true } },
          estimate: true,
        },
      },
      reviews: true,
    },
  });

  if (!aiTaskRun) {
    return NextResponse.json({ error: "AI task run not found" }, { status: 404 });
  }
  // Reviewing is a project lead's call, matching the kanban rule that only
  // leads move cards to DONE (kanbanMove.ts): approval moves the card to
  // DONE and awards tokens, a revision spends AI budget. Checked before any
  // AI call or DB write.
  if (!(await hasProjectRole(aiTaskRun.kanbanCard.project.id, session.user.id, PROJECT_LEAD_ROLES))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Both branches below force the card into DONE/REVIEW; GitHub owns that column.
  if (aiTaskRun.kanbanCard.source === "github") {
    return NextResponse.json({ error: GITHUB_CARD_LOCKED_MESSAGE }, { status: 403 });
  }

  const revisionCount = aiTaskRun.reviews.filter((r) => r.decision === "revision").length;

  // Escalate if revision limit reached
  const effectiveDecision =
    decision === "revision" && revisionCount >= 3 ? "escalated" : decision;

  if (effectiveDecision === "approved") {
    await prisma.aiTaskRun.update({
      where: { id: aiTaskRunId },
      data: { status: "approved" },
    });

    await prisma.aiTaskReview.create({
      data: {
        aiTaskRunId,
        reviewerId: session.user.id,
        decision: "approved",
        feedback: feedback ?? null,
      },
    });

    await prisma.kanbanCard.update({
      where: { id: aiTaskRun.kanbanCardId },
      data: { column: "DONE" },
    });

    // Award tokens: 20% of estimate.aiHours, minimum 0.5
    const estimatedHours = aiTaskRun.kanbanCard.estimate?.aiHours ?? 0;
    const tokensAwarded = Math.max(estimatedHours * 0.2, 0.5);

    await prisma.$transaction(async (tx) => {
      await awardTokens(tx, {
        userId: session.user.id,
        projectSlug: aiTaskRun.kanbanCard.project.slug,
        kanbanCardId: aiTaskRun.kanbanCardId,
        tokens: tokensAwarded,
        reason: "AI task review: approved",
      });
    });

    return NextResponse.json({ success: true });
  }

  if (effectiveDecision === "escalated") {
    await prisma.aiTaskRun.update({
      where: { id: aiTaskRunId },
      data: { status: "escalated" },
    });

    await prisma.aiTaskReview.create({
      data: {
        aiTaskRunId,
        reviewerId: session.user.id,
        decision: "escalated",
        feedback: feedback ?? null,
      },
    });

    return NextResponse.json({ success: true, escalated: true });
  }

  if (decision === "revision") {
    // A revision re-runs the agent on the card — same "agent" kind as the
    // original run.
    const gate = await getAiClientFor({
      task: "kanban.agent-revision", initiator: "USER",
      kind: "agent",
      userId: session.user.id,
      projectId: aiTaskRun.kanbanCard.project.id,
    });
    if (!gate.ok) {
      const error =
        gate.reason === "mode"
          ? "AI agent mode is turned off for this project"
          : gate.reason === "rate_limited"
            ? "Too many AI requests — try again later"
            : gate.reason === "budget_exceeded"
            ? aiGateMessage("budget_exceeded")
            : "AI not configured";
      return NextResponse.json({ error }, { status: aiGateStatus(gate.reason) });
    }
    const { client } = gate;

    const newAttemptNumber = aiTaskRun.attemptNumber + 1;

    const newRun = await prisma.aiTaskRun.create({
      data: {
        kanbanCardId: aiTaskRun.kanbanCardId,
        agentType: aiTaskRun.agentType,
        status: "running",
        attemptNumber: newAttemptNumber,
        feedback: feedback ?? null,
      },
    });

    try {
      const card = aiTaskRun.kanbanCard;
      const systemPrompt = buildSystemPrompt(
        card.project.title,
        card.project.description,
        aiTaskRun.agentType,
      );
      const baseUserMessage = `Utför uppgiften som beskrivs i kortet nedan.\n\n${wrapUntrusted("kortet", `**${card.title}**\n\n${card.description ?? ""}`)}`;
      const userMessage = feedback
        ? `${baseUserMessage}\n\nPrevious attempt feedback: ${feedback}`
        : baseUserMessage;

      const message = await client.messages.create({
        model: AI_MODEL_SMART,
        max_tokens: 2000,
        system: systemPrompt,
        messages: [{ role: "user", content: userMessage }],
      });

      const outputMarkdown =
        responseText(message);

      await prisma.aiTaskRun.update({
        where: { id: newRun.id },
        data: {
          status: "awaiting_review",
          outputMarkdown,
          completedAt: new Date(),
        },
      });

      await prisma.kanbanCard.update({
        where: { id: aiTaskRun.kanbanCardId },
        data: { column: "REVIEW" },
      });

      await prisma.aiTaskReview.create({
        data: {
          aiTaskRunId,
          reviewerId: session.user.id,
          decision: "revision",
          feedback: feedback ?? null,
        },
      });

      return NextResponse.json({ success: true, newRunId: newRun.id });
    } catch {
      await prisma.aiTaskRun.update({
        where: { id: newRun.id },
        data: { status: "escalated" },
      });
      return NextResponse.json({ error: "AI revision failed" }, { status: 500 });
    }
  }

  if (decision === "rejected") {
    await prisma.aiTaskRun.update({
      where: { id: aiTaskRunId },
      data: { status: "rejected" },
    });

    await prisma.aiTaskReview.create({
      data: {
        aiTaskRunId,
        reviewerId: session.user.id,
        decision: "rejected",
        feedback: feedback ?? null,
      },
    });

    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Invalid decision" }, { status: 400 });
}
