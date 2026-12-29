"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createNotification } from "@/lib/notify";
import { logActivity } from "@/lib/activity";
import { sendEmail } from "@/lib/email";
import { getProjectRole, isSiteAdmin } from "@/lib/authz";
import { canWriteUpdateRole, isProjectUpdateStatus, updateSnoozeUntil } from "@/lib/projectUpdates";
import { draftProjectUpdate } from "@/lib/projectUpdateDraft";
import { aiGateMessage } from "@/lib/aiMode";
import type { ProjectUpdateStatus } from "@prisma/client";

const STATUS_TITLE: Record<ProjectUpdateStatus, string> = { ON_TRACK: "På spår", NEEDS_HELP: "Behöver hjälp", STILL: "Står still" };

// Everyone in the team writes project updates (Niklas, 2026-12-06), site admins too.
async function canWrite(projectId: string, userId: string) {
  return canWriteUpdateRole(await getProjectRole(projectId, userId)) || (await isSiteAdmin(userId));
}


export async function createBlogPost(slug: string, formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const project = await prisma.project.findUnique({
    where: { slug },
    include: { members: true },
  });
  if (!project) redirect("/projects");

  if (!(await canWrite(project.id, session.user.id))) redirect(`/projects/${slug}`);

  // A status makes it a project update (#469); then the title may be empty.
  const rawStatus = formData.get("status");
  const status = isProjectUpdateStatus(rawStatus) ? rawStatus : null;
  const title = ((formData.get("title") as string | null) ?? "").trim().slice(0, 200);
  const body = ((formData.get("body") as string | null) ?? "").trim().slice(0, 10_000);
  if (!body || (!title && !status)) return;

  const post = await prisma.blogPost.create({
    data: { projectSlug: slug, authorId: session.user.id, title, body, status },
  });
  // Writing clears a snoozed reminder too.
  if (project.updateSnoozedUntil) await prisma.project.update({ where: { id: project.id }, data: { updateSnoozedUntil: null } });
  const heading = title || (status ? `${STATUS_TITLE[status]}: ${body.slice(0, 80)}${body.length > 80 ? "…" : ""}` : body.slice(0, 80));

  await logActivity(project.id, session.user.id, "update_posted", { title: heading });

  const followers = project.members.filter((m) => m.userId !== session.user!.id);

  // In-app notifications
  await Promise.all(
    followers.map((m) =>
      createNotification({
        userId: m.userId,
        type: "blog_post",
        title: `New update in ${project.title}`,
        body: heading,
        url: `/projects/${slug}/uppdateringar/${post.id}`,
      })
    )
  );

  // Email notification to members (best-effort)
  if (followers.length > 0) {
    const followerUsers = await prisma.user.findMany({
      where: { id: { in: followers.map((m) => m.userId) } },
      select: { email: true, name: true },
    });
    const base = process.env.NEXTAUTH_URL ?? "https://goodtribes.org";
    await Promise.all(
      followerUsers
        .filter((u) => u.email)
        .map((u) =>
          sendEmail({
            to: u.email!,
            subject: `New update in ${project.title}: ${heading}`,
            html: `<p>Hi ${escapeHtml(u.name ?? "there")},</p><p><strong>${escapeHtml(project.title)}</strong> just posted a new update: <strong>${escapeHtml(heading)}</strong></p><p><a href="${base}/projects/${slug}/uppdateringar/${post.id}" style="background:#E85D4A;color:white;padding:10px 20px;border-radius:4px;text-decoration:none;display:inline-block;margin:16px 0;">Read update →</a></p>`,
          }).catch(() => {})
        )
    );
  }

  revalidatePath(`/projects/${slug}/updates`);
  revalidatePath(`/projects/${slug}`);
  redirect(`/projects/${slug}/updates`);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

// "Gör ett utkast": the coach writes a few lines from what happened since the
// last update, charged to the project's credits. Only returns text.
export async function draftUpdate(slug: string, rawStatus: unknown): Promise<{ text: string } | { error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project || !(await canWrite(project.id, session.user.id))) return { error: "Not authorized" };
  const res = await draftProjectUpdate({ projectId: project.id, userId: session.user.id, status: isProjectUpdateStatus(rawStatus) ? rawStatus : null });
  if (res.ok) return { text: res.text };
  if (res.reason === "nothing") return { error: "nothing" };
  if (res.reason === "failed") return { error: "failed" };
  return { error: aiGateMessage(res.reason) };
}

// "Påminn mig om en vecka" on the reminder in Att göra.
export async function snoozeUpdateReminder(slug: string): Promise<{ ok: true } | { error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project || !(await canWrite(project.id, session.user.id))) return { error: "Not authorized" };
  await prisma.project.update({ where: { id: project.id }, data: { updateSnoozedUntil: updateSnoozeUntil(Date.now()) } });
  revalidatePath("/", "layout");
  return { ok: true };
}
