"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/authz";
import { undoAgentAction } from "@/lib/agentUndo";

// /site-admin/agent-actions (#705): a site admin takes back what an agent published.
export async function undoAgentActionAction(id: string) {
  const userId = await requireAdminSession();
  const res = await undoAgentAction(id, userId);
  revalidatePath("/site-admin/agent-actions");
  return res;
}
