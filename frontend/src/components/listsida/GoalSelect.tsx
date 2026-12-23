"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { listUrl, type ListParams } from "@/lib/listUrl";
import { CONTROL } from "./styles";

export default function GoalSelect({ base, params, goals }: { base: string; params: ListParams; goals: number[] }) {
  const t = useTranslations("Filters");
  const tSdg = useTranslations("Sdg");
  const tList = useTranslations("ProjectsPage");
  const router = useRouter();
  return (
    <select aria-label={tList("sdgLabel")} value={params.sdg ?? ""} onChange={(e) => router.push(listUrl(base, params, { sdg: e.target.value || undefined }))} className={CONTROL}>
      <option value="">{t("allSdgGoals")}</option>
      {goals.map((n) => <option key={n} value={n}>{n}. {tSdg(`sdg${n}`)}</option>)}
    </select>
  );
}
