"use server";

import { auth } from "@/auth";
import { getLocale } from "next-intl/server";
import { borrowIdea, canCopy, cleanChange, cleanName, cleanPlace } from "@/lib/borrowIdeas";
import { type Start, borrowAccess, startFromIdea } from "@/lib/borrowStart";
import type { OwnDraft } from "@/lib/draftLimit";
import { DraftLimitError, listOwnDrafts } from "@/lib/projectVisibility";

export type StartResult = { slug: string } | { draftLimit: OwnDraft[] } | { error: "login" | "gone" | "empty" };

export async function startIdea(id: string, input: { way: string; text: string; name?: string }): Promise<StartResult> {
  const session = await auth();
  if (!session?.user?.id) return { error: "login" };
  const userId = session.user.id;
  const idea = borrowIdea(id);
  if (!idea || !(await borrowAccess(userId)).sees(idea.id)) return { error: "gone" };
  let start: Start;
  if (input.way === "same" && canCopy(idea)) start = { way: "same", place: cleanPlace(input.text) };
  else if (input.way === "own") start = { way: "own", change: cleanChange(input.text), name: cleanName(input.name) };
  else return { error: "gone" };
  if (start.way === "same" ? !start.place : !start.change || !start.name) return { error: "empty" };
  try {
    return { slug: (await startFromIdea(idea, { ownerId: userId, locale: await getLocale(), start })).slug };
  } catch (e) {
    if (e instanceof DraftLimitError) return { draftLimit: await listOwnDrafts(userId) };
    throw e;
  }
}
