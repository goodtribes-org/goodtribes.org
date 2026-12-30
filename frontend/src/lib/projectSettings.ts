import { parseProjectInput } from "@/lib/github";
import { syncProjectBoardInBackground } from "@/lib/githubSync";
import { prisma } from "@/lib/prisma";
import { diffSkills } from "@/lib/projectNeedRules";
import { findOrCreateSkill, normalizeSkillNames, MAX_NEW_SKILLS_PER_SAVE } from "@/lib/skills";

// What the long settings form (updateProject) and the settings in one place
// (saveProjectPart, #1073) save the same way. Callers check the lead first.

/** The skills the project is looking for: skillIds and newSkillNames in the form. */
export async function saveNeededSkills(projectId: string, formData: FormData) {
  const skillIds = formData.getAll("skillIds") as string[];
  // Skills the project typed in itself ("Lägg till kompetens") — created in
  // the shared catalogue if they don't exist yet, then linked like the rest.
  const newSkillNames = normalizeSkillNames(formData.getAll("newSkillNames") as string[]).slice(0, MAX_NEW_SKILLS_PER_SAVE);
  const createdSkills = await Promise.all(
    newSkillNames.map((name) => findOrCreateSkill({ name, tag: "övrigt", description: "" })),
  );
  const allSkillIds = [...new Set([...skillIds, ...createdSkills.map((s) => s.id)])];

  // Only what changed (#708): a skill that stays keeps its form, time and note.
  const current = await prisma.projectSkill.findMany({ where: { projectId }, select: { skillId: true } });
  const { add, remove } = diffSkills(current.map((s) => s.skillId), allSkillIds);
  await prisma.$transaction([
    ...(remove.length > 0 ? [prisma.projectSkill.deleteMany({ where: { projectId, skillId: { in: remove } } })] : []),
    ...(add.length > 0 ? [prisma.projectSkill.createMany({ data: add.map((skillId) => ({ projectId, skillId })), skipDuplicates: true })] : []),
  ]);
}

/**
 * Apply the GitHub project-board field. Callers must already have verified
 * project lead.
 *
 * Clearing the field, or pointing at a different board, drops the cards that
 * were mirrored from the old one. Only source="github" rows are ever deleted —
 * manually created cards are never touched.
 */
export async function updateGithubMapping(slug: string, raw: string | null) {
  const ref = parseProjectInput(raw);
  const current = await prisma.projectGithubBoard.findUnique({ where: { projectSlug: slug } });

  if (!ref) {
    if (current) {
      await prisma.projectGithubBoard.delete({ where: { projectSlug: slug } });
      await prisma.kanbanCard.deleteMany({ where: { projectSlug: slug, source: "github" } });
    }
    return;
  }

  if (
    current &&
    current.ownerLogin === ref.ownerLogin &&
    current.projectNumber === ref.projectNumber
  ) {
    return;
  }

  if (current) {
    await prisma.kanbanCard.deleteMany({ where: { projectSlug: slug, source: "github" } });
  }

  const boardRow = await prisma.projectGithubBoard.upsert({
    where: { projectSlug: slug },
    create: {
      projectSlug: slug,
      ownerLogin: ref.ownerLogin,
      ownerType: ref.ownerType,
      projectNumber: ref.projectNumber,
    },
    update: {
      ownerLogin: ref.ownerLogin,
      ownerType: ref.ownerType,
      projectNumber: ref.projectNumber,
      // A different board means a different status vocabulary, so the old
      // per-status overrides no longer apply.
      columnMap: {},
      statusOptions: [],
      projectNodeId: null,
      projectTitle: null,
      projectUrl: null,
      lastSyncedAt: null,
      lastSyncError: null,
    },
  });

  syncProjectBoardInBackground(boardRow);
}
