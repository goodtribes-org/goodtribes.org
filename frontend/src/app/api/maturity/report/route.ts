import { NextResponse } from "next/server";
import { wrapUntrusted } from "@/lib/untrusted";
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth";
import { hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { getAiClientFor, aiGateStatus, aiGateMessage } from "@/lib/aiMode";
import { TASK_MODEL, responseText } from "@/lib/aiModels";


export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectSlug } = await req.json() as { projectSlug: string };
  if (!projectSlug) {
    return NextResponse.json({ error: "projectSlug required" }, { status: 400 });
  }

  const projectForAuth = await prisma.project.findUnique({
    where: { slug: projectSlug },
    select: { id: true },
  });
  if (!projectForAuth || !(await hasProjectRole(projectForAuth.id, session.user.id, PROJECT_LEAD_ROLES))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const project = await prisma.project.findUnique({
    where: { slug: projectSlug },
    include: {
      alumni: { select: { id: true } },
      impactMetrics: { select: { label: true, unit: true, currentValue: true } },
      maturity: { select: { score: true } },
      _count: { select: { members: { where: { role: { not: "FOLLOWER" } } } } },
    },
  });

  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // A report the lead asked for — "assist".
  const gate = await getAiClientFor({ task: "maturity.report", initiator: "USER", kind: "assist", userId: session.user.id, projectId: project.id });
  if (!gate.ok) {
    const error =
      gate.reason === "rate_limited"
        ? "Too many AI requests — try again later"
        : gate.reason === "mode"
          ? "AI is turned off in this project's AI settings"
          : gate.reason === "budget_exceeded"
            ? aiGateMessage("budget_exceeded")
            : "AI not configured";
    return NextResponse.json({ error }, { status: aiGateStatus(gate.reason) });
  }
  const { client } = gate;

  const alumniCount = project.alumni.length;
  const score = project.maturity?.score ?? 0;
  const impactSummary = project.impactMetrics.length > 0
    ? project.impactMetrics
        .map((m) => `${m.currentValue} ${m.unit} ${m.label}`)
        .join(", ")
    : "Inga mätvärden registrerade";

  const message = await client.messages.create({
    model: TASK_MODEL,
    max_tokens: 1500,
    system: "Du är en expert på att skriva sammanfattningar av samhällsprojekt på svenska.",
    messages: [
      {
        role: "user",
        content: `Skriv en slutrapport på svenska för projektet nedan.
${wrapUntrusted("projektet", `Projekt: ${project.title}\nBeskrivning: ${project.description ?? "Ej angiven"}\nImpact-mätvärden: ${impactSummary}`)}
Antal bidragsgivare: ${alumniCount}
Mognadsbedömning: ${score}/100

Inkludera: vad projektet åstadkommit, viktigaste lärdomar, och ett uppmuntrande avslut.
Max 400 ord. Använd markdown-rubriker (##).`,
      },
    ],
  });

  const report =
    responseText(message);

  await prisma.projectMaturity.upsert({
    where: { projectSlug },
    create: { projectSlug, finalReport: report },
    update: { finalReport: report },
  });

  return NextResponse.json({ report });
}
