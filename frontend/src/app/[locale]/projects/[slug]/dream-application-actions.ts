"use server";

import { auth } from "@/auth";
import { startApplicationFromDream, type StartApplicationResult } from "@/lib/dreamApplication";

// "Starta en ansökan" on a dream shared to a funding call (#620).
export async function startApplicationAction(dreamSlug: string): Promise<StartApplicationResult | { ok: false; reason: "login" }> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { ok: false, reason: "login" };
  return startApplicationFromDream(dreamSlug, userId);
}
