"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import RichTextEditor from "@/components/RichTextEditor";
import { saveChallengeTranslation, type ChallengeTranslationInput } from "@/app/[locale]/challenges/actions";

// The challenge in another language (#834), written by hand. Empty fields
// fall back to the original text on that language's pages.
export default function ChallengeTranslationForm({ slug, locale, initial }: { slug: string; locale: string; initial: ChallengeTranslationInput }) {
  const t = useTranslations("ContentTranslation");
  const [data, setData] = useState(initial);
  const [status, setStatus] = useState<"saved" | "removed" | "title" | "error" | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof ChallengeTranslationInput, v: string) => { setStatus(null); setData((d) => ({ ...d, [k]: v })); };
  const id = (k: string) => `challenge-tr-${locale}-${k}`;
  const label = "block text-sm font-medium text-dark-slate mb-1";
  const input = "w-full rounded-md border border-muted-teal px-3 py-2 text-sm focus:border-seagrass focus:outline-none";

  function save() {
    start(async () => {
      const res = await saveChallengeTranslation(slug, locale, data);
      setStatus("error" in res ? (res.error === "title" ? "title" : "error") : res.removed ? "removed" : "saved");
    });
  }

  return (
    <section className="mt-10 rounded-2xl border border-muted-teal/40 p-5">
      <h2 className="text-lg font-bold text-dark-slate">{t(`heading.${locale}`)}</h2>
      <p className="mt-1 mb-4 text-sm text-dark-slate/60">{t("help")}</p>
      <div className="flex flex-col gap-4">
        <div>
          <label className={label} htmlFor={id("title")}>{t("title")}</label>
          <input id={id("title")} lang={locale} className={input} value={data.title} maxLength={200} onChange={(e) => set("title", e.target.value)} />
        </div>
        <div>
          <span className={label}>{t("description")}</span>
          <div lang={locale}><RichTextEditor content={data.description} onChange={(html) => set("description", html)} ariaLabel={t("description")} /></div>
        </div>
        <div>
          <label className={label} htmlFor={id("support")}>{t("supportText")}</label>
          <textarea id={id("support")} lang={locale} rows={3} className={input} maxLength={1000} value={data.supportText} onChange={(e) => set("supportText", e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={save} disabled={pending} className="rounded-full bg-seagrass px-5 py-2 text-sm font-semibold text-white hover:bg-seagrass/90 disabled:opacity-60">
            {pending ? t("saving") : t("save")}
          </button>
          <p role="status" className="text-sm text-dark-slate/70">{status ? t(`status.${status}`) : ""}</p>
        </div>
      </div>
    </section>
  );
}
