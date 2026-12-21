import { prisma } from "@/lib/prisma";
import { subscribeToKanban } from "@/lib/redis";
import { sseResponse } from "@/lib/sse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  // Kanban boards are readable by anyone who can view the project page (no
  // membership/auth gate — matches the tasks page, which has no access check
  // beyond the project existing), so this route only checks that.
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) return new Response("Not found", { status: 404 });

  return sseResponse(request, (send) =>
    subscribeToKanban(slug, (raw) => send(`event: kanban-change\ndata: ${raw}\n\n`)),
  );
}
