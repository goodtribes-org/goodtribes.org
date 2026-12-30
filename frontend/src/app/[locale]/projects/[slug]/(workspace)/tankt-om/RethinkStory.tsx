import { useTranslations } from "next-intl";
import { DISPLAY } from "@/components/resan/styles";
import type { RethinkChange, RethinkHow } from "@/lib/rethinkRules";

/** We believed, we learned, we changed: the same three lines on the form, the page and the map (#1100). */
export default function RethinkStory({ believed, learned, how, changed }: { believed: string; learned: string; how: RethinkHow; changed: string[] }) {
  const t = useTranslations("Rethink");
  const rows = [[t("webelieved"), believed], [t("welearned", { how: t(`howShort.${how}`) }), learned], [t("wechanged"), changed.join(", ")]];
  return (
    <dl className="m-0 mt-5 space-y-3">
      {rows.map(([k, v]) => <div key={k}><dt className="text-[15px] font-semibold text-dark-slate/80">{k}</dt><dd className="m-0 whitespace-pre-line text-[17px] leading-relaxed text-dark-slate [overflow-wrap:anywhere]">{v}</dd></div>)}
    </dl>
  );
}

export function BeforeAfter({ changes, labels }: { changes: RethinkChange[]; labels: Record<string, string> }) {
  const t = useTranslations("Rethink");
  const col = "m-0 mt-1 whitespace-pre-line text-[16px] leading-relaxed [overflow-wrap:anywhere]";
  return (
    <div className="mt-6">
      {changes.map((c) => (
        <section key={c.field} className="border-t border-dark-slate/15 py-4">
          <h3 className={`${DISPLAY} text-[20px] leading-tight`}>{labels[c.field] ?? c.field}</h3>
          <div className="mt-2 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <div className="min-w-0"><p className="m-0 text-[14px] font-semibold text-dark-slate/80">{t("before")}</p><p className={`${col} text-dark-slate/80`}>{c.before}</p></div>
            <div className="min-w-0"><p className="m-0 text-[14px] font-semibold text-dark-slate/80">{t("now")}</p><p className={`${col} text-dark-slate`}>{c.after}</p></div>
          </div>
        </section>
      ))}
    </div>
  );
}
