import { verifyApiKey } from "@/lib/apiKeys";
import { bearerToken, looksLikeApiKey } from "@/lib/apiKeyRules";
import { checkBearer } from "@/lib/adminOpsRules";

// Who may call the admin API (#584): a site admin's own API key (#588), whose
// owner then acts, or the shared ADMIN_OPS_TOKEN, which needs actingAs.
export type AdminOpsCaller = { kind: "key"; userId: string; keyId: string } | { kind: "token" };

export async function authenticateAdminOps(header: string | null): Promise<AdminOpsCaller | { error: 401 | 503 }> {
  const given = bearerToken(header);
  if (given && looksLikeApiKey(given)) {
    const key = await verifyApiKey(given, "ADMIN_OPS");
    return key ? { kind: "key", ...key } : { error: 401 };
  }
  const token = checkBearer(header, process.env.ADMIN_OPS_TOKEN);
  if (token === "ok") return { kind: "token" };
  // No shared token configured and no key given: say it's off only when
  // nothing was offered, so a wrong key never reads as "not configured".
  return { error: token === "not_configured" && !given ? 503 : 401 };
}
