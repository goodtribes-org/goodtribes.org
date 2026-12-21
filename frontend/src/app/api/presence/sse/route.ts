import { auth } from "@/auth";
import { subscribeToPresence } from "@/lib/redis";
import { sseResponse } from "@/lib/sse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Subscribes to many presence:${userId} channels at once (up to 100, same
// cap as /api/presence/status) so one page's worth of dots (e.g. the DM
// sidebar) shares a single connection instead of one per dot.
export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return new Response("Unauthorized", { status: 401 });

  const userIds = (new URL(request.url).searchParams.get("userIds") ?? "")
    .split(",")
    .filter(Boolean)
    .slice(0, 100);
  if (userIds.length === 0) return new Response("Bad Request", { status: 400 });

  return sseResponse(request, (send) => {
    const unsubscribers = userIds.map((id) =>
      subscribeToPresence(id, (raw) => {
        const parsed = JSON.parse(raw);
        send(`event: presence\ndata: ${JSON.stringify({ userId: id, online: !!parsed.online })}\n\n`);
      }),
    );
    return () => unsubscribers.forEach((u) => u());
  });
}
