"use client";

// "Dela med en arbetsgivare" (PRD 4i), under Min väg: your links, how often
// each was opened (never by whom), and a short form for a new one.

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Copy, Check, X } from "lucide-react";
import { createShareLink, revokeShareLink } from "./share-actions";

export type ShareLinkRow = {
  id: string;
  token: string;
  label: string;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
  viewCount: number;
  sections: string[];
};

const SECTIONS = ["showContributions", "showRecommendations", "showSkills", "showThanks"] as const;

export default function ShareLinksPanel({ links }: { links: ShareLinkRow[] }) {
  const t = useTranslations("ProfileShare");
  const locale = useLocale();
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { timeZone: "Europe/Stockholm", day: "numeric", month: "long" });

  async function copy(row: ShareLinkRow) {
    const url = `${window.location.origin}/${locale}/shared-profile/${row.token}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt(t("copyPrompt"), url);
    }
    setCopied(row.id);
    setTimeout(() => setCopied((c) => (c === row.id ? null : c)), 2000);
  }

  return (
    <section className="space-y-3 rounded-xl border border-[#E4E4DF] bg-white p-5">
      <h2 className="text-lg font-semibold">{t("heading")}</h2>
      <p className="text-sm text-dark-slate/60">{t("intro")}</p>

      {links.length > 0 && (
        <ul className="flex flex-col gap-2">
          {links.map((l) => (
            <li key={l.id} className={`rounded-xl border border-[#E4E4DF] px-3 py-2 text-sm ${l.expired ? "opacity-60" : ""}`}>
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1 font-semibold text-dark-slate">{l.label}</span>
                {!l.expired && (
                  <button onClick={() => copy(l)} className="text-[#C2410C]" aria-label={t("copy")} title={t("copy")}>
                    {copied === l.id ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                )}
                <button
                  disabled={pending}
                  onClick={() => { if (confirm(t("removeConfirm"))) start(async () => { await revokeShareLink(l.id); }); }}
                  className="text-dark-slate/40 hover:text-watermelon"
                  aria-label={t("remove")}
                  title={t("remove")}
                >
                  <X size={14} />
                </button>
              </div>
              <p className="text-xs text-dark-slate/60">
                {t("created", { date: date(l.createdAt) })}
                {" · "}
                {l.expired ? t("expired") : t("validUntil", { date: date(l.expiresAt) })}
                {" · "}
                {t("opened", { count: l.viewCount })}
              </p>
              <p className="text-xs text-dark-slate/50">{l.sections.map((s) => t(`section.${s}`)).join(", ")}</p>
              {copied === l.id && <p className="text-xs font-semibold text-seagrass">{t("copied")}</p>}
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <form
          action={(fd) => start(async () => {
            const res = await createShareLink({
              label: String(fd.get("label") ?? ""),
              days: Number(fd.get("days")),
              showContributions: fd.get("showContributions") === "on",
              showRecommendations: fd.get("showRecommendations") === "on",
              showSkills: fd.get("showSkills") === "on",
              showThanks: fd.get("showThanks") === "on",
            });
            if ("error" in res) { setError(t(`error.${res.error}`)); return; }
            setError(null);
            setAdding(false);
          })}
          className="flex flex-col gap-2 rounded-xl bg-[#F6F6F3] p-3 text-sm"
        >
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-dark-slate/70">{t("labelLabel")}</span>
            <input name="label" required maxLength={80} autoFocus placeholder={t("labelPlaceholder")}
              className="rounded-md border border-[#E4E4DF] bg-white px-2 py-1.5 text-sm outline-none focus:border-muted-teal" />
          </label>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-xs font-semibold text-dark-slate/70">{t("sectionsLabel")}</legend>
            {SECTIONS.map((s) => (
              <label key={s} className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" name={s} defaultChecked={s !== "showThanks"} />
                {t(`section.${s}`)}
              </label>
            ))}
          </fieldset>
          <label className="flex items-center gap-2">
            <span className="text-xs font-semibold text-dark-slate/70">{t("daysLabel")}</span>
            <select name="days" defaultValue="30" className="rounded-md border border-[#E4E4DF] bg-white px-2 py-1 text-sm">
              <option value="30">{t("days", { count: 30 })}</option>
              <option value="90">{t("days", { count: 90 })}</option>
            </select>
          </label>
          <p className="text-xs text-dark-slate/50">{t("privacyNote")}</p>
          {error && <p className="text-xs text-watermelon">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className="rounded-md bg-coral px-3 py-1.5 text-xs font-semibold text-white hover:bg-watermelon disabled:opacity-50">{t("create")}</button>
            <button type="button" onClick={() => { setAdding(false); setError(null); }} className="text-xs text-dark-slate/60">{t("cancel")}</button>
          </div>
        </form>
      ) : (
        <button onClick={() => setAdding(true)} className="self-start text-sm font-semibold text-[#C2410C] hover:underline">{t("add")}</button>
      )}
    </section>
  );
}
