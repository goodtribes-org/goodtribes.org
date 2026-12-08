"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { deleteProjectAsAdmin, restoreProjectAsAdmin } from "./actions";

// Steg 15 (#563): a site admin removes a project with a reason (saved and
// shown to its members) and can restore it. Nothing is deleted from here.
export default function DeleteProjectButton({ slug, title, removed }: { slug: string; title: string; removed: boolean }) {
  const t = useTranslations("SiteAdminProjects");
  const [isPending, startTransition] = useTransition();

  if (removed) {
    return (
      <button
        type="button"
        disabled={isPending}
        onClick={() => startTransition(async () => { await restoreProjectAsAdmin(slug); })}
        className="text-xs font-medium px-2 py-1 rounded-md border border-gray-200 text-dark-slate/70 hover:border-seagrass hover:text-seagrass transition-colors disabled:opacity-50"
      >
        {t("restore")}
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => {
        const reason = prompt(t("reasonPrompt", { title }));
        if (!reason?.trim()) return;
        startTransition(async () => { await deleteProjectAsAdmin(slug, reason); });
      }}
      className="text-xs font-medium px-2 py-1 rounded-md border border-gray-200 text-red-600 hover:border-red-400 hover:bg-red-50 transition-colors disabled:opacity-50"
    >
      {t("delete")}
    </button>
  );
}
