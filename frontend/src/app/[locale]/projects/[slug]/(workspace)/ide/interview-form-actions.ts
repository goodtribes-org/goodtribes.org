"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { canEditProjectContent, isRealMember, isSiteAdmin } from "@/lib/authz";
import { checkRateLimit } from "@/lib/rateLimit";
import { sendEmail } from "@/lib/email";
import { escapeHtml } from "@/lib/renderBody";
import { logToolWork } from "@/lib/toolWork";
import { APP_URL } from "@/lib/metadata";
import { parseQuestions } from "@/lib/projectForms";
import { ensureInterviewForm, getInterviewForm } from "@/lib/interviews";
import { checkDirect, EMAIL_VIA, INVITES_PER_DAY, INVITES_PER_SEND, parseInviteEmails } from "@/lib/interviewFormRules";

// The Dream phase's interviews (#616) from the project's side. The form is a
// Formulär (#477) with isInterview; leads (and site admins) share it, send
// invitations and remove answers, every real member may type in a direct
// interview. The public side is /f/<slug>.

type Result = { ok: true } | { error: string };

async function projectFor(slug: string) {
  return prisma.project.findUnique({ where: { slug }, select: { id: true, slug: true, title: true, contentLocale: true, publishedAt: true } });
}

function refresh(slug: string) {
  revalidatePath(`/projects/${slug}/ide`);
  revalidatePath(`/projects/${slug}/interviews`);
  revalidatePath(`/projects/${slug}/formular`);
}

async function formText(locale: string) {
  const t = await getTranslations({ locale, namespace: "InterviewForm" });
  return { title: t("defaultTitle"), intro: t("defaultIntro") };
}

/** "Låt fler svara": makes the form from the guide, or opens the one there is. */
export async function shareInterviewForm(slug: string): Promise<{ ok: true; formSlug: string } | { error: string }> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { error: "notLoggedIn" };
  const project = await projectFor(slug);
  if (!project) return { error: "notFound" };
  if (!(await canEditProjectContent(project.id, userId))) return { error: "forbidden" };
  const made = await ensureInterviewForm(project, userId, await formText(project.contentLocale), true);
  if (!made) return { error: "noGuide" };
  if (!made.created && made.form.closedAt) await prisma.projectForm.update({ where: { id: made.form.id }, data: { closedAt: null } });
  refresh(slug);
  return { ok: true, formSlug: made.form.slug };
}

export async function setInterviewFormOpen(slug: string, open: boolean): Promise<Result> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { error: "notLoggedIn" };
  const project = await projectFor(slug);
  if (!project) return { error: "notFound" };
  if (!(await canEditProjectContent(project.id, userId))) return { error: "forbidden" };
  const form = await getInterviewForm(project.id);
  if (!form) return { error: "notFound" };
  await prisma.projectForm.update({ where: { id: form.id }, data: { closedAt: open ? null : new Date() } });
  refresh(slug);
  return { ok: true };
}

/**
 * Emails the form's link from the project. The addresses are used for the
 * send and never stored. At most INVITES_PER_SEND a time and INVITES_PER_DAY
 * per project and day (counted per address in Redis).
 */
export async function sendInterviewInvites(slug: string, text: string, note: string): Promise<{ ok: true; sent: number; skipped: number; invalid: string[] } | { error: string }> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { error: "notLoggedIn" };
  const project = await projectFor(slug);
  if (!project) return { error: "notFound" };
  if (!(await canEditProjectContent(project.id, userId))) return { error: "forbidden" };
  const form = await getInterviewForm(project.id);
  if (!form || form.closedAt) return { error: "closed" };
  const { valid, invalid } = parseInviteEmails(text);
  if (valid.length === 0) return { error: invalid.length ? "invalidEmails" : "noEmails" };

  const t = await getTranslations({ locale: project.contentLocale, namespace: "InterviewForm" });
  const sender = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  const link = `${APP_URL.replace(/\/$/, "")}/${project.contentLocale}/f/${form.slug}?via=${EMAIL_VIA}`;
  // A draft's name is still private (Formulär's public page hides it too).
  const name = project.publishedAt ? project.title : t("emailUnnamed");
  const personal = note.trim().slice(0, 1000);
  const html = `
    <p>${escapeHtml(t("emailHello"))}</p>
    <p>${escapeHtml(t("emailBody", { project: name, sender: sender?.name ?? t("emailSomeone") }))}</p>
    ${personal ? `<p style="border-left:3px solid #ddd;padding-left:12px;color:#444">${escapeHtml(personal).replace(/\n/g, "<br>")}</p>` : ""}
    <p><a href="${link}" style="background:#E85D4A;color:white;padding:10px 20px;border-radius:4px;text-decoration:none;display:inline-block;margin:16px 0;">${escapeHtml(t("emailButton"))}</a></p>
    <p style="color:#777;font-size:13px">${escapeHtml(t("emailFooter"))}</p>`;

  let sent = 0;
  for (const to of valid.slice(0, INVITES_PER_SEND)) {
    if (!(await checkRateLimit(`interview-invite:${project.id}`, INVITES_PER_DAY, 24 * 60 * 60))) break;
    await sendEmail({ to, subject: t("emailSubject", { project: name }), html });
    sent++;
  }
  await logToolWork(project.id, userId, "interviews");
  return { ok: true, sent, skipped: valid.length - sent, invalid };
}

/** A direct interview, typed in question by question by a member. */
export async function saveDirectInterview(
  slug: string,
  input: { label: string; mode: string; answers: Record<string, string>; verdicts: Record<string, string> },
): Promise<Result> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { error: "notLoggedIn" };
  const project = await projectFor(slug);
  if (!project) return { error: "notFound" };
  if (!((await isRealMember(project.id, userId)) || (await isSiteAdmin(userId)))) return { error: "forbidden" };
  // A new form made here stays closed: sharing the link is the leads' call.
  const made = await ensureInterviewForm(project, userId, await formText(project.contentLocale), false);
  if (!made) return { error: "noGuide" };
  const checked = checkDirect(parseQuestions(made.form.questions), input);
  if (!checked.ok) return { error: checked.error };
  await prisma.projectFormResponse.create({
    data: {
      formId: made.form.id,
      source: "DIRECT",
      answers: checked.answers,
      verdicts: checked.verdicts,
      name: checked.label,
      interviewerId: userId,
      interviewMode: checked.mode,
    },
  });
  await logToolWork(project.id, userId, "interviews");
  refresh(slug);
  return { ok: true };
}

/** Leads remove any answer; an interviewer their own direct interview. */
export async function deleteInterviewAnswer(responseId: string): Promise<Result> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { error: "notLoggedIn" };
  const r = await prisma.projectFormResponse.findUnique({
    where: { id: responseId },
    select: { id: true, interviewerId: true, form: { select: { isInterview: true, projectId: true, project: { select: { slug: true } } } } },
  });
  if (!r || !r.form.isInterview) return { error: "notFound" };
  if (r.interviewerId !== userId && !(await canEditProjectContent(r.form.projectId, userId))) return { error: "forbidden" };
  await prisma.projectFormResponse.delete({ where: { id: r.id } });
  refresh(r.form.project.slug);
  return { ok: true };
}
