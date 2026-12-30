"use client";

import { Globe } from "lucide-react";
import { useTranslations } from "next-intl";
import { useProjectOpen } from "@/components/workspace/WorkspaceMode";
import { isOpenWork } from "@/lib/openWorkRules";

/**
 * Who reads what is about to be written, by the box it is written in (#1073).
 * since: the talk or decision it belongs to; one from before the work was in
 * the open stays with the team. always: open whenever the project is, as
 * comments on tasks have been all along.
 */
export default function OpenNote({ since, always = false, className = "" }: { since?: string | null; always?: boolean; className?: string }) {
  const t = useTranslations("OnePlace.open");
  const publishedAt = useProjectOpen();
  if (publishedAt === undefined) return null;
  const open = publishedAt !== null && (always || (isOpenWork(new Date()) && (!since || (isOpenWork(since) && since >= publishedAt))));
  if (!open && !(always && publishedAt === null)) return null;
  return (
    <p data-open-note className={`m-0 flex items-start gap-1.5 text-[15px] text-dark-slate/85 ${className}`}>
      <Globe aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />{t(open ? "all" : "later")}
    </p>
  );
}
