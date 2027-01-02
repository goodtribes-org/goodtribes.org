"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { listUrl, type ListParams } from "@/lib/listUrl";

// The search box under the boxes on Upptäck and Förverkliga. The other
// choices are kept. Give it a key with the search, so clearing empties it.
export default function SearchBox({ base, params, label }: { base: string; params: ListParams; label: string }) {
  const t = useTranslations("Realize");
  const router = useRouter();
  const [q, setQ] = useState(params.q ?? "");
  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); router.push(listUrl(base, params, { visa: undefined, q: q.trim() || undefined }), { scroll: false }); }} className="flex h-12 min-w-0 flex-1 basis-0 items-center rounded-full border border-[#C9CEC9] bg-white pl-5 pr-1 focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-navy md:max-w-[420px] md:basis-[260px]">
      <input type="search" enterKeyHint="search" aria-label={label} placeholder={label} value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1 bg-transparent text-base text-[#1B1F1D] placeholder:text-[#5B625E] focus:outline-none" />
      <button type="submit" aria-label={t("searchButton")} className="grid size-10 shrink-0 place-items-center rounded-full text-[#4A514D] hover:bg-[#EDF0EC] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-navy"><Search className="h-5 w-5" aria-hidden /></button>
    </form>
  );
}
