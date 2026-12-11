"use client";

import { useTranslations } from "next-intl";
import FirstTaskPrompt from "./FirstTaskPrompt";

// Help from others is the founder's choice (Niklas, 2026-12-11): the
// first-task prompt (#284) waits folded under a question instead of asking
// first. A project can be driven alone, with others or with AI.
export default function OptionalHelp(props: { projectId: string; slug: string; published: boolean; aiAvailable: boolean }) {
  const t = useTranslations("OptionalHelp");
  return (
    <details className="group rounded-xl border border-dark-slate/10 bg-white">
      <summary className="cursor-pointer list-none px-4 py-3 text-sm text-dark-slate/75 marker:hidden hover:text-dark-slate">
        <span className="font-medium text-dark-slate">{t("summary")}</span>{" "}
        <span className="text-dark-slate/60">{t("choice")}</span>
        <span aria-hidden className="ml-1 inline-block transition-transform group-open:rotate-90">›</span>
      </summary>
      <div className="px-3 pb-3">
        <FirstTaskPrompt {...props} />
      </div>
    </details>
  );
}
