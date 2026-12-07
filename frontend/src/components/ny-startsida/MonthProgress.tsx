import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import ThankButton from "@/components/ThankButton";
import { getMonthProgress } from "@/lib/monthProgress";
import { getThanksState } from "@/lib/thanks";
import { toProxyUrl } from "@/lib/storageUrl";
import { INK, MUTED, SUBTLE, SectionHeader, card, wrap } from "./Sections";

// Månadens framsteg (#537, epic #515): which phases published projects got
// through this month, with ♥ Tacka. A we-feeling without a ranking: newest
// first, no counts compared. Hidden when nothing happened yet.

export default async function MonthProgress({ locale, viewerId }: { locale: Locale; viewerId: string | null }) {
  const items = await getMonthProgress();
  if (items.length === 0) return null;
  const [t, tPhase, thanks] = await Promise.all([
    getTranslations({ locale, namespace: "NewHomePage.monthProgress" }),
    getTranslations({ locale, namespace: "ProjectPhase" }),
    getThanksState(items.map((i) => ({ targetType: "phaseGate", targetId: i.gateId })), viewerId),
  ]);
  const month = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "Europe/Stockholm" }).format(new Date());
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "Europe/Stockholm" });

  return (
    <section className={`${wrap} flex flex-col gap-6 pt-[48px]`}>
      <SectionHeader eyebrow={t("eyebrow")} heading={t("heading", { month })} intro={t("intro")} />
      <div className={`${card} p-2 sm:p-3`}>
        <ul className="m-0 grid list-none gap-1 p-0 md:grid-cols-2">
          {items.map((i) => {
            const key = `phaseGate:${i.gateId}`;
            return (
              <li key={i.gateId} className="flex items-center gap-3 rounded-2xl px-4 py-3 hover:bg-[#F6F6F3]">
                {i.project.image ? (
                  <img src={toProxyUrl(i.project.image)} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E7F3E8] text-lg text-[#2E7D4F]">✓</span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-[15px] leading-snug" style={{ color: INK }}>
                    <Link href={`/${locale}/projects/${i.project.slug}`} className="font-semibold hover:underline">{i.project.title}</Link>{" "}
                    <span style={{ color: MUTED }}>{t("passed", { phase: tPhase(i.phase) })}</span>
                  </p>
                  <p className="m-0 mt-0.5 text-xs" style={{ color: SUBTLE }}>{day.format(i.date)}</p>
                </div>
                <ThankButton
                  targetType="phaseGate"
                  targetId={i.gateId}
                  initialCount={thanks.counts.get(key) ?? 0}
                  initialThanked={thanks.thanked.has(key)}
                  isLoggedIn={!!viewerId}
                  isOwn={!!viewerId && i.deciderId === viewerId}
                />
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
