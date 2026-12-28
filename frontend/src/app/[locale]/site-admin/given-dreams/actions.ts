"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/authz";
import { type AdminDream, isHideReason } from "@/lib/givenDreamRules";
import { correctGivenDream, decideGivenDream } from "@/lib/givenDreams";

type Seen = Pick<AdminDream, "id" | "text" | "status">;

/** False when someone else got there first: the list is then read again. */
export async function decide(seen: Seen, status: AdminDream["status"], reason?: string): Promise<boolean> {
  const adminId = await requireAdminSession();
  if (status === "HIDDEN" && !isHideReason(reason)) return false;
  const ok = await decideGivenDream(seen.id, adminId, seen, status === "HIDDEN" ? { status, reason: reason as NonNullable<AdminDream["hideReason"]> } : { status: status === "SHOWN" ? "SHOWN" : "WAITING" });
  revalidatePath("/site-admin/given-dreams");
  return ok;
}

export async function correct(seen: Seen, text: string): Promise<boolean> {
  await requireAdminSession();
  const ok = await correctGivenDream(seen.id, seen.text, text);
  revalidatePath("/site-admin/given-dreams");
  return ok;
}
