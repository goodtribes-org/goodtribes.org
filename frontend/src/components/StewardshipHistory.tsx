import { getTranslations } from "next-intl/server";
import { getStewardshipHistory } from "@/lib/stewardship";

// Steg 17 (#565): who passed the project on, took it away, restored it or
// marked it abandoned, and why. Shown to members under the timeline and to
// site admins on the project's admin page. Renders nothing without events.
export default async function StewardshipHistory({ projectId, locale }: { projectId: string; locale: string }) {
  const [events, t] = await Promise.all([getStewardshipHistory(projectId), getTranslations({ locale, namespace: "Stewardship" })]);
  if (events.length === 0) return null;
  const someone = t("someone");
  const fmt = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "sv-SE", { dateStyle: "medium" });

  return (
    <section className="mt-10 border-t border-muted-teal/20 pt-6">
      <h2 className="text-sm font-semibold text-dark-slate mb-3">{t("heading")}</h2>
      <ul className="space-y-2">
        {events.map((e) => (
          <li key={e.id} className="text-sm text-dark-slate/80">
            <span className="text-xs text-dark-slate/50 mr-2">{fmt.format(e.at)}</span>
            {t(`kind.${e.kind}`, { actor: e.actor ?? someone, from: e.from ?? someone, to: e.to ?? someone })}
            {e.byAdmin && <span className="ml-1 text-xs text-dark-slate/50">{t("byAdmin")}</span>}
            {e.reason && <span className="block text-xs text-dark-slate/60">{t("reason", { reason: e.reason })}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
