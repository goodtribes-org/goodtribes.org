import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";
import type { ProjectContribution } from "@/lib/contributions";
import { Lesson } from "./ProfileExperience";

// One card per project someone took part in: role, since when, finished
// tasks and verified impact (confirmed by the project), and what they learned
// (their own words). Shared by the profile and the link for an employer.
export default async function ContributionCards({ projects, locale, isSelf }: {
  projects: ProjectContribution[]; locale: string; isSelf: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "MemberProfilePage" });
  const tPhase = await getTranslations({ locale, namespace: "ProjectPhase" });
  const monthYear = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric" });
  return (
    <div className="flex flex-col gap-3">
      {projects.map((project) => (
        <div
          key={project.slug}
          className="border border-muted-teal/40 rounded-lg p-4 hover:border-muted-teal transition-all bg-white"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/projects/${project.slug}`} className="font-medium text-dark-slate hover:underline">{project.title}</Link>
            <span className="text-xs bg-dry-sage text-dark-slate/60 px-2 py-0.5 rounded">
              {tPhase(project.phase)}
            </span>
            {project.verifiedImpact > 0 && (
              <span className="text-xs font-semibold text-seagrass">{t("verifiedImpact")}</span>
            )}
          </div>
          <p className="mt-1 text-xs text-dark-slate/60">
            <span className="font-semibold text-coral">{t(`role.${project.role ?? "HELPER"}`)}</span>
            {" · "}{t("since", { date: monthYear(project.since) })}
            {" · "}{project.tasksDone > 0 ? t("tasksDone", { count: project.tasksDone }) : t("noTasksYet")}
            {project.subtasksDone > 0 && ` + ${t("subtasksDone", { count: project.subtasksDone })}`}
          </p>
          {project.recentTasks.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-sm text-dark-slate/80">
              {project.recentTasks.map((title, i) => (
                <li key={i} className="flex gap-2"><span className="text-seagrass">✓</span><span className="min-w-0 truncate">{title}</span></li>
              ))}
            </ul>
          )}
          <Lesson projectSlug={project.slug} value={project.lesson} isSelf={isSelf} />
        </div>
      ))}
    </div>
  );
}
