"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { listUrl, type ListParams } from "@/lib/listUrl";

// The search box in a list's coloured top. The other choices are kept.
export default function ListSearch({ base, params, label, submitLabel }: { base: string; params: ListParams; label: string; submitLabel: string }) {
  const router = useRouter();
  const [q, setQ] = useState(params.q ?? "");
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(listUrl(base, params, { q: q.trim() || undefined }));
      }}
      className="flex w-full max-w-[560px] items-center gap-3 rounded-full bg-white py-2 pl-6 pr-2 shadow-[0_12px_32px_-16px_rgba(0,0,0,.5)] focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-current"
    >
      <input type="search" aria-label={label} value={q} onChange={(e) => setQ(e.target.value)} placeholder={label} className="min-w-0 flex-1 bg-transparent text-lg text-[#1B1F1D] placeholder:text-[#5B625E] focus:outline-none" />
      <button type="submit" aria-label={submitLabel} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-action text-white hover:bg-action-hover">
        <Search className="h-5 w-5" aria-hidden />
      </button>
    </form>
  );
}
