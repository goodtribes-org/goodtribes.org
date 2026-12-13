import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { deleteDocument } from "@/lib/meili";
import { AGENT_ROLES, isAgentEmail } from "@/lib/aiAgents";
import { isUndoableTool, undoState, undoToolName, UNDOABLE_TOOLS, type UndoState } from "@/lib/agentUndoRules";

// Agentmandat steg 3 (#705): the log of what agent keys did, and undoing
// what they published. Read and used by /site-admin/agent-actions.

export type AgentActionRow = {
  id: string;
  createdAt: Date;
  tool: string;
  agent: string;
  target: { label: string; href: string | null } | null;
  undo: UndoState;
  undoLabel: string | null;
};

const LOG_DAYS = 30;

async function targetOf(tool: string, id: string | null): Promise<AgentActionRow["target"]> {
  if (!id) return null;
  if (tool.includes("challenge")) {
    const c = await prisma.challenge.findUnique({ where: { id }, select: { slug: true, title: true } });
    return c ? { label: c.title, href: `/challenges/${c.slug}` } : null;
  }
  if (tool.includes("organisation")) {
    const o = await prisma.organisation.findUnique({ where: { id }, select: { slug: true, name: true } });
    return o ? { label: o.name, href: `/org/${o.slug}` } : null;
  }
  const p = await prisma.project.findUnique({ where: { id }, select: { slug: true, title: true } }).catch(() => null);
  return p ? { label: p.title, href: `/projects/${p.slug}` } : null;
}

/** What agent keys did in the last 30 days, newest first. */
export async function listAgentActions(now = new Date()): Promise<AgentActionRow[]> {
  const since = new Date(now.getTime() - LOG_DAYS * 24 * 60 * 60 * 1000);
  const rows = await prisma.assistantAction.findMany({
    where: { apiKeyId: { not: null }, createdAt: { gte: since } },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, createdAt: true, tool: true, targetId: true, projectId: true, userId: true },
  });
  const undos = rows.filter((r) => r.tool.startsWith("undo:"));
  const users = new Map(
    (await prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.userId))] } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u]),
  );
  const nameOf = (userId: string) => {
    const u = users.get(userId);
    const role = Object.values(AGENT_ROLES).find((r) => r.email === u?.email);
    return role ? role.name.sv : u && isAgentEmail(u.email ?? "") ? (u.name ?? "Agent") : (u?.name ?? "Okänd");
  };
  return Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      createdAt: r.createdAt,
      tool: r.tool,
      agent: nameOf(r.userId),
      target: await targetOf(r.tool, r.targetId ?? r.projectId),
      undo: undoState(r, undos, now),
      undoLabel: isUndoableTool(r.tool) ? UNDOABLE_TOOLS[r.tool] : null,
    })),
  );
}

/** Takes back one published thing. The caller has checked the person is a site admin. */
export async function undoAgentAction(actionId: string, personId: string): Promise<{ ok: true } | { error: "not_found" | "expired" | "undone" | "not_undoable" }> {
  const action = await prisma.assistantAction.findUnique({ where: { id: actionId }, select: { id: true, tool: true, targetId: true, createdAt: true, apiKeyId: true } });
  if (!action || !action.apiKeyId) return { error: "not_found" };
  const undos = await prisma.assistantAction.findMany({ where: { tool: undoToolName(action.tool), targetId: action.targetId }, select: { tool: true, targetId: true, createdAt: true } });
  const state = undoState(action, undos);
  if (state !== "can_undo") return { error: state };

  if (action.tool === "publish_challenge") {
    const c = await prisma.challenge.update({ where: { id: action.targetId! }, data: { publishedAt: null }, select: { slug: true, organisation: { select: { slug: true } } } });
    revalidatePath(`/challenges/${c.slug}`);
    revalidatePath("/challenges");
    revalidatePath(`/org/${c.organisation.slug}`);
    revalidatePath("/");
  } else if (action.tool === "make_organisation_visible") {
    const o = await prisma.organisation.update({ where: { id: action.targetId! }, data: { isPublic: false }, select: { slug: true } });
    void deleteDocument("orgs", `org-${o.slug}`);
    revalidatePath("/org");
    revalidatePath(`/org/${o.slug}`);
  }
  // The person who undid it, on the same key, so the log reads as one story.
  await prisma.assistantAction.create({ data: { apiKeyId: action.apiKeyId, userId: personId, tool: undoToolName(action.tool), targetId: action.targetId } });
  return { ok: true };
}
