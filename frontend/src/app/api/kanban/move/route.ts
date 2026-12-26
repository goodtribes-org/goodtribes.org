import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { moveFromBoard, SELF_APPROVAL_MESSAGE } from "@/lib/kanbanMove";
import { handInVersion } from "@/lib/taskCardRules";
import { GITHUB_CARD_LOCKED_MESSAGE } from "@/lib/githubSync";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }

  const { cardId, newColumn, overrides, from, version, seen } = await req.json();
  if (!cardId || !newColumn) {
    return NextResponse.json({ error: "Missing cardId or newColumn" }, { status: 400 });
  }

  const result = await moveFromBoard(cardId, newColumn, session.user.id, overrides, { from, version, seen });
  if ("error" in result) {
    // A GitHub-mirrored card exists, it just may not be moved — 403, not 404.
    const status = result.error === GITHUB_CARD_LOCKED_MESSAGE || result.error === SELF_APPROVAL_MESSAGE ? 403 : result.error === "gone" || result.error === "changed" ? 409 : 404;
    return NextResponse.json({ error: result.error }, { status });
  }

  // The next move of the same card has to name this hand-in.
  return NextResponse.json({ ok: true, version: handInVersion(result.card) });
}
