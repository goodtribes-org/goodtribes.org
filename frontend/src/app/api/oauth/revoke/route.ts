import { preflight, CORS_HEADERS } from "@/lib/assistantHttp";
import { revokeToken } from "@/lib/assistantOAuth";

// RFC 7009 (#590). Always 200, whether or not the token existed.
export async function POST(req: Request) {
  const token = new URLSearchParams(await req.text()).get("token");
  if (token) await revokeToken(token);
  return new Response(null, { status: 200, headers: CORS_HEADERS });
}
export const OPTIONS = preflight;
