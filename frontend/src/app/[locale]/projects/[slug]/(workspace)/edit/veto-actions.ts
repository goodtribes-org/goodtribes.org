"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { setFounderVeto, type SetVetoResult } from "@/lib/founderVeto";

// Grundarens veto (#917): the founder loosens it (or, in a draft nobody else
// has joined, changes it). The rules are in lib/founderVetoRules.ts.
export async function changeFounderVeto(slug: string, mode: string): Promise<SetVetoResult> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { ok: false, reason: "not_founder" };
  const res = await setFounderVeto(userId, slug, mode);
  if (res.ok) revalidatePath(`/projects/${slug}`, "layout");
  return res;
}
