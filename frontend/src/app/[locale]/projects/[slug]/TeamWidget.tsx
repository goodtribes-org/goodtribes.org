import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { toProxyUrl } from "@/lib/storageUrl";
import type { useTranslations } from "next-intl";

export type TeamPerson = { id: string; name: string; image: string | null };

// Teamet on the visitor's page (#818). It replaced "Mest aktiva medlemmar",
// a ranking by Tribe Tokens: people are shown in the order they joined, with
// no place or points, and only those who show their profile.
export default function TeamWidget({
  people,
  count,
  slug,
  t,
}: {
  people: TeamPerson[];
  count: number;
  slug: string;
  t: ReturnType<typeof useTranslations>;
}) {
  if (count === 0) return null;

  return (
    <section className="bg-white border border-muted-teal/30 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-dark-slate">{t("teamHeading")}</h2>
        <Link href={`/projects/${slug}/teamet`} className="text-xs text-seagrass hover:underline">
          {t("teamLink")}
        </Link>
      </div>
      <p className="text-xs text-dark-slate/60">{t("teamCount", { count })}</p>
      {people.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {people.map((p) => {
            const initials = p.name
              .split(" ")
              .map((w) => w[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();
            return (
              <li key={p.id}>
                <Link
                  href={`/members/${p.id}`}
                  className="flex items-center gap-2 rounded-full bg-dry-sage/30 py-1 pl-1 pr-3 text-sm text-dark-slate hover:bg-dry-sage/50"
                >
                  <span className="relative flex h-7 w-7 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-dry-sage text-xs font-semibold">
                    {p.image ? <Image src={toProxyUrl(p.image)} alt="" fill unoptimized className="object-cover" /> : <span aria-hidden="true">{initials}</span>}
                  </span>
                  {p.name}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
