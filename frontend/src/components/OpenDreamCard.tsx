import { Link } from "@/i18n/navigation";
import { SdgIcon } from "@/components/SdgIcon";
import { toProxyUrl } from "@/lib/storageUrl";
import type { OpenDreamCardData } from "@/lib/openDreams";

// An open dream (#619) on Idéflödet and a challenge's page: a project in the
// Dröm phase anyone may help with. Opens the project's public page, where
// someone can offer to take it on.
export default function OpenDreamCard({
  dream,
  labels,
}: {
  dream: OpenDreamCardData;
  labels: { badge: string; byAuthor: (name: string) => string; unknownAuthor: string; interested: (count: number) => string; noDescription: string };
}) {
  return (
    <Link
      href={`/projects/${dream.slug}`}
      className="flex flex-col overflow-hidden rounded-lg border border-seagrass/40 bg-white transition-shadow hover:shadow-md"
    >
      <div className="relative aspect-[4/3] w-full">
        {dream.imageUrl ? (
          <img src={toProxyUrl(dream.imageUrl)} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-seagrass/15 to-dry-sage/40 p-4">
            <p className="line-clamp-3 text-center text-xs font-semibold leading-tight text-dark-slate/70">{dream.title}</p>
          </div>
        )}
        {dream.openForHelpAt && (
        <span className="absolute left-2 top-2 rounded-full bg-seagrass px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
          {labels.badge}
        </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <p className="mb-0.5 text-sm font-bold leading-tight text-dark-slate">{dream.title}</p>
        <p className="mb-2 text-xs text-dark-slate/50">{labels.byAuthor(dream.owner.name ?? labels.unknownAuthor)}</p>
        <p className="mb-2 line-clamp-3 flex-1 text-xs leading-snug text-dark-slate/70">{dream.summary || labels.noDescription}</p>
        {dream.sdgGoals.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-1">
            {dream.sdgGoals.slice(0, 7).map((n) => (
              <SdgIcon key={n} n={n} size={20} />
            ))}
          </div>
        )}
        {dream.abandonedAt && dream._count.ownershipInterests > 0 && (
          <p className="mt-auto border-t border-muted-teal/20 pt-2 text-[11px] text-dark-slate/55">{labels.interested(dream._count.ownershipInterests)}</p>
        )}
      </div>
    </Link>
  );
}
