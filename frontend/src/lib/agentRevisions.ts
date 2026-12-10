import { prisma } from "@/lib/prisma";
import { agentUserIds } from "@/lib/aiAgents";
import { isProvenanceField, recordAiWrite } from "@/lib/fieldProvenance";
import { parseProposableField, type RevisionTarget } from "@/lib/proposableFields";
import { writeProposableField } from "@/lib/proposableFieldStore";

// Plattformens AI-förslag i samma flöde (#596, epic #599): what GoodTribes'
// own AI suggests for a field is an ordinary proposed change (ProjectRevision)
// by the agent that did the work, decided on /changes or in the box next to
// the field. An agent's proposal never pays anyone: no card, no tokens (#526).

export const SUPERSEDED_NOTE = "Ersatt av ett nyare förslag";

// An agent's proposal from an agent key (#635), made the way the platform's
// own agents make theirs (createAiSuggestion): the newest one for a field
// replaces the agents' older ones, and nobody is notified.
export async function proposeAsAgent(p: { projectId: string; field: string; authorId: string; baseValue: string | null; proposedValue: string; reason: string }) {
  const agents = await agentUserIds();
  return prisma.$transaction(async (tx) => {
    await tx.projectRevision.updateMany({
      where: { projectId: p.projectId, field: p.field, status: "PENDING", authorId: { in: [...agents, p.authorId] } },
      data: { status: "DECLINED", decidedAt: new Date(), decisionNote: SUPERSEDED_NOTE },
    });
    return tx.projectRevision.create({ data: { projectId: p.projectId, authorId: p.authorId, field: p.field, baseValue: p.baseValue, proposedValue: p.proposedValue, reason: p.reason } });
  });
}

export async function isAgentRevision(authorId: string): Promise<boolean> {
  return (await agentUserIds()).has(authorId);
}

// Writes an accepted agent proposal like any accepted proposal, then marks
// the field as an AI draft the team has taken on (Antagande), as "Använd"
// always did. Documents without provenance just get the text.
export async function writeAgentRevision(project: { id: string; slug: string }, target: RevisionTarget, value: string, userId: string) {
  await writeProposableField(project, target, value, userId);
  if (isProvenanceField(target.entity, target.key)) {
    await recordAiWrite(prisma, { projectId: project.id, entity: target.entity, field: target.key, status: "ANTAR" });
  }
}

export type AgentRevisionAction = "use" | "partly" | "ignore";

// The box next to the field: "Använd" writes the text, "Använd delar" closes
// the proposal after the person saved their own version (the field becomes
// an edited AI draft), "Ignorera" declines it. Whoever may edit the document
// decides, as for the old AI suggestions.
export async function decideAgentRevision(revisionId: string, userId: string, action: AgentRevisionAction): Promise<{ slug: string }> {
  const revision = await prisma.projectRevision.findUnique({
    where: { id: revisionId },
    include: { project: { select: { id: true, slug: true } } },
  });
  if (!revision || revision.status !== "PENDING" || !(await isAgentRevision(revision.authorId))) throw new Error("Förslaget finns inte längre");
  const target = parseProposableField(revision.field);
  if (!target) throw new Error("Okänt fält");

  const claimed = await prisma.projectRevision.updateMany({
    where: { id: revision.id, status: "PENDING" },
    data: {
      status: action === "ignore" ? "DECLINED" : "ACCEPTED",
      decidedById: userId,
      decidedAt: new Date(),
      decisionNote: action === "partly" ? "Delar användes" : null,
    },
  });
  if (claimed.count === 0) throw new Error("Förslaget finns inte längre");

  if (action === "use") await writeAgentRevision(revision.project, target, revision.proposedValue, userId);
  if (action === "partly") {
    await prisma.fieldProvenance.updateMany({
      where: { projectId: revision.project.id, entity: target.entity, field: target.key },
      data: { author: "AI_EDITED", updatedById: userId },
    });
  }
  return { slug: revision.project.slug };
}
