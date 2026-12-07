import type { ProjectPhase } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { agentUserIds } from "@/lib/aiAgents";
import { toDisplayPhase } from "@/lib/projectPhase";
import { activePeople, EVIDENCE_DAYS } from "@/lib/creditEvidenceRules";

// Underlag för en ansökan om AI-krediter (#538, epic #515): while credits
// are scarce, the request shows what the project has got done — the gates
// it passed and how active it has been lately. What it has used is already
// on both sides (getAiCreditStatus), so it isn't repeated here. Read only
// from existing data; nothing in here touches the budget.

export type CreditEvidence = {
  passed: { phase: ProjectPhase; date: string }[];
  days: number;
  cardsDone: number;
  posts: number;
  people: number;
};

export async function getCreditEvidence(project: { id: string; slug: string }, now = new Date()): Promise<CreditEvidence> {
  const since = new Date(now.getTime() - EVIDENCE_DAYS * 24 * 60 * 60 * 1000);
  const [gates, cards, posts, agents] = await Promise.all([
    prisma.phaseGateDecision.findMany({ where: { projectId: project.id, outcome: "CONTINUE" }, orderBy: { createdAt: "asc" }, select: { fromPhase: true, createdAt: true } }),
    prisma.kanbanCard.findMany({ where: { projectSlug: project.slug, column: "DONE", updatedAt: { gte: since } }, select: { assigneeId: true } }),
    prisma.message.findMany({ where: { room: { projectId: project.id, type: "PROJECT_CHANNEL" }, createdAt: { gte: since }, deletedAt: null }, select: { authorId: true } }),
    agentUserIds(),
  ]);
  // A phase passed twice (back and forward again) is listed once, the first time.
  const seen = new Set<ProjectPhase>();
  const passed = gates.flatMap((g) => {
    const phase = toDisplayPhase(g.fromPhase);
    if (seen.has(phase)) return [];
    seen.add(phase);
    return [{ phase, date: g.createdAt.toISOString().slice(0, 10) }];
  });
  return {
    passed,
    days: EVIDENCE_DAYS,
    cardsDone: cards.length,
    posts: posts.filter((p) => !agents.has(p.authorId)).length,
    people: activePeople(cards.map((c) => c.assigneeId), posts.map((p) => p.authorId), agents),
  };
}
