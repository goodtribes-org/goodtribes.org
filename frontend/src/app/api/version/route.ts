// The commit this server runs (#611). An open tab asks this to learn whether
// a newer version has been deployed since it loaded. No database, no cache.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ version: process.env.APP_VERSION ?? "unknown" }, { headers: { "Cache-Control": "no-store" } });
}
