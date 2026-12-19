import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";
import { toProxyUrl } from "@/lib/storageUrl";

type LeaderboardEntry = {
  id: string;
  name: string;
  image: string | null;
  showProfile: boolean;
  tokens: number;
};

export default async function LeaderboardWidget({ entries }: { entries: LeaderboardEntry[] }) {
  const t = await getTranslations("LeaderboardWidget");
  return (
    <section className="bg-white border border-muted-teal/30 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-dark-slate">{t("heading")}</h2>
        <Link href="/members" className="text-xs text-seagrass hover:underline">
          {t("allMembersLink")}
        </Link>
      </div>

      {entries.length === 0 ? (
        <p className="text-dark-slate/40 text-xs text-center py-4">{t("emptyState")}</p>
      ) : (
        <ol className="space-y-2">
          {entries.map((entry, i) => {
            const initials = entry.name
              .split(" ")
              .map((w) => w[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();

            const row = (
              <div className="flex items-center gap-3">
                <span className="w-5 text-center text-xs font-bold text-dark-slate/40">{i + 1}</span>
                <div className="w-8 h-8 rounded-full bg-dry-sage flex-shrink-0 flex items-center justify-center text-xs font-semibold text-dark-slate overflow-hidden">
                  {entry.image ? (
                    <img src={toProxyUrl(entry.image)} alt={entry.name} className="w-8 h-8 rounded-full object-cover" />
                  ) : (
                    initials
                  )}
                </div>
                <span className="flex-1 min-w-0 text-sm text-dark-slate truncate">{entry.name}</span>
                <span className="text-xs font-semibold text-coral">{t("pointsSuffix", { tokens: Math.round(entry.tokens) })}</span>
              </div>
            );

            return (
              <li key={entry.id}>
                {entry.showProfile ? (
                  <Link
                    href={`/members/${entry.id}`}
                    className="block hover:bg-dry-sage/20 rounded-lg px-1.5 py-1 -mx-1.5 transition-colors"
                  >
                    {row}
                  </Link>
                ) : (
                  <div className="px-1.5 py-1 -mx-1.5">{row}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
