"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isStashId, readStashedGuideInput } from "@/lib/dreamGuideStash";
import { cookies } from "next/headers";
import type { Waiting } from "@/lib/signupConsent";
import { ANOTHER_USER, SIGNUP_CONSENT_COOKIE } from "@/lib/signupConsent";

// Records acceptance of the Participant Agreement and Code of Conduct —
// called by the global ConsentGate (existing users who haven't accepted yet).
// Never overwrites an already-set timestamp — accepting twice keeps the
// original acceptance date.
export async function acceptAgreements(
  // Whose page it was: another account may have signed in since, in another
  // tab, and nothing is accepted for them (Codex, 0814fa3e2).
  userId: string,
  participantAgreement: boolean,
  codeOfConduct: boolean
): Promise<{ error: string } | { ok: true }> {
  const session = await auth();
  if (!session?.user?.id || session.user.id !== userId) return { error: ANOTHER_USER };

  if (!participantAgreement || !codeOfConduct) {
    return { error: "Both agreements must be accepted" };
  }

  return recordAcceptance(session.user.id);
}

// What the person was on their way to, shown above the agreements. The page
// itself isn't loaded until they are accepted.
export async function whatWaits(raw: unknown): Promise<Waiting | null> {
  if (!(await auth())?.user?.id) return null;
  const { guide, invite } = (raw && typeof raw === "object" ? raw : {}) as { guide?: unknown; invite?: unknown };
  if (isStashId(guide)) {
    const text = (await readStashedGuideInput(guide))?.answers.dream?.trim();
    return text ? { kind: "dream", text } : null;
  }
  if (typeof invite === "string") {
    const row = await prisma.projectInvite.findUnique({ where: { token: invite }, select: { usedAt: true, expiresAt: true, project: { select: { title: true } } } });
    return row && !row.usedAt && row.expiresAt > new Date() ? { kind: "invite", text: row.project.title } : null;
  }
  return null;
}

// The signup form's checkboxes fire at magic-link-request time, before the
// account row exists, so the form leaves a short-lived cookie with the email
// it accepted for. On the first authenticated page load the ConsentGate calls
// this, and the acceptance is recorded only when the cookie names the address
// that actually signed in — a cookie another site can't set, so a link alone
// can never accept the agreements on someone's behalf. Without a matching
// cookie the gate just asks, as before. The gate drops the cookie and loads
// the page again: changing cookies or revalidating here would let the page in
// before that, and what it starts by itself would start twice.
export async function acceptAgreementsFromSignup(): Promise<{ ok: boolean }> {
  const session = await auth();
  const accepted = (await cookies()).get(SIGNUP_CONSENT_COOKIE)?.value;
  const email = session?.user?.email?.toLowerCase();
  if (!session?.user?.id || !email || !accepted) return { ok: false };
  if (decodeURIComponent(accepted).toLowerCase() !== email) return { ok: false };
  const result = await recordAcceptance(session.user.id);
  return { ok: "ok" in result };
}

async function recordAcceptance(userId: string): Promise<{ error: string } | { ok: true }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { acceptedParticipantAgreementAt: true, acceptedCodeOfConductAt: true },
  });
  if (!user) return { error: "Not found" };

  const now = new Date();
  await prisma.user.update({
    where: { id: userId },
    data: {
      acceptedParticipantAgreementAt: user.acceptedParticipantAgreementAt ?? now,
      acceptedCodeOfConductAt: user.acceptedCodeOfConductAt ?? now,
    },
  });

  return { ok: true };
}
