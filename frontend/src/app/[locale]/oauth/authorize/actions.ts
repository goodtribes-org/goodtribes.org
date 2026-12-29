"use server";

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { createAuthCode, findClient } from "@/lib/assistantOAuth";
import { isFeatureEnabled } from "@/lib/featureFlags";
import { isAssistantScope, isValidChallenge, redirectWith, type AssistantScopeName } from "@/lib/assistantOAuthRules";

// The member's answer on the consent page (#590). Everything is checked
// again here; the page's props are not trusted.
export async function answerAssistant(p: { clientId: string; redirectUri: string; codeChallenge: string; state: string | null; scope: AssistantScopeName; approve: boolean }): Promise<{ helpOff: true }> {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const client = await findClient(p.clientId);
  if (!client || !client.redirectUris.includes(p.redirectUri) || !isValidChallenge(p.codeChallenge)) throw new Error("invalid request");
  if (!p.approve) redirect(redirectWith(p.redirectUri, { error: "access_denied", state: p.state }));
  // Exactly what the member chose, or nothing: never something wider.
  const scope = p.scope;
  if (!isAssistantScope(scope)) throw new Error("invalid request");
  if (scope === "HELP" && !(await isFeatureEnabled("ai-hjalp", session.user.id))) return { helpOff: true };
  const code = await createAuthCode({ clientId: client.id, userId: session.user.id, scope, redirectUri: p.redirectUri, codeChallenge: p.codeChallenge });
  redirect(redirectWith(p.redirectUri, { code, state: p.state }));
}
