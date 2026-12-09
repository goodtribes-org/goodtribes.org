"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { deleteOwnResponse } from "../actions";

export default function RemoveOwnAnswer({ formSlug, token }: { formSlug: string; token: string }) {
  const t = useTranslations("PublicForm");
  const [state, setState] = useState<"idle" | "done" | "notFound">(token ? "idle" : "notFound");
  const [pending, start] = useTransition();

  if (state === "done") return <p className="rounded-2xl border border-[#E4E4DF] bg-white p-5 text-dark-slate">{t("removeDone")}</p>;
  if (state === "notFound") return <p className="rounded-2xl border border-[#E4E4DF] bg-white p-5 text-dark-slate/70">{t("removeNotFound")}</p>;
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => setState("ok" in (await deleteOwnResponse(formSlug, token)) ? "done" : "notFound"))}
      className="rounded-full bg-coral px-6 py-2.5 font-semibold text-white hover:bg-coral/90 disabled:opacity-60"
    >
      {pending ? t("removing") : t("removeButton")}
    </button>
  );
}
