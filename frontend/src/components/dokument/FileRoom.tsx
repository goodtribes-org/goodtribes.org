"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight, Download, FileText, ImageIcon, Plus, X } from "lucide-react";
import { formatSize, useUpload, type ResourceFile } from "@/components/ResourceLibrary";
import { useWideAsideSlot } from "@/components/workspace/WorkspaceAside";
import { pageAsideMounted } from "@/components/workspace/columns";
import { DISPLAY, LEAD, LIGHT, MAIN, TITLE } from "@/components/resan/styles";

// The team's files (#1073): the one chosen is seen beside the list, or under
// its row. Pictures and pdf are shown as they are; anything else is fetched.
export default function FileRoom({ projectId, files }: { projectId: string; files: ResourceFile[] }) {
  const t = useTranslations("OnePlace.docs");
  const tRes = useTranslations("ResourceLibrary");
  const locale = useLocale();
  const { inputRef, uploading, error, handleChange } = useUpload({ projectId });
  const [open, setOpen] = useState<string | null>(null);
  const slot = useWideAsideSlot();
  const file = files.find((f) => f.id === open);
  const beside = !!file && !!slot;
  useEffect(() => (beside ? pageAsideMounted() : undefined), [beside]);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { if (open && beside) panel.current?.focus(); }, [open, beside]);
  const close = () => {
    document.getElementById(`fil-${open}`)?.focus();
    setOpen(null);
  };
  const day = (d: string) => new Date(d).toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" });
  const preview = (f: ResourceFile) => {
    const href = `/api/files/${f.key}`;
    return (
      <div className="mt-3">
        {f.mimeType.startsWith("image/")
          ? <img src={href} alt={f.name} className="block max-h-[70vh] w-auto max-w-full rounded-xl" />
          : f.mimeType === "application/pdf"
            ? <iframe src={href} title={f.name} className="block h-[70vh] w-full rounded-xl border border-dark-slate/15 bg-white" />
            : <p className="m-0 text-[16px] text-dark-slate/85">{t("noPreview")}</p>}
        <p className="m-0 mt-4"><a href={href} download={f.name} className={LIGHT}><Download aria-hidden className="h-[18px] w-[18px]" />{tRes("download")}</a></p>
      </div>
    );
  };
  return (
    <div className="pb-4 pt-3 sm:px-2 sm:pt-5">
      <header className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-0 flex-[1_1_320px]"><h1 className={TITLE}>{t("files")}</h1><p className={LEAD}>{t("filesWhat")}</p></div>
        <input ref={inputRef} type="file" className="hidden" onChange={handleChange} aria-hidden tabIndex={-1} />
        <button type="button" disabled={uploading} onClick={() => inputRef.current?.click()} className={`${MAIN} disabled:opacity-60`}><Plus aria-hidden className="h-5 w-5" />{uploading ? tRes("uploading") : tRes("uploadFile")}</button>
      </header>
      {error && <p role="alert" className="mt-3 text-[16px] font-semibold text-[#A12B1B]">{error}</p>}
      {files.length === 0 ? <p className="mt-6 text-[17px] text-dark-slate/85">{t("noFiles")}</p> : (
        <ul className="m-0 mt-6 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
          {files.map((f) => {
            const Icon = f.mimeType.startsWith("image/") ? ImageIcon : FileText;
            return (
              <li key={f.id}>
                <button id={`fil-${f.id}`} type="button" aria-expanded={open === f.id} onClick={() => setOpen(open === f.id ? null : f.id)} className={`flex w-full items-center gap-4 rounded-lg px-1 py-4 text-left sm:px-2 ${open === f.id ? "bg-[var(--t)]" : "hover:bg-dark-slate/[.03]"}`}>
                  <Icon aria-hidden className="h-6 w-6 shrink-0 text-[var(--c)]" />
                  <span className="min-w-0 flex-1"><span className="block text-[17px] font-semibold leading-snug text-dark-slate [overflow-wrap:anywhere]">{f.name}</span><span className="block text-[15px] text-dark-slate/80">{day(f.createdAt)}, {formatSize(f.size)}</span></span>
                  <ChevronRight aria-hidden className={`h-5 w-5 shrink-0 text-[var(--c)] ${open === f.id && !beside ? "rotate-90" : ""}`} />
                </button>
                {open === f.id && !beside && <div className="px-1 pb-6 sm:px-2">{preview(f)}</div>}
              </li>
            );
          })}
        </ul>
      )}
      {file && slot && createPortal(
        <section ref={panel} tabIndex={-1} aria-label={file.name} onKeyDown={(e) => { if (e.key === "Escape") close(); }} className="outline-none">
          <div className="flex items-start gap-3">
            <h2 className={`${DISPLAY} min-w-0 flex-1 text-[23px] leading-tight [overflow-wrap:anywhere]`}>{file.name}</h2>
            <button type="button" onClick={close} aria-label={t("close")} className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-dark-slate/75 hover:bg-[var(--t)]"><X aria-hidden className="h-5 w-5" /></button>
          </div>
          {preview(file)}
        </section>,
        slot,
      )}
    </div>
  );
}
