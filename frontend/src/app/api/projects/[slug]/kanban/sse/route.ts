import { prisma } from "@/lib/prisma";
import { subscribeToKanban } from "@/lib/redis";
import { sseResponse } from "@/lib/sse";
import { auth } from "@/auth";
import { canViewDraft } from "@/lib/projectVisibility";
import { withoutQuestion } from "@/lib/cardAwaitingRules";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  // The same rule as the board itself: a published project is open to all, a
  // draft, removed or hidden one only to the team and site admins.
  const [project, session] = await Promise.all([
    prisma.project.findUnique({ where: { slug }, select: { id: true, publishedAt: true, removedAt: true, hiddenAt: true } }),
    auth(),
  ]);
  const inside = !!project && (await canViewDraft(project.id, session?.user?.id));
  if (!project || (!inside && (!project.publishedAt || project.removedAt || project.hiddenAt))) return new Response("Not found", { status: 404 });

  // What a card waits for a decision about stays in the team.
  const forViewer = (raw: string) => {
    if (inside) return raw;
    const change = JSON.parse(raw) as { card?: object };
    return JSON.stringify(change.card ? { ...change, card: withoutQuestion(change.card) } : change);
  };

  return sseResponse(request, (send) =>
    subscribeToKanban(slug, (raw) => send(`event: kanban-change\ndata: ${forViewer(raw)}\n\n`)),
  );
}
