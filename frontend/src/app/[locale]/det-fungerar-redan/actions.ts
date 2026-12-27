"use server";

import { auth } from "@/auth";
import { getLocale } from "next-intl/server";
import type { OwnDraft } from "@/lib/draftLimit";
import { DraftLimitError, listOwnDrafts } from "@/lib/projectVisibility";
import { cleanPlace, provenExample } from "@/lib/provenExamples";
import { provenAccess, startFromExample } from "@/lib/provenStart";

export type StartResult = { slug: string } | { draftLimit: OwnDraft[] } | { error: "login" | "gone" | "place" };

export async function startExample(id: string, placeInput: string): Promise<StartResult> {
  const session = await auth();
  if (!session?.user?.id) return { error: "login" };
  const userId = session.user.id;
  const example = provenExample(id);
  if (!example || !(await provenAccess(userId)).sees(example.id)) return { error: "gone" };
  const place = cleanPlace(placeInput);
  if (!place) return { error: "place" };
  try {
    return { slug: (await startFromExample(example, { ownerId: userId, place, locale: await getLocale() })).slug };
  } catch (e) {
    if (e instanceof DraftLimitError) return { draftLimit: await listOwnDrafts(userId) };
    throw e;
  }
}
