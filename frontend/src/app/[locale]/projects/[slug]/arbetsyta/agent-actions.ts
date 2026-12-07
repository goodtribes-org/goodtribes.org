"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isRealMember } from "@/lib/authz";
import { markCardNeedsHelp } from "@/lib/cardHelp";
import { getAgentUser } from "@/lib/aiAgents";
import { persistAiMessage } from "@/lib/aiThreadReply";
import { cardPhaseFor } from "@/lib/phaseWork";
import { FALLBACK_CARD_CATEGORY } from "@/lib/projectAgentRules";
import { createCard } from "../(workspace)/kanban/actions";

// The first line of a posted summary: what it is and who chose to post it,
// in the project's language. `count` is the number of posts it covers.
function summaryIntro(count: number, approver: string | null, lang: string): string {
  const who = approver?.trim() || (lang === "en" ? "a member" : "en medlem");
  return lang === "en"
    ? `Summary of the latest ${count} posts, posted by ${who}:`
    : `Sammanfattning av de senaste ${count} inläggen, postad av ${who}:`;
}

// Förslag från agenterna (steg 14b, #526). A real member approves or removes
// each one; an approved suggestion goes through the ordinary path, signed by
// the person who approved it (the card's creator, the marker) — only the
// summary is posted by the project lead agent, since it wrote it.

type Result = { ok: true } | { ok: false; error: string };

async function load(id: string, userId: string) {
  const s = await prisma.agentSuggestion.findUnique({
    where: { id },
    select: { id: true, kind: true, title: true, body: true, cardId: true, stepKey: true, category: true, status: true, project: { select: { id: true, slug: true, phase: true, contentLocale: true } } },
  });
  if (!s || !(await isRealMember(s.project.id, userId))) return null;
  return s;
}

// Taken atomically, so two members pressing at once can't both act on it.
async function claim(id: string, status: "ACCEPTED" | "DISMISSED", userId: string) {
  const res = await prisma.agentSuggestion.updateMany({ where: { id, status: "OPEN" }, data: { status, handledById: userId, handledAt: new Date() } });
  return res.count > 0;
}

const reopen = (id: string) => prisma.agentSuggestion.update({ where: { id }, data: { status: "OPEN", handledById: null, handledAt: null } });

export async function acceptAgentSuggestion(id: string): Promise<Result> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false, error: "Not logged in" };
  const s = await load(id, userId);
  if (!s) return { ok: false, error: "Not found" };
  if (!(await claim(id, "ACCEPTED", userId))) return { ok: false, error: "handled" };

  let error: string | null = null;
  if (s.kind === "STUCK_CARD" && s.cardId) {
    const res = await markCardNeedsHelp(s.cardId, userId);
    if ("error" in res) error = res.error;
  } else if (s.kind === "SUMMARY" && s.body) {
    const channel = await prisma.room.findFirst({ where: { type: "PROJECT_CHANNEL", projectId: s.project.id }, orderBy: { order: "asc" }, select: { id: true } });
    if (!channel) error = "No channel";
    else {
      const writer = await getAgentUser("project-lead");
      const intro = summaryIntro(Number(s.title) || 0, session?.user?.name ?? null, s.project.contentLocale);
      await persistAiMessage(channel.id, `${intro}\n${s.body}`, writer.id);
    }
  } else if (s.kind === "NEXT_CARD") {
    const res = await createCard(s.project.slug, s.title, "TODO", s.body ?? undefined, undefined, undefined, undefined, undefined, undefined, s.category ?? FALLBACK_CARD_CATEGORY, {
      phase: cardPhaseFor(s.project.phase),
      stepKey: s.stepKey,
    });
    if ("error" in res && res.error) error = String(res.error);
  }
  if (error) {
    await reopen(id);
    return { ok: false, error };
  }
  revalidatePath(`/projects/${s.project.slug}/arbetsyta`);
  return { ok: true };
}

export async function dismissAgentSuggestion(id: string): Promise<Result> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false, error: "Not logged in" };
  const s = await load(id, userId);
  if (!s) return { ok: false, error: "Not found" };
  await claim(id, "DISMISSED", userId);
  revalidatePath(`/projects/${s.project.slug}/arbetsyta`);
  return { ok: true };
}
