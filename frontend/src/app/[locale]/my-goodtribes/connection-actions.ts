"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { isFeatureEnabled } from "@/lib/featureFlags";
import { isAssistantScope, type AssistantScopeName } from "@/lib/assistantOAuthRules";
import { revokeConnection, setConnectionScope } from "@/lib/assistantOAuth";

// Mitt GoodTribes → Kopplingar (#590): a member's own connections only.
async function me(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Not logged in");
  return session.user.id;
}

export async function disconnectAssistant(id: string) {
  await revokeConnection(id, await me());
  revalidatePath("/my-goodtribes");
}

export async function setAssistantScope(id: string, scope: AssistantScopeName) {
  const userId = await me();
  if (!isAssistantScope(scope) || (scope === "HELP" && !(await isFeatureEnabled("ai-hjalp", userId)))) return;
  await setConnectionScope(id, userId, scope);
  revalidatePath("/my-goodtribes");
}
