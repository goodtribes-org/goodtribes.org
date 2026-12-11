import { prisma } from "@/lib/prisma";
import { isAiProjectStartAvailable } from "@/lib/aiProjectStart";
import OptionalHelp from "../OptionalHelp";

// The lead's offer of a first open task (#284), folded at the top of the
// workspace: asking others for help is the lead's choice (2026-12-11). What else waits for a member (#275) is in the coach box on the
// path since #435, and the path itself is the way back into the phase.
export default async function WorkspaceHeadsUp({
  project,
  userId,
  isLead,
}: {
  project: { id: string; slug: string; abandonedAt: Date | null; publishedAt: Date | null };
  userId: string;
  isLead: boolean;
}) {
  if (project.abandonedAt || !isLead) return null;
  const [openFirstTasks, aiAvailable] = await Promise.all([
    prisma.kanbanCard.count({ where: { projectSlug: project.slug, openToPublic: true, column: { not: "DONE" } } }),
    isAiProjectStartAvailable(userId),
  ]);
  if (openFirstTasks > 0) return null;
  return <OptionalHelp projectId={project.id} slug={project.slug} published={!!project.publishedAt} aiAvailable={aiAvailable} />;
}
