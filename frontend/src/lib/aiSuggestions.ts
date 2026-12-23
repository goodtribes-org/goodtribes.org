import type { AiMode, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canAiWrite, isProvenanceField, type ProvenanceEntity, type ProvenanceInfo } from "@/lib/fieldProvenance";
import { AI_TASKS, type AiTaskKey } from "@/lib/aiTasks";
import { agentUserIds, getAgentUser, roleForEmail, type AgentRole } from "@/lib/aiAgents";
import { parseProposableField } from "@/lib/proposableFields";
import { loadProposableValues } from "@/lib/proposableFieldStore";
import { SUPERSEDED_NOTE } from "@/lib/agentRevisions";

type FieldValue = string | string[] | number[] | null | undefined;

// Where an AI-produced value for a field goes:
//   "write"   — straight into the field (marked as an AI draft)
//   "suggest" — next to the field, for a human to use, adapt or ignore
// Only AGENT mode ever writes, and even then only into a field AI may
// touch (empty, or its own untouched draft). ASSIST always suggests — the
// AI never fills anything in itself. MANUAL never gets here (no AI calls).
export function decideAiPlacement(
  mode: AiMode,
  currentValue: FieldValue,
  provenance: ProvenanceInfo | null | undefined,
): "write" | "suggest" {
  return mode === "AGENT" && canAiWrite(currentValue, provenance) ? "write" : "suggest";
}

type Db = Prisma.TransactionClient | typeof prisma;

// Since #596 a suggestion is an ordinary proposed change (ProjectRevision) by
// the agent whose task produced it, so it shows on /changes with everyone
// else's and in the box next to the field. A newer suggestion for the same
// field replaces the agents' older one, so there's never more than one
// waiting. Old AiFieldSuggestion rows still show until someone handles them.
export async function createAiSuggestion(
  db: Db,
  params: { projectId: string; entity: ProvenanceEntity; field: string; content: string; task: AiTaskKey },
): Promise<void> {
  const { projectId, entity, field, task } = params;
  if (!isProvenanceField(entity, field)) throw new Error(`Unknown field ${entity}.${field}`);
  const target = parseProposableField(`${entity}.${field}`);
  if (!target) throw new Error(`Not a proposable field ${entity}.${field}`);
  const content = params.content.trim();
  if (!content) return;
  const key = `${entity}.${field}`;
  const [agent, agents, current] = await Promise.all([
    getAgentUser(AI_TASKS[task].agentRole ?? "idea-developer"),
    agentUserIds(),
    loadProposableValues(projectId),
  ]);
  await db.projectRevision.updateMany({
    where: { projectId, field: key, status: "PENDING", authorId: { in: [...agents, agent.id] } },
    data: { status: "DECLINED", decidedAt: new Date(), decisionNote: SUPERSEDED_NOTE },
  });
  await db.aiFieldSuggestion.updateMany({ where: { projectId, entity, field, status: "pending" }, data: { status: "ignored", decidedAt: new Date() } });
  await db.projectRevision.create({ data: { projectId, authorId: agent.id, field: key, baseValue: current(key), proposedValue: content } });
}

// "rev:<id>" is an agent's proposed change (#596); a bare id is an old
// AiFieldSuggestion row, shown until someone handles it.
export type PendingSuggestion = { id: string; content: string; author?: string | null; role?: AgentRole | null };

export const REVISION_PREFIX = "rev:";

export async function getPendingSuggestions(
  projectId: string,
  entity: ProvenanceEntity,
): Promise<Record<string, PendingSuggestion>> {
  const agents = await agentUserIds();
  const [legacy, revisions] = await Promise.all([
    prisma.aiFieldSuggestion.findMany({
      where: { projectId, entity, status: "pending" },
      orderBy: { createdAt: "asc" },
      select: { id: true, field: true, content: true },
    }),
    prisma.projectRevision.findMany({
      where: { projectId, status: "PENDING", field: { startsWith: `${entity}.` }, authorId: { in: [...agents] } },
      orderBy: { createdAt: "asc" },
      select: { id: true, field: true, proposedValue: true, author: { select: { name: true, email: true } } },
    }),
  ]);
  const out: Record<string, PendingSuggestion> = Object.fromEntries(legacy.map((r) => [r.field, { id: r.id, content: r.content }]));
  for (const r of revisions) {
    out[r.field.slice(entity.length + 1)] = { id: `${REVISION_PREFIX}${r.id}`, content: r.proposedValue, author: r.author.name, role: roleForEmail(r.author.email) };
  }
  return out;
}
