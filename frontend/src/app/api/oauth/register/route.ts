import { json, preflight } from "@/lib/assistantHttp";
import { parseRegistration } from "@/lib/assistantOAuthRules";
import { registerClient } from "@/lib/assistantOAuth";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

// Dynamic client registration (RFC 7591, #590). Anyone may register a
// client; it can do nothing until a member approves it.
export async function POST(req: Request) {
  if (!(await checkRateLimit(`oauth-register:${getClientIp(req)}`, 20, 3600))) return json({ error: "too_many_requests" }, 429);
  const body = await req.json().catch(() => null);
  const reg = parseRegistration(body);
  if ("error" in reg) return json({ error: reg.error }, 400);
  const client = await registerClient(reg);
  return json({
    client_id: client.id,
    client_name: client.name,
    redirect_uris: client.redirectUris,
    token_endpoint_auth_method: "none",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000),
  }, 201);
}
export const OPTIONS = preflight;
