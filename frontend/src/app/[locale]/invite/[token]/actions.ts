"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity";
import { isExcludedFromProject } from "@/lib/authz";
import { createNotification } from "@/lib/notify";


export async function acceptInvite(token: string): Promise<void> {
  const session = await auth();
  if (!session?.user?.id) redirect(`/login?callbackUrl=/invite/${token}`);

  const invite = await prisma.projectInvite.findUnique({
    where: { token },
    include: { project: { select: { slug: true } } },
  });

  if (!invite || invite.usedAt || invite.expiresAt < new Date()) {
    redirect("/projects");
  }

  // The invite is only valid for the address it was sent to — otherwise
  // anyone who gets hold of the link (forwarded, leaked, guessed) could
  // join regardless of who it was actually meant for. The page itself
  // shows this same check up front so this is a defense-in-depth guard,
  // not the primary UX.
  if (invite.email && session.user.email?.toLowerCase() !== invite.email.toLowerCase()) {
    redirect(`/invite/${token}`);
  }

  // A Granskningsrådet project_ban blocks rejoining via invite too.
  if (await isExcludedFromProject(session.user.id, invite.projectId)) {
    redirect("/projects");
  }

  await prisma.projectMember.upsert({
    where: { projectId_userId: { projectId: invite.projectId, userId: session.user.id } },
    create: { projectId: invite.projectId, userId: session.user.id, role: invite.role },
    update: {},
  });

  // Accepting after a "no thanks" is fine: the decline no longer applies.
  await prisma.projectInvite.update({ where: { token }, data: { usedAt: new Date(), declinedAt: null } });
  await logActivity(invite.projectId, session.user.id, "member_joined");

  redirect(`/projects/${invite.project.slug}`);
}

// "Tacka nej" (#790): only the person the invite is addressed to may decline.
// The request leaves Väntar på mig; the inviter is told. Joining later via
// the same link still works.
export async function declineInvite(token: string): Promise<void> {
  const session = await auth();
  if (!session?.user?.id) redirect(`/login?callbackUrl=/invite/${token}`);
  const invite = await prisma.projectInvite.findUnique({
    where: { token },
    select: { id: true, email: true, usedAt: true, declinedAt: true, expiresAt: true, createdById: true, project: { select: { title: true, slug: true } } },
  });
  if (!invite || invite.usedAt || invite.expiresAt < new Date()) redirect("/my-goodtribes?tab=tasks");
  if (!invite.email || session.user.email?.toLowerCase() !== invite.email.toLowerCase()) redirect(`/invite/${token}`);
  if (!invite.declinedAt) {
    await prisma.projectInvite.update({ where: { id: invite.id }, data: { declinedAt: new Date() } });
    await createNotification({
      userId: invite.createdById,
      type: "invite_declined",
      title: `${session.user.name ?? "Den du bjöd in"} tackade nej till inbjudan till ${invite.project.title}`,
      url: `/projects/${invite.project.slug}/members`,
    });
  }
  redirect("/my-goodtribes?tab=tasks");
}
