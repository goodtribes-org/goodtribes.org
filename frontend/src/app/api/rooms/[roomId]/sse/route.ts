import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getRoomAccess } from "@/lib/roomAuth";
import { subscribeToRoom } from "@/lib/redis";
import { sseResponse } from "@/lib/sse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ roomId: string }> }
) {
  const { roomId } = await params;

  const session = await auth();

  const access = await getRoomAccess(roomId, session?.user?.id ?? null);
  if (!access?.canRead) return new Response("Forbidden", { status: 403 });

  const lastEventId = request.headers.get("last-event-id");
  const since: Date = lastEventId ? new Date(lastEventId) : new Date(Date.now() - 60_000);

  return sseResponse(request, async (send) => {
    // Catch up on anything missed while disconnected, then switch to live delivery.
    try {
      const missed = await prisma.message.findMany({
        where: { roomId, threadParentId: null, createdAt: { gt: since } },
        include: {
          author: { select: { id: true, name: true, image: true } },
          reactions: { select: { emoji: true, userId: true } },
          attachments: { select: { id: true, key: true, name: true, mimeType: true, size: true } },
          _count: { select: { threadReplies: true } },
        },
        orderBy: { createdAt: "asc" },
      });
      for (const msg of missed) {
        const eventId = msg.createdAt.toISOString();
        send(`id: ${eventId}\nevent: message\ndata: ${JSON.stringify({ type: "created", message: msg })}\n\n`);
      }
    } catch {
      // DB error on catch-up — still proceed to live subscription below
    }

    return subscribeToRoom(roomId, (raw) => {
      const parsed = JSON.parse(raw);
      const eventId = parsed.message?.createdAt ?? new Date().toISOString();
      send(`id: ${eventId}\nevent: message\ndata: ${raw}\n\n`);
    });
  });
}
