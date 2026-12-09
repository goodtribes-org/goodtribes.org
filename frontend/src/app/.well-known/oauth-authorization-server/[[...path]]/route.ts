import { authorizationServerMetadata, json, preflight, requestOrigin } from "@/lib/assistantHttp";

// RFC 8414 (#590): the login endpoints for a member's own assistant.
export function GET(req: Request) {
  return json(authorizationServerMetadata(requestOrigin(req)));
}
export const OPTIONS = preflight;
