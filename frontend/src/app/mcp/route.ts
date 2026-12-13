import { CORS_HEADERS, json, preflight, requestOrigin } from "@/lib/assistantHttp";
import { authenticateAssistant } from "@/lib/assistantOAuth";
import { actorRef, authenticateAgentKey } from "@/lib/agentKeys";
import { bearerToken } from "@/lib/apiKeyRules";
import { WRITE_TOOLS } from "@/lib/assistantToolRules";
import { runAssistantTool } from "@/lib/assistantTools";
import { handleRpc } from "@/lib/mcpProtocol";
import { checkRateLimit } from "@/lib/rateLimit";

// /mcp (#590): the MCP server a member adds to their own assistant.
// Streamable HTTP, stateless: every POST carries a bearer token from
// /api/oauth/token (a member's assistant) or an agent key from
// /site-admin/api-keys (#635), and is answered with JSON. No server-sent stream.

const CALLS_PER_10_MIN = 120;
const WRITES_PER_HOUR = 40;

function unauthorized(origin: string) {
  return json({ error: "invalid_token" }, 401, {
    "WWW-Authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`,
  });
}

export async function POST(req: Request) {
  const origin = requestOrigin(req);
  const token = bearerToken(req.headers.get("authorization"));
  const actor = (await authenticateAssistant(token)) ?? (await authenticateAgentKey(token));
  if (!actor) return unauthorized(origin);
  const { rateKey } = actorRef(actor);
  if (!(await checkRateLimit(`mcp:${rateKey}`, CALLS_PER_10_MIN, 600))) {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "För många anrop. Vänta en stund." } }, 429);
  }
  const body = await req.json().catch(() => undefined);
  if (body === undefined) return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  const messages = Array.isArray(body) ? body : [body];
  const responses = [];
  for (const msg of messages) {
    const res = await handleRpc(msg, {
      scope: actor.scope,
      kind: actor.kind,
      role: actor.kind === "agent" ? actor.role : undefined,
      run: async (name, args) => {
        if (WRITE_TOOLS.has(name) && !(await checkRateLimit(`mcp-write:${rateKey}`, WRITES_PER_HOUR, 3600))) {
          return { text: "För många ändringar den senaste timmen. Vänta en stund.", isError: true };
        }
        return runAssistantTool({ actor, origin }, name, args);
      },
    });
    if (res) responses.push(res);
  }
  if (responses.length === 0) return new Response(null, { status: 202, headers: CORS_HEADERS });
  return json(Array.isArray(body) ? responses : responses[0]);
}

// No server-to-client stream and no sessions.
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST", ...CORS_HEADERS } });
}
export const DELETE = GET;
export const OPTIONS = preflight;
