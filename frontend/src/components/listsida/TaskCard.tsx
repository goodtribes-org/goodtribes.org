import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import type { ValueKey } from "@/components/ny-startsida/values";
import type { FirstTaskListItem } from "@/lib/firstTasks";
import { sdgLabelsFor } from "@/lib/sdg";
import type { MatchReason } from "@/lib/taskMatchRules";
import { CARD, tone } from "./styles";

const display = newHomeDisplayFont.className;

// A first task on /forverkliga. The time leads, as on the start page: it's
// what decides whether someone can. `reason`: why it fits the signed-in person (#709).
export default function TaskCard({ task, reason, value = "live" }: { task: FirstTaskListItem; reason?: MatchReason | null; value?: ValueKey }) {
  const t = useTranslations("FirstTasksDiscover");
  const tHome = useTranslations("NewHomePage.valueSections");
  const tHomeDeck = useTranslations("NewHomePage.deck");
  const tTask = useTranslations("FirstTasks");
  const locale = useLocale();
  const { tint, link, ring } = tone(value);
  return (
    <Link href={`/projects/${task.project.slug}?take=${task.id}#forsta-uppgifter`} className={`${CARD} ${ring}`}>
      <span className={`${display} flex h-[104px] items-end gap-2.5 px-4 pb-3 ${link} ${tint}`}>
        {task.time ? (
          <>
            <span aria-hidden={task.time === "RECURRING"} className="text-[68px] font-extrabold leading-[.85] tracking-tight">{tHome(`time.${task.time}.number`)}</span>
            <span className="pb-0.5 text-xl font-bold">{tHome(`time.${task.time}.unit`)}</span>
          </>
        ) : (
          <span className="text-2xl font-bold">{t("ownPace")}</span>
        )}
      </span>
      <span className="flex flex-1 flex-col p-4 pb-5">
        <span lang={task.project.lang} className={`${display} hyphens-auto break-words text-[21px] font-bold leading-tight group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4`}>{task.title}</span>
        {task.why && <span lang={task.project.lang} className="mt-1.5 line-clamp-3 text-base leading-snug text-[#4A514D]">{task.why}</span>}
        {reason && (
          <span className={`mt-3 rounded-xl px-3 py-2 text-[15px] font-semibold leading-snug ${link} ${tint}`}>
            {reason.kind === "skill" ? t("fitsSkill", { skill: reason.skill }) : t("fitsGoal", { goal: reason.goal, label: sdgLabelsFor(locale)[reason.goal] ?? "" })}
          </span>
        )}
        <span lang={task.project.lang} className="mt-auto pt-4 text-[15px] font-semibold leading-snug">{task.project.title}</span>
        <span className="mt-0.5 text-[15px] text-[#4A514D]">{task.place ?? tTask("remote")}</span>
        <span className={`mt-3 border-t border-[#DDE5DC] pt-3 text-[15px] font-semibold leading-snug ${link}`}>{tHomeDeck("youGet", { count: task.tokens })}</span>
      </span>
    </Link>
  );
}
