import { isStoryColor, STORY_COLORS } from "@/lib/storyRules";

// A project's own colour on its page: its first global goal's, deepened where
// white text on it (the founder's words) would be hard to read. Checked
// against white in __tests__/projectPage.test.ts.
const DEEP: Record<number, string> = {
  1: "#C41B30", 2: "#8F6410", 3: "#3A7A2B", 4: "#C5192D", 5: "#C92A14", 6: "#0B7690", 7: "#B4500B", 8: "#A21942", 9: "#B8430A",
  10: "#C40F59", 11: "#A85A00", 12: "#856019", 13: "#3F7E44", 14: "#0A719F", 15: "#3A7D1D", 16: "#00689D", 17: "#19486A",
};
const NAVY = "#12486C";

export function projectColor(goals: number[]): string {
  return DEEP[goals[0]] ?? NAVY;
}

/** The colour the team picked for its page (#968), else its first goal's. */
export function pageColor(project: { storyColor: string | null; sdgGoals: number[] }): string {
  return isStoryColor(project.storyColor) ? STORY_COLORS[project.storyColor] : projectColor(project.sdgGoals);
}
