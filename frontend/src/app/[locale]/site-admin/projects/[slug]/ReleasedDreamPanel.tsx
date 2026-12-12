import { getTranslations } from "next-intl/server";

// A released dream (#618) and where its handover stands (#667): the founder
// asks first, then the token holders are asked in turn, then the first who
// asked to take it over gets it. Site admin only watches here; passing it on
// by hand, with a reason, is the owner panel below.
export default async function ReleasedDreamPanel({
  since,
  status,
  interested,
}: {
  since: string;
  status: { open: { name: string | null; askedBy: "FOUNDER" | "TOKENS"; until: string } | null; founderUntil: string | null; waitingForInterest: boolean };
  interested: { userId: string; name: string | null; message: string | null; at: string }[];
}) {
  const t = await getTranslations("ReleaseDream");
  return (
    <section className="mb-6 rounded-xl border border-amber-300 bg-amber-50/60 p-4 text-sm text-dark-slate/80">
      <p className="font-semibold text-dark-slate">{t("adminHeading")}</p>
      <p className="mt-1">{t("releasedBody", { since })}</p>
      <p className="mt-1 text-xs text-dark-slate/60">
        {status.open
          ? t(status.open.askedBy === "FOUNDER" ? "adminOpenFounder" : "statusOpenTokens", { name: status.open.name ?? t("someone"), until: status.open.until })
          : status.founderUntil
            ? t("adminFounder", { until: status.founderUntil })
            : status.waitingForInterest
              ? t("statusWaiting")
              : t("statusNext")}
      </p>
      {interested.length === 0 ? (
        <p className="mt-2 text-xs text-dark-slate/60">{t("interested", { count: 0 })}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {interested.map((i) => (
            <li key={i.userId} className="rounded-lg border border-amber-200 bg-white px-3 py-2">
              <span className="block font-medium text-dark-slate">{i.name ?? t("someone")} <span className="text-xs font-normal text-dark-slate/50">· {i.at}</span></span>
              {i.message && <span className="block text-xs text-dark-slate/60">{i.message}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
