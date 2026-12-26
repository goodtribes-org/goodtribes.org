"use server";

import { auth } from "@/auth";
import { getAiClientFor } from "@/lib/aiMode";
import { TASK_MODEL } from "@/lib/aiModels";
import { isAiProjectStartAvailable } from "@/lib/aiProjectStart";
import { MAX_ASKS, asksSoFar, parseCoachAnswer, parseTalk, type CoachAnswer } from "@/lib/dreamTalkRules";
import { logger } from "@/lib/logger";
import { DREAM_TALK_SYSTEM, DREAM_TALK_TOOL } from "@/lib/prompts/dreamTalk";
import { wrapUntrusted } from "@/lib/untrusted";

/**
 * The Coach's next words about the dream (#984), for someone logged in. Null
 * whenever it can't answer (logged out, off, no credits, an error): the page
 * then goes on with its fixed questions in the same conversation. Nothing of
 * the conversation is stored.
 */
export async function talkAboutDream(raw: unknown): Promise<CoachAnswer | null> {
  const msgs = parseTalk(raw);
  if (msgs.at(-1)?.from !== "you") return null;
  const user = (await auth())?.user;
  const userId = user?.id;
  if (!userId || user.needsAgreementConsent || !(await isAiProjectStartAvailable(userId))) return null;
  const gate = await getAiClientFor({ task: "dream.talk", initiator: "USER", kind: "assist", userId, projectId: null });
  if (!gate.ok) return null;

  const asked = asksSoFar(msgs);
  const talk = msgs.map((m) => `${m.from === "you" ? "Personen" : "Coachen"}: ${m.text}`).join("\n\n");
  const limit = asked >= MAX_ASKS ? " Du får inte ställa fler; välj mirror eller save." : "";
  try {
    const response = await gate.client.messages.create(
      {
        model: TASK_MODEL,
        max_tokens: 700,
        system: DREAM_TALK_SYSTEM,
        tools: [DREAM_TALK_TOOL],
        tool_choice: { type: "tool", name: DREAM_TALK_TOOL.name },
        messages: [{ role: "user", content: `Samtalet hittills:\n${wrapUntrusted("samtalet", talk)}\n\nFrågor du har ställt: ${asked} av högst ${MAX_ASKS}.${limit}\n\nSkriv ditt nästa svar.` }],
      },
      { timeout: 25_000, maxRetries: 0 },
    );
    const block = response.content.find((b) => b.type === "tool_use");
    return block?.type === "tool_use" ? parseCoachAnswer(block.input) : null;
  } catch (err) {
    logger.warn("dream talk: no answer, the fixed questions take over", { error: String(err) });
    return null;
  }
}
