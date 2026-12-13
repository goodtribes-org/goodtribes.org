import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { canManageChallenges } from "@/lib/challenges";
import { createNotification } from "@/lib/notify";
import { indexDocuments } from "@/lib/meili";
import { isBackgroundPaused } from "@/lib/aiJobs";
import { ToolInputError, str } from "@/lib/assistantToolRules";
import { UNDO_WINDOW_DAYS } from "@/lib/agentUndoRules";
import type { McpActor } from "@/lib/agentKeys";

// Agentmandat steg 3 (#705, docs/plans/agentmandat.md), level "gör och
// meddela": the communicator makes an organisation visible and publishes a
// challenge. Each is logged, tells the key's owner, and can be undone on
// /site-admin/agent-actions for 7 days (lib/agentUndo.ts). The brake (flag
// ai-background-stop) stops both. Verifying an organisation is "fråga
// först" and never happens here; __tests__/agentPublishTools.test.ts checks
// the source.

type Ctx = { actor: McpActor; origin: string };
type Log = (ctx: Ctx, tool: string, projectId: string | null, targetId: string | null) => Promise<void>;

async function agentOf(ctx: Ctx) {
  if (ctx.actor.kind !== "agent" || ctx.actor.role !== "communications") throw new ToolInputError("Bara Kommunikatören får publicera organisationer och utmaningar.");
  if (await isBackgroundPaused()) throw new ToolInputError("Agenterna är pausade (nödbromsen är på). Försök igen senare.");
  return ctx.actor;
}

const UNDO_NOTE = `Nyckelns ägare har fått en notis och kan ångra det i ${UNDO_WINDOW_DAYS} dagar.`;

export async function makeOrganisationVisible(ctx: Ctx, args: Record<string, unknown>, log: Log) {
  const agent = await agentOf(ctx);
  const slug = str(args, "organisation", 120)!;
  const org = await prisma.organisation.findUnique({ where: { slug }, select: { id: true, slug: true, name: true, description: true, isPublic: true, ownerId: true } });
  // Only an organisation the key's owner owns: the agent can't make someone
  // else's organisation visible.
  if (!org || org.ownerId !== agent.ownerId) throw new ToolInputError("Organisationen finns inte, eller så äger nyckelns ägare den inte.");
  if (org.isPublic) return { slug: org.slug, isPublic: true, note: "Organisationen var redan synlig." };

  await prisma.organisation.update({ where: { id: org.id }, data: { isPublic: true } });
  void indexDocuments("orgs", [{ id: `org-${org.slug}`, type: "org", title: org.name, description: org.description ?? "", url: `/org/${org.slug}` }]);
  await log(ctx, "make_organisation_visible", null, org.id);
  await createNotification({
    userId: agent.ownerId,
    type: "agent_action",
    title: `${agent.clientName} har gjort organisationen "${org.name}" synlig. Du kan ångra det i ${UNDO_WINDOW_DAYS} dagar.`,
    url: "/site-admin/agent-actions",
  }).catch(() => {});
  revalidatePath("/org");
  revalidatePath(`/org/${org.slug}`);
  return { slug: org.slug, isPublic: true, url: `${ctx.origin}/org/${org.slug}`, note: UNDO_NOTE };
}

export async function publishChallengeAsAgent(ctx: Ctx, args: Record<string, unknown>, log: Log) {
  const agent = await agentOf(ctx);
  const slug = str(args, "challenge", 120)!;
  const challenge = await prisma.challenge.findUnique({
    where: { slug },
    select: { id: true, slug: true, title: true, publishedAt: true, closesAt: true, organisation: { select: { id: true, slug: true, name: true, verified: true, isPublic: true } } },
  });
  if (!challenge || !(await canManageChallenges(challenge.organisation, agent.ownerId))) throw new ToolInputError("Utmaningen finns inte, eller så får nyckelns ägare inte publicera den.");
  if (challenge.publishedAt) return { slug, published: true, note: "Utmaningen var redan publicerad." };
  if (challenge.closesAt.getTime() <= Date.now()) throw new ToolInputError("Utmaningens sista dag har passerat. Ändra den först.");

  await prisma.challenge.update({ where: { id: challenge.id }, data: { publishedAt: new Date() } });
  await log(ctx, "publish_challenge", null, challenge.id);
  // As publishing on the site does: the organisation's members hear of it.
  const members = await prisma.organisationMember.findMany({ where: { organisationId: challenge.organisation.id }, select: { userId: true } });
  await Promise.all(
    members
      .filter((m) => m.userId !== agent.ownerId)
      .map((m) =>
        createNotification({ userId: m.userId, type: "challenge_published", title: `${challenge.organisation.name} har en ny utmaning: "${challenge.title}"`, url: `/challenges/${slug}` }).catch(() => {}),
      ),
  );
  await createNotification({
    userId: agent.ownerId,
    type: "agent_action",
    title: `${agent.clientName} har publicerat utmaningen "${challenge.title}". Du kan ångra det i ${UNDO_WINDOW_DAYS} dagar.`,
    url: "/site-admin/agent-actions",
  }).catch(() => {});
  revalidatePath(`/challenges/${slug}`);
  revalidatePath("/challenges");
  revalidatePath(`/org/${challenge.organisation.slug}`);
  revalidatePath("/");
  return {
    slug,
    published: true,
    url: `${ctx.origin}/challenges/${slug}`,
    visible: challenge.organisation.isPublic,
    note: challenge.organisation.isPublic ? UNDO_NOTE : `${UNDO_NOTE} Organisationen är inte synlig än, så utmaningen syns inte förrän den är det (make_organisation_visible).`,
  };
}
