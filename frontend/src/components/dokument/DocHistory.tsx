"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";

export type DocVersion = { id: string; createdAt: Date; savedBy: { name: string | null } | null } & Record<string, unknown>;

// What a document said before (#1073): a list, and the version chosen to read
// beside the one that holds now.
export default function DocHistory({ load, fields }: { load: () => Promise<DocVersion[]>; fields: { key: string; label: string }[] }) {
  const t = useTranslations("OnePlace.docs");
  const locale = useLocale();
  const [versions, setVersions] = useState<DocVersion[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  // Where focus goes when the list is back.
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    load().then((v) => on && setVersions(v), () => on && setFailed(true));
    return () => { on = false; };
    // Asked for once, when the panel opens.
    // eslint-disable-next-line
  }, []);
  const at = (d: Date) => new Date(d).toLocaleString(locale === "sv" ? "sv-SE" : "en-GB", { timeZone: "Europe/Stockholm", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const by = (v: DocVersion) => v.savedBy?.name ?? t("someone");
  if (failed) return <p role="alert" className="mt-3 text-[16px] text-[#A12B1B]">{t("failed")}</p>;
  if (!versions) return <p className="mt-3 text-[16px] text-dark-slate/80">{t("loading")}</p>;
  if (versions.length === 0) return <p className="mt-3 text-[16px] text-dark-slate/80">{t("noVersions")}</p>;
  const version = versions.find((v) => v.id === chosen);
  if (version) {
    const filled = fields.filter((f) => typeof version[f.key] === "string" && (version[f.key] as string).trim());
    return (
      <div className="mt-2">
        <button type="button" autoFocus onClick={() => { setLast(version.id); setChosen(null); }} className="inline-flex min-h-11 items-center gap-1 text-[16px] font-semibold text-[var(--c)]"><ChevronLeft aria-hidden className="h-5 w-5" />{t("allVersions")}</button>
        <p className="m-0 text-[16px] text-dark-slate/85">{t("savedBy", { date: at(version.createdAt), name: by(version) })}</p>
        <dl className="m-0 mt-4 grid gap-4">
          {filled.map((f) => <div key={f.key}><dt className="text-[16px] font-semibold text-dark-slate">{f.label}</dt><dd className="m-0 mt-0.5 whitespace-pre-wrap text-[16px] leading-relaxed text-dark-slate/90 [overflow-wrap:anywhere]">{version[f.key] as string}</dd></div>)}
        </dl>
        {filled.length === 0 && <p className="mt-3 text-[16px] text-dark-slate/80">{t("emptyVersion")}</p>}
      </div>
    );
  }
  return (
    <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
      {versions.map((v) => (
        <li key={v.id}>
          <button type="button" autoFocus={v.id === last} onClick={() => setChosen(v.id)} className="flex min-h-14 w-full items-center gap-3 rounded-lg py-2 text-left hover:bg-dark-slate/[.03]">
            <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold text-dark-slate">{at(v.createdAt)}</span><span className="block text-[15px] text-dark-slate/80">{by(v)}</span></span>
            <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-[var(--c)]" />
          </button>
        </li>
      ))}
    </ul>
  );
}
