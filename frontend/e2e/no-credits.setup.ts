import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Playwright's global setup for e2e/no-credits.spec.ts (AI-motorns plan
// steg 12, #524): a signed-in lead of a published project whose AI credits
// are used up. Idempotent: running it again resets the same rows.
// Invented data only; never point DATABASE_URL at production.

export const NO_CREDITS = {
  userId: "e2e-no-credits-user",
  email: "e2e-no-credits@example.test",
  sessionToken: "e2e-no-credits-session",
  projectId: "e2e-no-credits-project",
  slug: "e2e-utan-krediter",
  title: "Läxhjälp i Rinkeby (e2e)",
  channelId: "e2e-no-credits-allmant",
} as const;

const POT_MICRO_USD = 2_000_000; // the Idé pot, 200 credits

// Past the agreement, the code of conduct and the tour, so no dialog covers the page.
const accepted = () => {
  const now = new Date();
  return { onboardingDone: true, adultConfirmedAt: now, acceptedParticipantAgreementAt: now, acceptedCodeOfConductAt: now, tourDismissedAt: now };
};

export default async function globalSetup() {
  const url = process.env.DATABASE_URL;
  // Without a database the public smoke tests still run; no-credits.spec.ts skips itself.
  if (!url) return;
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  const f = NO_CREDITS;
  try {
    // The AI-guided project journey, as in production: AI-inställningar (and
    // its credits line) only shows with it. CI's database starts with no flags.
    await prisma.featureFlag.upsert({ where: { key: "ai-project-start" }, create: { key: "ai-project-start", state: "ON" }, update: {} });
    await prisma.user.upsert({
      where: { id: f.userId },
      create: { id: f.userId, email: f.email, name: "E2e Ledare", coachLevel: "OFF", ...accepted() },
      update: accepted(),
    });
    await prisma.session.upsert({
      where: { sessionToken: f.sessionToken },
      create: { sessionToken: f.sessionToken, userId: f.userId, expires: new Date(Date.now() + 24 * 3600_000) },
      update: { expires: new Date(Date.now() + 24 * 3600_000) },
    });
    await prisma.project.upsert({
      where: { id: f.projectId },
      create: {
        id: f.projectId,
        slug: f.slug,
        title: f.title,
        summary: "Läxhjälp för mellanstadiebarn vars föräldrar inte pratar svenska hemma.",
        sdgGoals: [4],
        tags: [],
        ownerId: f.userId,
        publishedAt: new Date(),
      },
      update: { publishedAt: new Date() },
    });
    await prisma.projectMember.deleteMany({ where: { projectId: f.projectId } });
    await prisma.projectMember.create({ data: { projectId: f.projectId, userId: f.userId, role: "FOUNDER" } });
    // The project's general channel, as createProjectRecord makes it: the discussion.
    await prisma.room.upsert({
      where: { id: f.channelId },
      create: { id: f.channelId, type: "PROJECT_CHANNEL", projectId: f.projectId, name: "allmänt", postingPolicy: "ALL_MEMBERS", order: 0 },
      update: {},
    });
    // The Idé pot granted (its grantKey stops the lazy grant from adding
    // another) and all of it spent: the balance is exactly 0.
    await prisma.aiCreditEntry.deleteMany({ where: { projectId: f.projectId } });
    await prisma.aiCreditEntry.createMany({
      data: [
        { account: "PROJECT", projectId: f.projectId, kind: "PHASE_GRANT", sourceRef: "idea-pot", amountMicroUsd: POT_MICRO_USD, grantKey: `idea-pot:${f.projectId}` },
        { account: "PROJECT", projectId: f.projectId, kind: "SPEND", sourceRef: "idea-pot", amountMicroUsd: -POT_MICRO_USD, feature: "e2e" },
      ],
    });
  } finally {
    await prisma.$disconnect();
  }
}
