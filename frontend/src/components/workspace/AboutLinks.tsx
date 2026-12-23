"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Info } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { railItemClass, railSectionClass, type RailMode } from "@/components/workspace/rail";
import RailChevron from "@/components/workspace/RailChevron";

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
  // "Så fungerar det" is in the site menu (☰).
  const links = [
    { href: "/suggestions", label: t("suggestions") },
    { href: "/about", label: t("about") },
    { href: "/privacy", label: t("privacy") },
    { href: "/terms", label: t("terms") },
  ];
  // In the icon column the links open in a box beside it, without the indent.
  const linkClass = rail === "icon" ? `${railItemClass("full")} !pl-3` : railItemClass("full");
  return (
    <div
      className="mt-2"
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
        className={railSectionClass(rail)}
      >
        <Info aria-hidden className="h-4 w-4 shrink-0" />
        <span className={rail === "icon" ? "sr-only" : "min-w-0 flex-1 leading-tight"}>{tRail("aboutAndContact")}</span>
        {rail === "full" && <RailChevron open={open} />}
      </button>
      {open && (
        <ul id="rail-about-links" className={rail === "icon" ? "fixed bottom-4 left-16 z-50 w-52 space-y-0.5 rounded-xl border border-[#D5DFE6] bg-white p-2 text-sm shadow-lg" : "mb-1"}>
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className={linkClass}>
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <a href="mailto:info@goodtribes.org" className={linkClass}>
              {t("contact")}
            </a>
          </li>
        </ul>
      )}
    </div>
  );
}
