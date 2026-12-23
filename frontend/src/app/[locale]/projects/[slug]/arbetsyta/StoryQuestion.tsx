"use client";

import { useTransition } from "react";
import NextImage from "next/image";
import { useTranslations } from "next-intl";
import type { StoryPartKind } from "@prisma/client";
import { ArrowRight } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { AGENT_LOOKS } from "@/lib/agentLooks";
import { DISPLAY } from "../pageStyle";
import { pauseStoryQuestion } from "../beratta/actions";

// Something has happened, so there is something to tell (#968): one question,
// at most once a week. "Inte nu" leaves the whole team alone for a week.
export default function StoryQuestion({ slug, kind }: { slug: string; kind: StoryPartKind }) {
  const t = useTranslations("ProjectStory");
  const router = useRouter();
  const [busy, start] = useTransition();
  const { figure } = AGENT_LOOKS.coach;
  return (
    <section aria-labelledby="story-question" className="flex flex-col gap-4 rounded-2xl border border-[#D5DDD8] bg-white p-5 sm:flex-row sm:items-center">
      {figure && <NextImage src={figure.src} alt="" width={figure.width} height={figure.height} unoptimized className="h-auto w-[104px] shrink-0" />}
      <div className="min-w-0">
        <p className="m-0 text-[15px] text-dark-slate/80">{t(`q.${kind}.because`)}</p>
        <h2 id="story-question" className={`${DISPLAY} m-0 mt-0.5 text-balance text-xl font-bold leading-tight text-dark-slate`}>{t(`q.${kind}.question`)}</h2>
        <p className="m-0 mt-1 text-[15px] text-dark-slate/80">{t("askText")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href={`/projects/${slug}/beratta?fraga=${kind}`} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-seagrass px-5 text-[15px] font-semibold text-white hover:bg-seagrass/90">{t("tell")} <ArrowRight className="h-4 w-4" aria-hidden /></Link>
          <button type="button" disabled={busy} onClick={() => start(async () => { await pauseStoryQuestion(slug).catch(() => null); router.refresh(); })} className="inline-flex min-h-11 items-center rounded-full border border-[#C9D3CD] bg-white px-5 text-[15px] font-semibold text-dark-slate hover:border-seagrass disabled:opacity-50">{t("notNow")}</button>
        </div>
      </div>
    </section>
  );
}
