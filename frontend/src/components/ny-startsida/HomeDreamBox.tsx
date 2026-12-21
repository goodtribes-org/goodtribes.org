"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { Pencil, ArrowRight } from "lucide-react";

// The start page's one-line dream box (Niklas's sketch, 2026-12-20): the
// dream, then straight into Drömguiden with the answer kept under the key it
// already keeps across the login round trip (gt:dream-guide, never the URL),
// marked fromHome (no "welcome back") and partial: the guide opens on its
// first open question and asks the rest itself.
export default function HomeDreamBox({ placeholder, label }: { placeholder: string; label: string }) {
  const router = useRouter();
  const [dream, setDream] = useState("");
  function go(e: React.FormEvent) {
    e.preventDefault();
    try {
      localStorage.setItem("gt:dream-guide", JSON.stringify({ answers: dream.trim() ? { dream: dream.trim() } : {}, withAi: true, fromHome: true, partial: true, at: Date.now() }));
    } catch {}
    router.push("/projects/new");
  }
  return (
    <form onSubmit={go} className="flex items-center gap-3 rounded-full border border-[#E4E4DF] bg-white py-2 pl-5 pr-2 shadow-[0_6px_24px_rgba(27,31,29,0.12)] focus-within:border-[#2E8B57]">
      <Pencil className="h-5 w-5 shrink-0 text-[#4A514D]" aria-hidden />
      <label className="sr-only" htmlFor="home-dream">{label}</label>
      <input
        id="home-dream"
        value={dream}
        onChange={(e) => setDream(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent py-2 text-lg text-[#1B1F1D] placeholder:text-[#5B6460] focus:outline-none"
      />
      <button type="submit" aria-label={label} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2E8B57] text-white hover:bg-[#237047]">
        <ArrowRight className="h-5 w-5" aria-hidden />
      </button>
    </form>
  );
}
