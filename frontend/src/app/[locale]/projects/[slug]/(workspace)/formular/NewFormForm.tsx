"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createForm } from "./actions";

export default function NewFormForm({ slug }: { slug: string }) {
  const t = useTranslations("ProjectForms");
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await createForm(slug, title);
      if ("error" in res) setError(res.error);
      else router.push(`/projects/${slug}/formular/${res.id}?tab=edit`);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap gap-2">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={t("newPlaceholder")}
        maxLength={150}
        className="min-w-0 flex-1 rounded-full border border-[#E4E4DF] bg-white px-4 py-2 text-sm"
      />
      <button type="submit" disabled={pending || !title.trim()} className="rounded-full bg-coral px-4 py-2 text-sm font-semibold text-white hover:bg-coral/90 disabled:opacity-60">
        {t("create")}
      </button>
      {error && <p className="m-0 w-full text-sm text-[#92400E]">{t(`error_${error}` as "error_forbidden")}</p>}
    </form>
  );
}
