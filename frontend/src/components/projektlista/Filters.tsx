"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SlidersHorizontal } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { CONTROL } from "@/components/listsida/styles";
import { CATEGORIES, CATEGORY_KEYS } from "@/lib/categories";
import { projectListUrl, type ProjectListParams } from "@/lib/projectListUrl";
import { NEED_FORMS } from "@/lib/projectNeedRules";

export function MoreChoices({ params }: { params: ProjectListParams }) {
  const t = useTranslations("ProjectsPage");
  const tFilters = useTranslations("Filters");
  const tSdg = useTranslations("Sdg");
  const tCategories = useTranslations("Categories");
  const tNeeds = useTranslations("ProjectNeeds");
  const router = useRouter();
  const [open, setOpen] = useState(!!(params.category || params.sdg || (params.behov && params.behov !== "any")));
  const go = (change: ProjectListParams) => router.push(projectListUrl(params, change));
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label={t("sortLabel")} value={params.sort ?? "new"} onChange={(e) => go({ sort: e.target.value === "new" ? undefined : e.target.value })} className={CONTROL}>
          <option value="new">{t("sortNew")}</option>
          <option value="top">{t("sortTop")}</option>
          <option value="trending">{t("sortActive")}</option>
        </select>
        <button type="button" aria-expanded={open} aria-controls="project-choices" onClick={() => setOpen(!open)} className={`${CONTROL} inline-flex items-center gap-2 whitespace-nowrap font-semibold`}>
          <SlidersHorizontal className="h-4 w-4" aria-hidden /> {t("moreChoices")}
        </button>
      </div>
      <div id="project-choices" className={open ? "flex w-full flex-wrap gap-3 sm:justify-end" : "hidden"}>
        <select aria-label={t("categoryLabel")} value={params.category ?? ""} onChange={(e) => go({ category: e.target.value || undefined })} className={CONTROL}>
          <option value="">{tFilters("allCategories")}</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{tCategories(CATEGORY_KEYS[c])}</option>)}
        </select>
        <select aria-label={t("sdgLabel")} value={params.sdg ?? ""} onChange={(e) => go({ sdg: e.target.value || undefined })} className={CONTROL}>
          <option value="">{tFilters("allSdgGoals")}</option>
          {Array.from({ length: 17 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}. {tSdg(`sdg${n}`)}</option>)}
        </select>
        <select aria-label={tFilters("needsLabel")} value={params.behov ?? ""} onChange={(e) => go({ behov: e.target.value || undefined })} className={CONTROL}>
          <option value="">{tFilters("allNeeds")}</option>
          <option value="any">{tFilters("needAny")}</option>
          {NEED_FORMS.map((f) => <option key={f} value={f}>{tNeeds(`form_${f}`)}</option>)}
        </select>
      </div>
    </>
  );
}
