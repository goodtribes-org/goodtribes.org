import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { publishMissing } from "@/lib/projectVisibility";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import DraftBanner from "./DraftBanner";
import RemovedBanner from "./RemovedBanner";
import GuestBanner from "./GuestBanner";
import { agentUserIds } from "@/lib/aiAgents";
import { isOnlyGuest, loadGuestLinkState } from "@/lib/projectGuests";
import { canRestoreProject } from "@/lib/projectRemoval";

// Every page of a project goes through here, so this is where a draft
// (#226) is kept to its members and site admins — everyone else gets a 404,
// not a "private" page, so not even the draft's existence leaks.
export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, ownerId: true, title: true, summary: true, description: true, publishedAt: true, removedAt: true, removedReason: true },
  });
  // A missing project is the page's own notFound(), as before.
  if (!project || (project.publishedAt && !project.removedAt)) return <>{children}</>;

  await notFoundUnlessVisible(slug, "dreamGuest");
  const userId = (await auth())?.user?.id;

  // Taken away (steg 15, #563): its members and site admins still see it,
  // with a line that says so and a way back.
  if (project.removedAt) {
    return (
      <>
        <RemovedBanner
          slug={slug}
          canRestore={await canRestoreProject(project, userId!)}
          reason={project.removedReason}
        />
        {children}
      </>
    );
  }

  // Here only through the guest link (#617): no publish or delete, just
  // what a guest can do.
  if (await isOnlyGuest(project.id, userId)) {
    return (
      <>
        <GuestBanner />
        {children}
      </>
    );
  }

  const role = await getProjectRole(project.id, userId!);
  // Who sees the draft, said by name when there is only one other (#1000). The agents aren't people.
  const [team, agents, guests] = await Promise.all([
    prisma.projectMember.findMany({ where: { projectId: project.id, role: { not: "FOLLOWER" } }, select: { userId: true, user: { select: { name: true } } } }),
    agentUserIds(),
    loadGuestLinkState(project.id),
  ]);
  const others = [
    ...team.filter((m) => m.userId !== userId && !agents.has(m.userId)).map((m) => ({ id: m.userId, name: m.user.name })),
    ...guests.guests.filter((g) => !team.some((m) => m.userId === g.id)),
  ].map((p) => p.name?.trim().split(" ")[0] ?? "");
  const canPublish = isLeadRole(role) || (await isSiteAdmin(userId!));
  return (
    <>
      <DraftBanner
        slug={slug}
        canPublish={canPublish}
        canDelete={project.ownerId === userId}
        missing={publishMissing(project)}
        seenBy={role && role !== "FOLLOWER" ? { others, link: !!guests.link } : null}
      />
      {children}
    </>
  );
}
