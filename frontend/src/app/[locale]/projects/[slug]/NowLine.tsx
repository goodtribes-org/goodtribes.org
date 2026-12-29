import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { loadProjectNow } from "@/lib/projectNow";
import { DISPLAY } from "./pageStyle";

// The one line that is mine (#1073): on the first page under the project's
// top (plain, on the page itself), and first in the overview on the other pages.
export default async function NowLine({ slug, userId, small = false, plain = false }: { slug: string; userId: string | null; small?: boolean; plain?: boolean }) {
  const [now, t, tTime] = await Promise.all([loadProjectNow(slug, userId), getTranslations("OnePlace.now"), getTranslations("FirstTasks")]);
  const base = `/projects/${slug}`;
  const show = (() => {
    switch (now.kind) {
      case "review": return { top: t("reviewTop"), text: t("review", { name: now.by ?? t("someone"), title: now.card.title }), cta: t("reviewCta"), href: `${base}/tasks?card=${now.card.id}` };
      case "waiting": return { top: t("waitingTop"), text: t("waiting", { count: now.count }), cta: t("waitingCta"), href: `${base}/inkorg` };
      case "mine": return { top: t("mineTop"), text: now.card.title, cta: t("mineCta"), href: `${base}/tasks?card=${now.card.id}` };
      case "handedIn": return { top: t("handedInTop"), text: now.card.title, cta: t("handedInCta"), href: `${base}/tasks?card=${now.card.id}` };
      case "next": return { top: t("nextTop"), text: now.label, cta: t("nextCta"), href: now.href };
      case "free": return { top: now.time ? t("freeTopTime", { time: tTime(`time_${now.time}`) }) : t("freeTop"), text: now.card.title, cta: t("freeCta"), href: now.member ? `${base}/tasks?card=${now.card.id}` : `${base}?take=${now.card.id}` };
      case "ask": return { top: t("askTop"), text: t("ask"), cta: t("askCta"), href: `${base}/faq` };
    }
  })();
  return (
    <section aria-label={t("label")} className={`flex flex-wrap items-center gap-x-5 gap-y-3 ${plain ? "border-y border-dark-slate/15 py-5" : `rounded-[22px] bg-[var(--t)] ${small ? "p-4" : "px-5 py-4 sm:px-7"}`}`}>
      <p className="min-w-0 flex-[1_1_220px] text-[15px] leading-snug text-dark-slate/80">
        {show.top}
        <span className={`${DISPLAY} mt-0.5 block text-dark-slate [overflow-wrap:anywhere] ${small ? "text-[18px]" : "text-[21px]"} font-semibold leading-tight`}>{show.text}</span>
      </p>
      <Link href={show.href} className={`inline-flex min-h-12 items-center justify-center rounded-2xl bg-[var(--c)] px-6 text-base font-semibold text-white hover:brightness-90 ${small ? "w-full" : "max-sm:w-full"}`}>{show.cta}</Link>
    </section>
  );
}
