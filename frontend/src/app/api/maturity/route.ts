import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { getAiClientFor } from "@/lib/aiMode";
import { calculateMaturityScore } from "@/lib/projectMaturity";
import { AI_MODEL_SMART, responseText } from "@/lib/aiModels";


export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { projectSlug } = body as { projectSlug?: string };
  if (!projectSlug) {
    return NextResponse.json({ error: "projectSlug required" }, { status: 400 });
  }

  const score = await calculateMaturityScore(projectSlug);

  const existing = await prisma.projectMaturity.findUnique({ where: { projectSlug } });

  let scalingPlan: string | null = existing?.scalingPlan ?? null;

  // Written automatically once the score crosses 70, without anyone asking —
  // "agent" kind, so it only happens in AGENT mode (or a legacy project).
  const project =
    score >= 70 && !scalingPlan
      ? await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } })
      : null;
  const gate = project
    ? await getAiClientFor({ task: "maturity.scaling-plan", initiator: "USER", kind: "agent", userId: session.user.id, projectId: project.id })
    : null;
  if (gate?.ok) {
    const { client } = gate;
    {
      try {
        const response = await client.messages.create({
          // Downgraded from claude-opus-4-8 2026-09-29: this writes ~400-600
          // words of prose, not a scored rubric, so Sonnet (not Haiku) is the
          // safe cost cut — cuts cost meaningfully without the quality risk
          // of a much smaller model on open-ended strategic writing.
          model: AI_MODEL_SMART,
          max_tokens: 1024,
          system:
            "Du är en erfaren skalningsexpert för sociala projekt. Skriv ett konkret och inspirerande skalningsplan på svenska. Använd markdown-formatering.",
          messages: [
            {
              role: "user",
              content:
                `Projektet "${projectSlug}" har uppnått en mognadspoäng på ${score}/100 och är redo att skalas. ` +
                "Skriv en detaljerad skalningsplan (ca 400-600 ord) som täcker: " +
                "1) Hur projektet kan replikeras i nya regioner/sammanhang, " +
                "2) Vilka resurser och kompetenser som behövs, " +
                "3) Kritiska framgångsfaktorer, " +
                "4) Förslag på nästa konkreta steg.",
            },
          ],
        });
        const text =
          responseText(response) || null;
        if (text) {
          scalingPlan = text;
          await prisma.projectMaturity.update({
            where: { projectSlug },
            data: { scalingPlan: text, scaleInitiatedAt: new Date() },
          });
        }
      } catch {
        // AI plan generation failed — continue without it
      }
    }
  }

  return NextResponse.json({ score, scalingPlan });
}
