import { requireAdminSession } from "@/lib/authz";
import { APP_URL } from "@/lib/metadata";
import { listJourneys } from "@/lib/testJourneys";
import Journeys from "./Journeys";

// Where a site admin makes one link per person and reads what came back
// (Niklas 2026-12-28). Swedish only, like the rest of site-admin.
export const metadata = { robots: { index: false } };

export default async function TestJourneysPage() {
  await requireAdminSession();
  const rows = await listJourneys();
  return <Journeys base={APP_URL} journeys={rows.map((j) => ({ ...j, openUntil: j.openUntil.toISOString(), deleteAt: j.deleteAt.toISOString(), started: !!j.startedAt, finished: !!j.finishedAt, stopped: !!j.stoppedAt, wiped: !!j.wipedAt }))} />;
}
