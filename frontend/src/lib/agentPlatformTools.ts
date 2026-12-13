import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/slugify";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { canManageChallenges, uniqueChallengeSlug } from "@/lib/challenges";
import { createNotification } from "@/lib/notify";
import { ToolInputError, str } from "@/lib/assistantToolRules";
import type { McpActor } from "@/lib/agentKeys";

// Agentmandat steg 1 (#703, docs/plans/agentmandat.md): the communicator's
// key drafts organisations and challenges. Level "gör själv": nothing here
// is seen by the public. An organisation starts unverified and unlisted
// (isPublic false), a challenge as a draft; a person verifies, makes the
// organisation visible and publishes on the site. __tests__/agentPlatformTools.test.ts
// checks that this file never publishes, verifies or lists anything.
//
// The organisation belongs to the site admin who made the key (they answer
// for it); a challenge is written by the agent itself.

type Ctx = { actor: McpActor; origin: string };
type Log = (ctx: Ctx, tool: string, projectId: string | null, targetId: string | null) => Promise<void>;

function agentOf(ctx: Ctx) {
  if (ctx.actor.kind !== "agent" || ctx.actor.role !== "communications") throw new ToolInputError("Bara Kommunikatören får skapa organisationer och utmaningar.");
  return ctx.actor;
}

/** yyyy-mm-dd → the end of that day (as the challenge form does), or null. */
export function parseClosesOn(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T23:59:00Z`);
  return isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? null : d;
}

async function uniqueOrgSlug(name: string): Promise<string> {
  const base = slugify(name).slice(0, 80) || "organisation";
  for (let i = 0; i < 20; i++) {
    const candidate = i === 0 ? base : `${base}-${i + 1}`;
    if (!(await prisma.organisation.findUnique({ where: { slug: candidate }, select: { id: true } }))) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function createOrganisationDraft(ctx: Ctx, args: Record<string, unknown>, log: Log) {
  const agent = agentOf(ctx);
  const name = str(args, "name", 120)!;
  const description = str(args, "description", 2000, false) ?? null;

  const existing = await prisma.organisation.findFirst({
    where: { name: { equals: name, mode: "insensitive" } },
    select: { slug: true, name: true, verified: true, isPublic: true },
  });
  if (existing) return { created: false, ...existing, url: `${ctx.origin}/org/${existing.slug}`, note: "Organisationen fanns redan. Använd dess slug i create_challenge." };

  const org = await prisma.organisation.create({
    data: { name, slug: await uniqueOrgSlug(name), description, isPublic: false, ownerId: agent.ownerId, members: { create: { userId: agent.ownerId, role: "OWNER" } } },
    select: { id: true, slug: true, name: true },
  });
  await log(ctx, "create_organisation", null, org.id);
  await createNotification({
    userId: agent.ownerId,
    type: "agent_draft",
    title: `${agent.clientName} har skapat organisationen "${org.name}" som utkast. Verifiera den och gör den synlig när den stämmer.`,
    url: `/org/${org.slug}`,
  }).catch(() => {});
  return { created: true, slug: org.slug, name: org.name, verified: false, isPublic: false, url: `${ctx.origin}/org/${org.slug}`, note: "Utkast: overifierad och inte synlig. En människa verifierar och gör den synlig." };
}

export async function createChallengeDraft(ctx: Ctx, args: Record<string, unknown>, log: Log) {
  const agent = agentOf(ctx);
  const orgSlug = str(args, "organisation", 120)!;
  const title = str(args, "title", 200)!;
  if (title.length < 5) throw new ToolInputError("title ska vara minst 5 tecken");
  const closesAt = parseClosesOn(str(args, "closes_on", 10)!);
  if (!closesAt) throw new ToolInputError("closes_on ska vara ett datum, ÅÅÅÅ-MM-DD");
  if (closesAt.getTime() <= Date.now()) throw new ToolInputError("closes_on ska ligga i framtiden");

  const org = await prisma.organisation.findUnique({ where: { slug: orgSlug }, select: { id: true, slug: true, name: true, verified: true } });
  // The person who answers for the key must be allowed to run the
  // organisation's challenges, as on the site.
  if (!org || !(await canManageChallenges(org, agent.ownerId))) throw new ToolInputError("Organisationen finns inte, eller så får nyckelns ägare inte skapa utmaningar i den.");

  const challenge = await prisma.challenge.create({
    data: {
      title,
      closesAt,
      description: sanitizeHtml(str(args, "description", 5000, false) ?? "").trim() || null,
      supportText: str(args, "support_text", 1000, false) ?? null,
      slug: await uniqueChallengeSlug(title),
      organisationId: org.id,
      createdById: agent.userId,
    },
    select: { id: true, slug: true, title: true },
  });
  await log(ctx, "create_challenge", null, challenge.id);
  await createNotification({
    userId: agent.ownerId,
    type: "agent_draft",
    title: `${agent.clientName} har skrivit ett utkast till utmaningen "${challenge.title}" för ${org.name}. Titta på det och publicera när det stämmer.`,
    url: `/challenges/${challenge.slug}`,
  }).catch(() => {});
  revalidatePath(`/org/${org.slug}`);
  return {
    slug: challenge.slug,
    title: challenge.title,
    closesOn: closesAt.toISOString().slice(0, 10),
    published: false,
    url: `${ctx.origin}/challenges/${challenge.slug}`,
    note: org.verified ? "Utkast. En människa publicerar det." : "Utkast. Organisationen är inte verifierad än; en människa verifierar den och publicerar utmaningen.",
  };
}
