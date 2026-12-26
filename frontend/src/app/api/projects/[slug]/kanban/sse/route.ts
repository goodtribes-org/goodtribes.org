import { auth } from "@/auth";
import { changeFor, mayReadBoard } from "@/lib/boardReader";
import { logger } from "@/lib/logger";
import { subscribeToKanban } from "@/lib/redis";
import { sseResponse } from "@/lib/sse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const userId = (await auth())?.user?.id;
  if (!(await mayReadBoard(slug, userId))) return new Response("Not found", { status: 404 });

  return sseResponse(request, (send) => {
    // One at a time, so the changes keep their order while each is checked.
    let queue = Promise.resolve();
    return subscribeToKanban(slug, (raw) => {
      queue = queue
        .then(() => changeFor(slug, userId, raw))
        .then((change) => { if (change) send(`event: kanban-change\ndata: ${change}\n\n`); })
        .catch((err) => logger.error("kanban change not sent", { slug, err: err instanceof Error ? err.message : String(err) }));
    });
  });
}
