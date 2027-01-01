import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import MembersManager from "./MembersManager";
import HelpersToInvite from "./HelpersToInvite";
import RolesRoom from "@/components/ledning/RolesRoom";
import { isOnePlace } from "@/lib/featureFlags";
import NeedsEditor from "./NeedsEditor";
import { getHelpersToInvite } from "@/lib/firstTasks";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { isLeadRole, isSiteAdmin } from "@/lib/authz";
import type { Locale } from "next-intl";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([
    prisma.project.findUnique({ where: { slug }, select: { title: true } }),
    getTranslations({ locale, namespace: "ProjectMembersPage" }),
  ]);
  if (!project) return {};
  return { title: `${project.title} — ${t("metaTitleSuffix")}` };
}

export default async function MembersPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ helper?: string }> }) {
  const { slug } = await params;
  const { helper } = await searchParams;
  await notFoundUnlessVisible(slug);
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      ownerId: true,
      members: {
        include: { user: { select: { id: true, name: true, image: true, email: true } } },
        orderBy: { joinedAt: "asc" },
      },
      neededSkills: {
        select: { skillId: true, form: true, duration: true, note: true, skill: { select: { name: true } } },
        orderBy: { addedAt: "asc" },
      },
      joinRequests: {
        where: { status: "pending" },
        include: { user: { select: { id: true, name: true, image: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!project) notFound();

  const membership = project.members.find((m) => m.user.id === session.user!.id);
  const viewerIsSiteAdmin = await isSiteAdmin(session.user.id);
  const isOwnerOrAdmin = isLeadRole(membership?.role) || viewerIsSiteAdmin;
  if (!isOwnerOrAdmin) redirect(`/projects/${slug}`);
  const helpers = await getHelpersToInvite(project.id, slug);

  const needs = project.neededSkills.map((n) => ({ skillId: n.skillId, name: n.skill.name, form: n.form, duration: n.duration, note: n.note }));

  if (await isOnePlace(session.user.id)) {
    return <RolesRoom project={{ id: project.id, slug, ownerId: project.ownerId }} siteAdmin={viewerIsSiteAdmin} me={session.user.id} mayFound={membership?.role === "FOUNDER" || viewerIsSiteAdmin} asking={project.joinRequests.length} members={project.members} needs={needs} helpers={helpers} helper={helper ?? null} />;
  }

  return (
    <>
      <NeedsEditor slug={slug} needs={needs} />
      <HelpersToInvite projectId={project.id} helpers={helpers} highlight={helper ?? null} />
      <div id="bjud-in" className="mt-8 scroll-mt-24">
      <MembersManager
        project={{ id: project.id, slug, title: project.title }}
        viewerRole={membership?.role ?? null}
        viewerIsSiteAdmin={viewerIsSiteAdmin}
        members={project.members.map((m) => ({
          userId: m.user.id,
          name: m.user.name,
          image: m.user.image,
          email: m.user.email,
          role: m.role,
          joinedAt: m.joinedAt.toISOString(),
        }))}
        joinRequests={project.joinRequests.map((r) => ({
          id: r.id,
          message: r.message,
          user: r.user,
          createdAt: r.createdAt.toISOString(),
        }))}
        currentUserId={session.user.id}
      />
      </div>
    </>
  );
}
