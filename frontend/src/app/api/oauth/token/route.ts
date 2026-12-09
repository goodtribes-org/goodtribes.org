import { json, preflight } from "@/lib/assistantHttp";
import { exchangeCode, refreshTokens } from "@/lib/assistantOAuth";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

// The token endpoint (#590): a code (with PKCE) or a refresh token in, an
// access and a refresh token out. Form-encoded per the spec; JSON accepted.
async function params(req: Request): Promise<URLSearchParams> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return new URLSearchParams(Object.entries(b).filter(([, v]) => typeof v === "string") as [string, string][]);
  }
  return new URLSearchParams(await req.text());
}

export async function POST(req: Request) {
  if (!(await checkRateLimit(`oauth-token:${getClientIp(req)}`, 60, 600))) return json({ error: "too_many_requests" }, 429);
  const p = await params(req);
  const clientId = p.get("client_id") ?? "";
  const grant = p.get("grant_type");
  let res;
  if (grant === "authorization_code") {
    const code = p.get("code"), redirectUri = p.get("redirect_uri"), verifier = p.get("code_verifier");
    if (!code || !redirectUri || !verifier || !clientId) return json({ error: "invalid_request" }, 400);
    res = await exchangeCode({ code, clientId, redirectUri, verifier });
  } else if (grant === "refresh_token") {
    const refreshToken = p.get("refresh_token");
    if (!refreshToken || !clientId) return json({ error: "invalid_request" }, 400);
    res = await refreshTokens({ refreshToken, clientId });
  } else {
    return json({ error: "unsupported_grant_type" }, 400);
  }
  return "error" in res ? json(res, 400) : json(res);
}
export const OPTIONS = preflight;
