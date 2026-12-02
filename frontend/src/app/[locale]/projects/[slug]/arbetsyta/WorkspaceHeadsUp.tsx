import Link from "next/link";
import type { ProjectPhase } from "@prisma/client";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { overviewPathFor } from "@/lib/projectPhase";
import { isAiProjectStartAvailable } from "@/lib/aiProjectStart";
import { getMemberNextSteps } from "@/lib/memberNextSteps";
import MemberNextSteps from "../MemberNextSteps";
import FirstTaskPrompt from "../FirstTaskPrompt";

// What waits for a member, at the top of the workspace (moved from the
// project page, which is the visitor's page since #383): the next steps
// (#275), the lead's prompt for a first task (#284) and the way back into
// the current phase. Visitors see none of it.
export default async function WorkspaceHeadsUp({
  project,
  userId,
  userName,
  isLead,
}: {
  project: { id: string; slug: string; phase: ProjectPhase; abandonedAt: Date | null; publishedAt: Date | null; joinRequestCount: number };
  userId: string;
  userName: string | null;
  isLead: boolean;
}) {
  if (project.abandonedAt) return null;
  const slug = project.slug;
  const [t, tPhase] = await Promise.all([getTranslations("ProjectDetailPage"), getTranslations("ProjectPhase")]);
  const [items, openFirstTasks, aiAvailable] = await Promise.all([
    getMemberNextSteps({ project, userId, isLead }),
    isLead ? prisma.kanbanCard.count({ where: { projectSlug: slug, openToPublic: true, column: { not: "DONE" } } }) : Promise.resolve(1),
    isLead ? isAiProjectStartAvailable(userId) : Promise.resolve(false),
  ]);

  const first = userName?.split(" ")[0];
  return (
    <div className="space-y-4">
      <MemberNextSteps heading={first ? t("nextStepsHeading", { name: first }) : t("nextStepsHeadingNoName")} items={items} />
      {isLead && openFirstTasks === 0 && (
        <FirstTaskPrompt projectId={project.id} slug={slug} published={!!project.publishedAt} aiAvailable={aiAvailable} />
      )}
      {isLead && (
        <Link
          href={`/projects/${slug}/${overviewPathFor(project.phase)}`}
          className="flex items-center justify-between gap-3 rounded-xl border border-seagrass/30 bg-seagrass/5 px-4 py-3 text-sm font-semibold text-seagrass hover:bg-seagrass/10"
        >
          {t("continuePhase", { phase: tPhase(project.phase) })} <span aria-hidden>→</span>
        </Link>
      )}
    </div>
  );
}
