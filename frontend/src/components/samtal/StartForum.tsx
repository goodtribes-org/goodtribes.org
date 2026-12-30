"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { PenLine } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { openForum } from "@/app/[locale]/messages/actions";
import { MAIN } from "@/components/uppgifter/TaskRoomBar";

/** The way in where a project has no general room yet (#1073): it is made when someone wants to write. */
export default function StartForum({ slug }: { slug: string }) {
  const t = useTranslations("Forum");
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  return (
    <>
      <button type="button" disabled={busy} className={MAIN} onClick={() => start(async () => {
        const done = await openForum(slug).catch(() => ({ error: true as const }));
        if ("error" in done) { setFailed(true); return; }
        router.push(`/projects/${slug}/samtal?nytt=1`);
        router.refresh();
      })}><PenLine className="h-5 w-5" aria-hidden />{t("writeToAll")}</button>
      {failed && <span role="alert" className="ml-3 text-[16px] font-semibold text-[#A12B1B]">{t("failed")}</span>}
    </>
  );
}
