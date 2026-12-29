"use server";

import { auth } from "@/auth";
import { acceptAiHelp, answerAiHelp, askForAiHelp, loadCardAiHelp, releaseWork, sendAiHelp, submitDraft, takeOverAiHelp, type AiHelpView, type Held, type HelpError, type HelpResult } from "@/lib/aiHelp";

// "Be om AI-hjälp" on a card (#1071). Who may do what is decided in
// lib/aiHelp.ts; every answer carries the request as it is now.
export type AiHelpAnswer = { error?: HelpError; state: { help: AiHelpView | null; saved: string | null } | null };

export type AiHelpStep =
  | { do: "ask"; need: string; material: string; links: string; days: number }
  | { do: "accept"; id: string; kind: "draft" | "check" }
  | { do: "release"; id: string; version: number; held: Held }
  | { do: "draft"; id: string; version: number; text: string }
  | { do: "send"; id: string; version: number; text: string; seenCheck: boolean }
  | { do: "answer"; id: string; version: number; answer: "save" | "missing" | "decline"; note?: string }
  | { do: "takeOver"; id: string };

export async function loadAiHelp(cardId: string): Promise<AiHelpAnswer> {
  const session = await auth();
  return { state: session?.user?.id ? await loadCardAiHelp(cardId, session.user.id) : null };
}

export async function stepAiHelp(cardId: string, s: AiHelpStep): Promise<AiHelpAnswer> {
  const session = await auth();
  const me = session?.user?.id;
  if (!me) return { error: "not_allowed", state: null };
  let res: HelpResult;
  switch (s.do) {
    case "ask": res = await askForAiHelp(cardId, me, s); break;
    case "accept": res = await acceptAiHelp(s.id, me, s.kind === "check" ? "check" : "draft"); break;
    case "release": res = ["draft", "ready", "check"].includes(s.held?.step) ? await releaseWork(s.id, me, s.version, s.held) : { error: "invalid" }; break;
    case "draft": res = await submitDraft(s.id, me, s.version, { text: s.text }); break;
    case "send": res = await sendAiHelp(s.id, me, s.version, s.text, !!s.seenCheck); break;
    case "answer": res = s.answer === "save" || s.answer === "missing" || s.answer === "decline" ? await answerAiHelp(s.id, me, s.version, s.answer, s.note) : { error: "invalid" }; break;
    case "takeOver": res = await takeOverAiHelp(s.id, me); break;
    default: res = { error: "invalid" };
  }
  return { ...("error" in res ? { error: res.error } : {}), state: await loadCardAiHelp(cardId, me) };
}
