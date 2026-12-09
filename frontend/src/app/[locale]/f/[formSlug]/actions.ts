"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import { createNotification } from "@/lib/notify";
import { PROJECT_LEAD_ROLES } from "@/lib/authz";
import {
  eraseOldContactData,
  isEmail,
  isFormOpen,
  MAX_EMAIL,
  MAX_NAME,
  parseQuestions,
  RESPONSE_WINDOW_SECONDS,
  RESPONSES_PER_IP,
  validateAnswers,
} from "@/lib/projectForms";
import { hashDeleteToken, newDeleteToken } from "@/lib/interviews";
import { sourceFromVia } from "@/lib/interviewFormRules";

// Formulär (#477): anyone answers, no account. Against spam: a limit per
// address and form, no links in answers, and a hidden field bots fill in.
// Errors come back as keys the page translates.

// An interview answer comes back with the person's own "remove my answer" token.
export type SubmitResult = { ok: true; deleteToken?: string } | { error: string; questionId?: string };

export async function submitFormResponse(
  formSlug: string,
  input: { answers: Record<string, unknown>; name: string; email: string; consent: boolean; website: string; via?: string | null },
): Promise<SubmitResult> {
  if (input.website) return { ok: true }; // honeypot: look fine, save nothing
  const form = await prisma.projectForm.findUnique({
    where: { slug: formSlug },
    select: { id: true, title: true, questions: true, askContact: true, isInterview: true, closedAt: true, project: { select: { id: true, slug: true, title: true, hiddenAt: true } } },
  });
  if (!form || form.project.hiddenAt) return { error: "notFound" };
  if (!isFormOpen(form)) return { error: "closed" };

  const checked = validateAnswers(parseQuestions(form.questions), input.answers ?? {});
  if ("error" in checked) return checked;

  let name: string | null = null;
  let email: string | null = null;
  if (form.askContact) {
    name = input.name.trim().slice(0, MAX_NAME) || null;
    email = input.email.trim().slice(0, MAX_EMAIL) || null;
    if (email && !isEmail(email)) return { error: "email" };
    if ((name || email) && !input.consent) return { error: "consent" };
  }
  if (Object.keys(checked.answers).length === 0 && !name && !email) return { error: "empty" };
  // Interview answers describe the person (#616): the team reads them only
  // with the person's say-so, contact details or not.
  if (form.isInterview && !input.consent) return { error: "interviewConsent" };

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!(await checkRateLimit(`form:${form.id}:${ip}`, RESPONSES_PER_IP, RESPONSE_WINDOW_SECONDS))) return { error: "tooMany" };

  const del = form.isInterview ? newDeleteToken() : null;
  await prisma.projectFormResponse.create({
    data: {
      formId: form.id,
      answers: checked.answers,
      name,
      email,
      consentAt: name || email || form.isInterview ? new Date() : null,
      ...(form.isInterview ? { source: sourceFromVia(input.via), deleteTokenHash: del!.hash } : {}),
    },
  });
  await eraseOldContactData().catch(() => 0);

  // Someone left a way to be reached: tell the leads, it's in their inbox.
  if (email) {
    const leads = await prisma.projectMember.findMany({ where: { projectId: form.project.id, role: { in: [...PROJECT_LEAD_ROLES] } }, select: { userId: true } });
    for (const l of leads) {
      await createNotification({
        userId: l.userId,
        type: "form_response",
        title: `Nytt svar på ${form.title}`,
        body: name ? `${name} vill gärna höra av sig.` : "Någon har lämnat sin e-post.",
        url: `/projects/${form.project.slug}/inkorg`,
      });
    }
  }
  revalidatePath(`/projects/${form.project.slug}/formular/${form.id}`);
  if (form.isInterview) {
    revalidatePath(`/projects/${form.project.slug}/ide`);
    revalidatePath(`/projects/${form.project.slug}/interviews`);
  }
  return del ? { ok: true, deleteToken: del.token } : { ok: true };
}

/** The person removes their own interview answer with the link from the thanks. */
export async function deleteOwnResponse(formSlug: string, token: string): Promise<{ ok: true } | { error: string }> {
  if (!token || token.length > 100) return { error: "notFound" };
  const r = await prisma.projectFormResponse.findUnique({
    where: { deleteTokenHash: hashDeleteToken(token) },
    select: { id: true, form: { select: { slug: true, id: true, project: { select: { slug: true } } } } },
  });
  if (!r || r.form.slug !== formSlug) return { error: "notFound" };
  await prisma.projectFormResponse.delete({ where: { id: r.id } });
  revalidatePath(`/projects/${r.form.project.slug}/ide`);
  revalidatePath(`/projects/${r.form.project.slug}/interviews`);
  revalidatePath(`/projects/${r.form.project.slug}/formular/${r.form.id}`);
  return { ok: true };
}
