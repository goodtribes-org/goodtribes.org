import { requireAdminSession } from "@/lib/authz";
import { listForReading } from "@/lib/givenDreams";
import List from "./List";

// Where a person reads the dreams given away without a name, before anyone
// else sees them (Niklas 2026-12-25). Swedish only, like the rest of site-admin.
export const metadata = { robots: { index: false } };

export default async function GivenDreamsAdminPage() {
  await requireAdminSession();
  const { waiting, read } = await listForReading();
  return <List waiting={waiting} read={read} />;
}
