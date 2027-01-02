"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SlidersHorizontal } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { listUrl, type ListParams } from "@/lib/listUrl";
import SearchBox from "./SearchBox";
import { CONTROL } from "./styles";

export type Choice = { key: string; label: string; options: { value: string; label: string }[] };

// Search, choices and order for a list (#1117). Everything stands in the
// address, so a chosen list can be shared and the back button works. On a
// phone the choices are behind one button, so the list itself is seen early.
export default function Choices({ base, params, keep = {}, search, choices, sort, count }: {
  base: string;
  params: ListParams;
  /** What "Rensa val" doesn't clear: which of the lists one is in. */
  keep?: ListParams;
  search: string;
  choices: Choice[];
  /** The first option is the order one gets without choosing. */
  sort: Choice;
  count: string;
}) {
  const t = useTranslations("Realize");
  const router = useRouter();
  const chosen = choices.filter((c) => params[c.key]).length;
  const [open, setOpen] = useState(false);
  const go = (change: ListParams) => router.push(listUrl(base, params, { visa: undefined, ...change }), { scroll: false });
  const active = Object.entries(params).some(([k, v]) => v && k !== sort.key && k !== "visa" && !(k in keep));

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-2.5">
        <SearchBox key={params.q ?? ""} base={base} params={params} label={search} />
        {choices.length > 0 && (
          <button type="button" aria-expanded={open} aria-controls="list-choices" onClick={() => setOpen(!open)} className={`${CONTROL} !h-12 inline-flex items-center gap-2 whitespace-nowrap font-semibold md:hidden`}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden />{chosen ? t("chooseCount", { count: chosen }) : t("choose")}
          </button>
        )}
        <div id="list-choices" className={`${open ? "flex" : "hidden"} w-full flex-col gap-2.5 md:flex md:w-auto md:flex-row md:flex-wrap`}>
          {choices.map((c) => (
            <select key={c.key} aria-label={c.label} value={params[c.key] ?? ""} onChange={(e) => go({ [c.key]: e.target.value || undefined })} className={`${CONTROL} !h-12 ${params[c.key] ? "!border-[#B84300] !bg-[#FFF1E5] font-semibold" : ""}`}>
              <option value="">{c.label}</option>
              {c.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ))}
        </div>
      </div>
      <div className="mb-4 mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
        <p role="status" className="m-0 text-base font-bold">{count}</p>
        {active && <Link href={listUrl(base, { ...keep, [sort.key]: params[sort.key] })} scroll={false} className="inline-flex min-h-11 items-center font-semibold text-[#9A3300] underline underline-offset-4">{t("clear")}</Link>}
        <label className="ml-auto flex min-w-0 items-center gap-1.5 text-base text-[#4A514D]">
          <span className="shrink-0">{t("showFirst")}</span>
          <select value={params[sort.key] ?? sort.options[0].value} onChange={(e) => go({ [sort.key]: e.target.value === sort.options[0].value ? undefined : e.target.value })} className="h-11 min-w-0 rounded-lg bg-transparent font-semibold text-[#1B1F1D] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-navy">
            {sort.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      </div>
    </>
  );
}
