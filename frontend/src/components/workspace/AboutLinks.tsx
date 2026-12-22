"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, Info } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { railRowClass, type RailMode } from "@/components/workspace/rail";

// "Om och kontakt" at the bottom of the workspace's left column (#840,
// Codex's answer H, Niklas "Gör som codex föreslår"): the footer's
// organisation links, since the footer isn't shown beside the three
// columns. Same targets and words as the footer. Escape folds it and puts
// focus back on the row.
export default function AboutLinks({ rail = "full" }: { rail?: RailMode }) {
  const t = useTranslations("Footer");
  const tRail = useTranslations("WorkspaceRail");
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const tNav = useTranslations("Nav");
  // Help without starting a conversation with the coach (Codex, #840).
  const links = [
    { href: "/how-it-works", label: tNav("howItWorks") },
    { href: "/suggestions", label: t("suggestions") },
    { href: "/about", label: t("about") },
    { href: "/privacy", label: t("privacy") },
    { href: "/terms", label: t("terms") },
  ];
  return (
    <div
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.preventDefault();
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="rail-about-links"
        title={rail === "icon" ? tRail("aboutAndContact") : undefined}
        className={`${railRowClass(rail)} ${rail === "icon" ? "" : "!gap-2 !pr-1"}`}
      >
        <Info aria-hidden className="h-[18px] w-[18px] shrink-0" strokeWidth={2} />
        <span className={rail === "icon" ? "sr-only" : "min-w-0 flex-1 leading-tight"}>{tRail("aboutAndContact")}</span>
        <ChevronDown aria-hidden className={`${rail === "icon" ? "hidden" : ""} ml-auto h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={2} />
      </button>
      {open && (
        <ul id="rail-about-links" className={rail === "icon" ? "fixed bottom-4 left-16 z-50 w-52 space-y-0.5 rounded-xl border border-[#D5DFE6] bg-white p-2 text-sm shadow-lg" : "mb-1 ml-7 space-y-0.5 text-sm"}>
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="block rounded-md px-2 py-1.5 text-dark-slate/65 hover:bg-dark-slate/[0.05] hover:text-dark-slate">
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <a href="mailto:info@goodtribes.org" className="block rounded-md px-2 py-1.5 text-dark-slate/65 hover:bg-dark-slate/[0.05] hover:text-dark-slate">
              {t("contact")}
            </a>
          </li>
        </ul>
      )}
    </div>
  );
}
