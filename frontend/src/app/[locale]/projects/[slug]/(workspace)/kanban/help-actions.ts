"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { markCardNeedsHelp, clearCardNeedsHelp, type HelpResult } from "@/lib/cardHelp";

// "Behöver hjälp" on a card (steg 14b, #526).
export async function setCardNeedsHelp(projectSlug: string, cardId: string, needsHelp: boolean, note?: string): Promise<HelpResult> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };
  const res = needsHelp ? await markCardNeedsHelp(cardId, session.user.id, note) : await clearCardNeedsHelp(cardId, session.user.id);
  revalidatePath(`/projects/${projectSlug}/tasks`);
  revalidatePath(`/projects/${projectSlug}/arbetsyta`);
  return res;
}
