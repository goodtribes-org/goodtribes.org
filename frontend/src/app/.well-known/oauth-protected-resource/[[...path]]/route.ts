import { json, preflight, protectedResourceMetadata, requestOrigin } from "@/lib/assistantHttp";

// RFC 9728 (#590): where an assistant learns how to log in to /mcp.
export function GET(req: Request) {
  return json(protectedResourceMetadata(requestOrigin(req)));
}
export const OPTIONS = preflight;
