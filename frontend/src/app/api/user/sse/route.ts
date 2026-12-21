import { auth } from "@/auth";
import { subscribeToUser } from "@/lib/redis";
import { sseResponse } from "@/lib/sse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Live-only — no DB catch-up. HeaderMine/MessagesSidebar
// each already do their own initial REST fetch on mount for the current
// snapshot; this stream only needs to deliver new events from connection
// time onward (see plan for the accepted race-window trade-off).
export async function GET(request: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return new Response("Unauthorized", { status: 401 });

  return sseResponse(request, (send) =>
    subscribeToUser(userId, (raw) => {
      const parsed = JSON.parse(raw);
      const eventName = parsed.type === "notification" ? "notification" : "room-message";
      send(`event: ${eventName}\ndata: ${raw}\n\n`);
    }),
  );
}
