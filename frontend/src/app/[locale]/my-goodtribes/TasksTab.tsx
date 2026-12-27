import { getDayAround } from "@/lib/dayAround";
import { getMyDay } from "@/lib/myDay";
import { DAY_BOXES } from "@/lib/myDayRules";
import ProjectSky from "../projects/[slug]/ProjectSky";
import type { Me } from "./DaySides";
import MyDay from "./MyDay";

// Min dag (#988), still ?tab=tasks so every old link and #kort-<id> lands here.
export default async function TasksTab({ userId, email, me, tabs }: { userId: string; email?: string | null; me: Me; tabs: { href: string; label: string }[] }) {
  const day = await getMyDay(userId, email);
  // The projects I have most to do in come first, on both sides.
  const count = new Map<string, number>();
  for (const x of DAY_BOXES.flatMap((b) => day.day[b])) count.set(x.project.slug, (count.get(x.project.slug) ?? 0) + 1);
  const projects = [...day.projects].sort((a, b) => (count.get(b.slug) ?? 0) - (count.get(a.slug) ?? 0));
  const around = await getDayAround(userId, projects, projects.slice(0, 4).map((p) => p.id));
  return (
    <>
      <ProjectSky picture={null} />
      <MyDay data={{ ...day, projects }} around={around} me={me} tabs={tabs} />
    </>
  );
}
