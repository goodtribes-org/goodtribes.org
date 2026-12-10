"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createNotification } from "@/lib/notify";
import { logActivity } from "@/lib/activity";
import { sendEmail } from "@/lib/email";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES, isExcludedFromProject } from "@/lib/authz";
import { joinRequestRecipients } from "@/lib/joinRequestRecipients";
import { PROJECTS_LIST_TAG, invalidateListCache } from "@/lib/listCache";


export async function requestToJoin(projectId: string, slug: string, message: string) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  // A draft (#226) is joined by invitation only; outsiders can't see it.
  const target = await prisma.project.findUnique({ where: { id: projectId }, select: { publishedAt: true } });
  if (!target?.publishedAt) return;

  await prisma.projectJoinRequest.upsert({
    where: { projectId_userId: { projectId, userId: session.user.id } },
    create: { projectId, userId: session.user.id, message, status: "pending" },
    update: { message, status: "pending" },
  });

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { members: { where: { role: { in: PROJECT_LEAD_ROLES } } } },
  });

  if (project) {
    const requester = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { name: true },
    });

    // The leads, or the site admins when only agents lead it (#645).
    const recipientIds = await joinRequestRecipients(project.members.map((m) => m.userId));

    await Promise.all(
      recipientIds.map((userId) =>
        createNotification({
          userId,
          type: "join_request",
          title: `${requester?.name ?? "Someone"} wants to join ${project.title}`,
          body: message || undefined,
          url: `/projects/${slug}`,
        })
      )
    );

    const ownerUsers = await prisma.user.findMany({
      where: { id: { in: recipientIds } },
      select: { email: true, name: true },
    });
    const base = process.env.NEXTAUTH_URL ?? "https://goodtribes.org";
    await Promise.all(
      ownerUsers
        .filter((u) => u.email)
        .map((u) =>
          sendEmail({
            to: u.email!,
            subject: `New join request for ${project.title}`,
            html: `<p>Hi ${u.name ?? "there"},</p><p><strong>${requester?.name ?? "Someone"}</strong> wants to join <strong>${project.title}</strong>.</p>${message ? `<p style="color:#666;font-style:italic;">"${message}"</p>` : ""}<p><a href="${base}/projects/${slug}" style="background:#E85D4A;color:white;padding:10px 20px;border-radius:4px;text-decoration:none;display:inline-block;margin:16px 0;">Review request →</a></p>`,
          }).catch(() => {})
        )
    );
  }

  revalidatePath(`/projects/${slug}`);
}

export async function respondToJoinRequest(
  requestId: string,
  decision: "approved" | "rejected",
  slug: string
) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const pending = await prisma.projectJoinRequest.findUnique({
    where: { id: requestId },
    select: { projectId: true, userId: true },
  });
  if (!pending) return;
  // A lead, or a site admin (the members page shows them the buttons, and
  // they answer for projects only agents lead, #645).
  if (!(await hasProjectRole(pending.projectId, session.user.id, PROJECT_LEAD_ROLES)) && !(await isSiteAdmin(session.user.id))) return;

  // A Granskningsrådet project_ban overrides an approval decision — the
  // requester is excluded from this specific project regardless of what
  // the reviewing lead submits.
  const effectiveDecision =
    decision === "approved" && (await isExcludedFromProject(pending.userId, pending.projectId)) ? "rejected" : decision;

  const req = await prisma.projectJoinRequest.update({
    where: { id: requestId },
    data: { status: effectiveDecision },
    include: { project: { select: { title: true } } },
  });

  if (effectiveDecision === "approved") {
    await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: req.projectId, userId: req.userId } },
      create: { projectId: req.projectId, userId: req.userId, role: "MEMBER" },
      update: {},
    });
    await logActivity(req.projectId, req.userId, "member_joined");
    invalidateListCache(PROJECTS_LIST_TAG);
  }

  await createNotification({
    userId: req.userId,
    type: effectiveDecision === "approved" ? "join_approved" : "join_rejected",
    title:
      effectiveDecision === "approved"
        ? `You're now a member of ${req.project.title}`
        : `Your request to join ${req.project.title} was not approved`,
    url: effectiveDecision === "approved" ? `/projects/${slug}` : "/projects",
  });

  const requester = await prisma.user.findUnique({ where: { id: req.userId }, select: { email: true, name: true } });
  if (requester?.email) {
    const base = process.env.NEXTAUTH_URL ?? "https://goodtribes.org";
    if (effectiveDecision === "approved") {
      await sendEmail({
        to: requester.email,
        subject: `You're now a member of ${req.project.title}`,
        html: `
          <p>Hi ${requester.name ?? "there"},</p>
          <p>Your request to join <strong>${req.project.title}</strong> has been approved. Welcome aboard!</p>
          <p><a href="${base}/projects/${slug}" style="background:#E85D4A;color:white;padding:10px 20px;border-radius:4px;text-decoration:none;display:inline-block;margin:16px 0;">Open project →</a></p>
        `,
      }).catch(() => {});
    } else {
      await sendEmail({
        to: requester.email,
        subject: `Your request to join ${req.project.title}`,
        html: `
          <p>Hi ${requester.name ?? "there"},</p>
          <p>Thank you for your interest in <strong>${req.project.title}</strong>. Unfortunately your request was not approved at this time.</p>
          <p>There are many other projects on GoodTribes that might be a great fit for your skills.</p>
          <p><a href="${base}/projects" style="background:#E85D4A;color:white;padding:10px 20px;border-radius:4px;text-decoration:none;display:inline-block;margin:16px 0;">Browse projects →</a></p>
        `,
      }).catch(() => {});
    }
  }

  revalidatePath(`/projects/${slug}`);
}
