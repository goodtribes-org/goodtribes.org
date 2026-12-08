"use client";

import { useTranslations } from "next-intl";
import { deleteProject } from "@/app/[locale]/projects/[slug]/leave-actions";

// Steg 15 (#563): removes the project (hidden, restorable). Only a draft
// nobody else has worked in is deleted for real — see projectRemovalRules.ts.
export default function DeleteProjectButton({ slug }: { slug: string }) {
  const t = useTranslations("EditProjectPage");
  return (
    <form
      action={deleteProject.bind(null, slug)}
      onSubmit={(e) => {
        if (!confirm(t("confirmDeleteProject"))) e.preventDefault();
      }}
    >
      <button
        type="submit"
        className="px-4 py-2 rounded bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors"
      >
        {t("deleteButton")}
      </button>
    </form>
  );
}
