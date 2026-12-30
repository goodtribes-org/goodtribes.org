import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { isWaitingLong, loadProjectInbox } from "@/lib/projectInbox";
import { revisionFieldLabels } from "@/lib/projectRevisionLabels";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import WaitingRoom from "@/components/ledning/WaitingRoom";
import { isOnePlace } from "@/lib/featureFlags";
import InboxList, { type InboxRow } from "./InboxList";

export const dynamic = "force-dynamic";

// Inkorgen (#475): leads (and site admins) only. Everything that waits for an
// answer, oldest first, each row answered through its own existing action.
export default async function InboxPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) notFound();
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, slug: true } });
  if (!project) notFound();
  const isLead = (await hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES)) || (await isSiteAdmin(userId));
  if (!isLead) notFound();
  if (await isOnePlace(userId)) return <WaitingRoom project={project} me={userId} />;

  const [items, t, fieldLabel] = await Promise.all([
    loadProjectInbox(project, userId),
    getTranslations({ locale, namespace: "ProjectInbox" }),
    revisionFieldLabels(locale),
  ]);
  const now = Date.now();
  const rows: InboxRow[] = items.map((i) => ({
    ...i,
    at: i.at.toISOString(),
    waitingLong: isWaitingLong(i.at, now),
    fieldLabel: i.kind === "revision" ? fieldLabel(i.field) : undefined,
  }));

  return (
    <div className="max-w-3xl">
      <WorkspacePageHeader title={t("heading")} description={t("description")} />
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-[#E4E4DF] bg-white p-6 text-sm text-dark-slate/60">{t("empty")}</p>
      ) : (
        <InboxList slug={slug} rows={rows} />
      )}
    </div>
  );
}
