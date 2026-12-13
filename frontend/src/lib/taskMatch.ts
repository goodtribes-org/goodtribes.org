import { prisma } from "@/lib/prisma";
import { parseFirstTaskFilters, searchFirstTasks, type FirstTaskListItem } from "@/lib/firstTasks";
import { matchReason, type MatchReason } from "@/lib/taskMatchRules";

// "Varför den passar dig" and the weekly tasks (#709): what the person has
// marked (skills and global goals on their profile), read once.

export type MatchProfile = { skillIds: Set<string>; interests: number[] };

export async function matchProfile(userId: string): Promise<MatchProfile | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { interests: true, skills: { select: { skillId: true } } },
  });
  if (!user) return null;
  return { skillIds: new Set(user.skills.map((s) => s.skillId)), interests: user.interests };
}

/** Why a listed task fits the person; never their own project's task. */
export function reasonFor(profile: MatchProfile | null, task: FirstTaskListItem, userId: string | null): MatchReason | null {
  if (!profile || task.project.ownerId === userId) return null;
  return matchReason(profile, { neededSkills: task.project.neededSkills, sdgGoals: task.project.sdgGoals });
}

/** The open tasks the weekly mail picks from: the newest across public projects. */
export async function weeklyTaskCandidates(take = 100): Promise<FirstTaskListItem[]> {
  return (await searchFirstTasks(parseFirstTaskFilters({}), { take })).items;
}
