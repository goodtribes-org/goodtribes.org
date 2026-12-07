import { getTranslations } from "next-intl/server";
import type { Badge } from "@/lib/badgeRules";

// Märken på profilen (#536): what someone has done, as plain sentences. No
// locked badges, no levels, no ranking.

const ICON: Record<Badge["kind"], string> = { phase: "✓", othersTasks: "🤝", thanks: "♥" };

export default async function ProfileBadges({ badges, heading }: { badges: Badge[]; heading?: boolean }) {
  if (badges.length === 0) return null;
  const t = await getTranslations("ProfileBadges");
  const tPhase = await getTranslations("ProjectPhase");
  const text = (b: Badge) =>
    b.kind === "phase"
      ? t("phase", { phase: tPhase(b.phase), count: b.projects })
      : b.kind === "othersTasks"
        ? t("othersTasks", { count: b.count })
        : t("thanks", { count: b.count });
  return (
    <section className="mb-8" aria-label={t("heading")}>
      {heading !== false && <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-dark-slate/60">{t("heading")}</h2>}
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {badges.map((b) => (
          <li key={b.kind === "phase" ? `phase-${b.phase}` : b.kind} className="flex items-center gap-1.5 rounded-full border border-[#E4E4DF] bg-white px-3 py-1 text-sm text-dark-slate">
            <span aria-hidden className="text-seagrass">{ICON[b.kind]}</span>
            {text(b)}
          </li>
        ))}
      </ul>
    </section>
  );
}
