"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { releaseDream } from "@/lib/releaseDream";

// "Släpp drömmen" (#618). Taking it back is unmarkProjectAbandoned
// (ownership-actions.ts), as for any project looking for a new owner.
export async function releaseDreamAction(slug: string, note: string): Promise<{ ok: true } | { error: string }> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { error: "not_logged_in" };
  const res = await releaseDream(slug, userId, note);
  if (!res.ok) return { error: res.error };
  revalidatePath(`/projects/${slug}`, "layout");
  return { ok: true };
}
