"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { saveOrgTranslation } from "./actions";

// The organisation's story in another language (#834), written by hand.
// Empty falls back to the original on that language's pages.
export default function OrgTranslationForm({ orgId, locale, initial }: { orgId: string; locale: string; initial: string }) {
  const t = useTranslations("ContentTranslation");
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<"saved" | "removed" | "error" | null>(null);
  const [pending, start] = useTransition();
  const id = `org-tr-${locale}`;

  function save() {
    start(async () => {
      const res = await saveOrgTranslation(orgId, locale, text);
      setStatus("error" in res ? "error" : res.removed ? "removed" : "saved");
    });
  }

  return (
    <section className="mt-10 rounded-2xl border border-muted-teal/40 p-5">
      <h2 className="text-lg font-bold text-dark-slate">{t(`heading.${locale}`)}</h2>
      <p className="mt-1 mb-4 text-sm text-dark-slate/60">{t("help")}</p>
      <label className="block text-sm font-medium text-dark-slate mb-1" htmlFor={id}>{t("story")}</label>
      <textarea
        id={id}
        lang={locale}
        rows={8}
        value={text}
        onChange={(e) => { setStatus(null); setText(e.target.value); }}
        className="w-full rounded-md border border-muted-teal px-3 py-2 text-sm focus:border-seagrass focus:outline-none"
      />
      <p className="mt-1 text-xs text-dark-slate/50">{t("storyHint")}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} disabled={pending} className="rounded-full bg-seagrass px-5 py-2 text-sm font-semibold text-white hover:bg-seagrass/90 disabled:opacity-60">
          {pending ? t("saving") : t("save")}
        </button>
        <p role="status" className="text-sm text-dark-slate/70">{status ? t(`status.${status}`) : ""}</p>
      </div>
    </section>
  );
}
