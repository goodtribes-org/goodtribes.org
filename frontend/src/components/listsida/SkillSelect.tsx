"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { listUrl, type ListParams } from "@/lib/listUrl";
import { CONTROL } from "./styles";

export default function SkillSelect({ base, params, skills }: { base: string; params: ListParams; skills: { slug: string; name: string }[] }) {
  const t = useTranslations("Filters");
  const router = useRouter();
  return (
    <select aria-label={t("allSkillsSought")} value={params.skill ?? ""} onChange={(e) => router.push(listUrl(base, params, { skill: e.target.value || undefined }))} className={CONTROL}>
      <option value="">{t("allSkillsSought")}</option>
      {skills.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
    </select>
  );
}
