"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { MAX_DRAFTS, type OwnDraft } from "@/lib/draftLimit";

// "Du har redan tre utkast" (#226): which ones, with a link to each. Shown by
// Drömguiden and Snabbstart (#921). `newTab` keeps a half-filled form open
// while the person publishes or removes a draft.
export default function DraftLimitNotice({ drafts, newTab = false, children }: { drafts: OwnDraft[]; newTab?: boolean; children?: React.ReactNode }) {
  const t = useTranslations("DreamGuide");
  return (
    <div role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
      <p className="text-sm font-semibold text-amber-900">{t("summary.draftLimitHeading", { max: MAX_DRAFTS })}</p>
      <p className="mt-1 text-sm text-amber-900/80">{t("summary.draftLimitBody")}</p>
      <ul className="mt-3 flex flex-col gap-2">
        {drafts.map((d) => (
          <li key={d.slug} className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 text-sm">
            <span className="min-w-0 truncate text-dark-slate">{d.title}</span>
            <Link
              href={`/projects/${d.slug}`}
              {...(newTab ? { target: "_blank", rel: "noopener" } : {})}
              className="shrink-0 font-medium text-seagrass hover:underline"
            >
              {t("summary.draftLimitOpen")}
              <span className="sr-only"> {d.title}</span>
            </Link>
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}
