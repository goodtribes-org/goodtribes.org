"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { deleteForm, setFormClosed } from "../actions";

export default function FormToolbar({ formId, formSlug, closed, projectSlug }: { formId: string; formSlug: string; closed: boolean; projectSlug: string }) {
  const t = useTranslations("ProjectForms");
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const path = `/f/${formSlug}`;

  function copy() {
    void navigator.clipboard?.writeText(`${window.location.origin}${path}`).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const btn = "rounded-full border border-[#E4E4DF] bg-white px-3.5 py-1.5 text-sm font-semibold text-dark-slate hover:bg-dry-sage/30 disabled:opacity-60";
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded-full bg-dry-sage/30 px-3 py-1.5 text-sm text-dark-slate/70">{path}</code>
        <button type="button" onClick={copy} className="rounded-full bg-coral px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-coral/90">
          {copied ? t("copied") : t("copyLink")}
        </button>
        <a href={path} target="_blank" rel="noreferrer" className={btn}>
          {t("openForm")}
        </a>
        <button
          type="button"
          disabled={pending}
          className={btn}
          onClick={() => start(async () => { await setFormClosed(formId, !closed); router.refresh(); })}
        >
          {closed ? t("reopen") : t("close")}
        </button>
        <button
          type="button"
          disabled={pending}
          className="rounded-full px-3 py-1.5 text-sm text-dark-slate/50 hover:text-[#92400E]"
          onClick={() => {
            if (!confirm(t("deleteConfirm"))) return;
            start(async () => {
              await deleteForm(formId);
              router.push(`/projects/${projectSlug}/formular`);
            });
          }}
        >
          {t("delete")}
        </button>
      </div>
      {closed && <p className="m-0 mt-2 text-sm text-dark-slate/60">{t("closedNote")}</p>}
    </div>
  );
}
