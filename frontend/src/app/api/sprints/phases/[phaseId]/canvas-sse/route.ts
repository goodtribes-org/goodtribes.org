import { prisma } from "@/lib/prisma";
import { subscribeToSprintCanvas } from "@/lib/redis";
import { sseResponse } from "@/lib/sse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ phaseId: string }> }
) {
  const { phaseId } = await params;

  // Same "readable by anyone who can view the project" philosophy as the
  // Kanban SSE route — no membership gate on reading the live stream,
  // only on actually broadcasting a change (see broadcastCanvasChange).
  const phase = await prisma.sprintPhase.findUnique({ where: { id: phaseId }, select: { id: true } });
  if (!phase) return new Response("Not found", { status: 404 });

  return sseResponse(request, (send) =>
    subscribeToSprintCanvas(phaseId, (raw) => send(`event: canvas-change\ndata: ${raw}\n\n`)),
  );
}
