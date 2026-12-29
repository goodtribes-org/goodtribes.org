import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { DISPLAY } from "./styles";
import type { TimelineEvent } from "@/lib/timelineRules";

/** The last things that happened, under the map (#1073). The timeline has the rest. */
export default async function Latest({ slug, events }: { slug: string; events: TimelineEvent[] }) {
  const [t, tKind, locale] = await Promise.all([getTranslations("OnePlace.journey"), getTranslations("TimelineWeeks"), getLocale()]);
  const last = events.filter((e) => e.at).sort((a, b) => b.at!.localeCompare(a.at!)).slice(0, 6);
  if (last.length === 0) return null;
  const base = `/projects/${slug}`;
  const day = new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  const hrefOf = (e: TimelineEvent) => (e.target ? `${base}/tidslinje?${"decisionId" in e.target ? `beslut=${e.target.decisionId}` : `grind=${e.target.gateDecisionId}`}` : e.href);
  return (
    <section className="mt-12">
      <h2 className={`${DISPLAY} text-[26px] leading-tight`}>{t("latest")}</h2>
      <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
        {last.map((e) => {
          const href = hrefOf(e);
          return (
            <li key={e.id} className="grid gap-x-5 py-3 sm:grid-cols-[180px_1fr]">
              <span className="text-[14.5px] leading-6 text-dark-slate/80">{day.format(new Date(`${e.day}T00:00:00Z`))} · {tKind(`kind.${e.kind}`)}</span>
              {href ? <Link href={href} className="text-[16px] font-semibold leading-6 text-dark-slate hover:underline">{e.title}</Link> : <span className="text-[16px] font-semibold leading-6 text-dark-slate">{e.title}</span>}
            </li>
          );
        })}
      </ul>
      <p className="m-0 flex flex-wrap gap-x-6">
        {(["tidslinje", "activity"] as const).map((p) => <Link key={p} href={`${base}/${p}`} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-[var(--c)] underline underline-offset-4">{t(p === "tidslinje" ? "toTimeline" : "toFeed")}</Link>)}
      </p>
    </section>
  );
}
