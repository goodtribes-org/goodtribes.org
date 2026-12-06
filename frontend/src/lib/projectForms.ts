import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { CONTACT_RETENTION_MONTHS } from "@/lib/projectFormRules";

export * from "@/lib/projectFormRules";

// Formulär (#477): the database helpers the pages and actions share. The pure
// rules live in lib/projectFormRules.ts so client components can use them.

// The public link's code: random and unguessable.
export function newFormSlug(): string {
  return randomBytes(9).toString("base64url");
}

export function contactCutoff(now: Date): Date {
  const d = new Date(now);
  d.setMonth(d.getMonth() - CONTACT_RETENTION_MONTHS);
  return d;
}

// Erase name and e-mail older than the retention period; the answer stays.
// No cron (the cron workflows are paused): this runs when an answer comes in
// and when leads open the answers, which is often enough for a 12-month rule.
export async function eraseOldContactData(now = new Date()): Promise<number> {
  const res = await prisma.projectFormResponse.updateMany({
    where: {
      createdAt: { lt: contactCutoff(now) },
      personalDataErasedAt: null,
      OR: [{ name: { not: null } }, { email: { not: null } }],
    },
    data: { name: null, email: null, consentAt: null, personalDataErasedAt: now },
  });
  return res.count;
}
