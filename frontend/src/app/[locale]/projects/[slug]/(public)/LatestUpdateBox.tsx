import { Link } from "@/i18n/navigation";
import type { ProjectUpdateStatus } from "@prisma/client";
import ProjectUpdateStatusBadge from "@/components/ProjectUpdateStatusBadge";
import { ASIDE_HEADING } from "../pageStyle";
import { daysSince } from "@/lib/projectUpdates";

// The latest project update (#469) in the project page's right column: the
// lead's status, when, and the opening words. With none: a calm "Ingen
// uppdatering än" — no red, no ranking.
export default function LatestUpdateBox({
  slug, post, canWrite, labels,
}: {
  slug: string;
  post: { id: string; title: string; body: string; status: ProjectUpdateStatus | null; createdAt: Date } | null;
  canWrite: boolean;
  labels: { heading: string; none: string; readAll: string; write: string; status: (s: ProjectUpdateStatus) => string; ago: (days: number) => string };
}) {
  const text = post ? (post.title || post.body).replace(/\s+/g, " ").trim() : "";
  return (
    <section>
      <h2 className={ASIDE_HEADING}>{labels.heading}</h2>
      {post ? (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-dark-slate/70">
            {post.status && <ProjectUpdateStatusBadge status={post.status} label={labels.status(post.status)} />}
            <span>{labels.ago(daysSince(post.createdAt, Date.now()))}</span>
          </div>
          <Link href={`/projects/${slug}/updates#post-${post.id}`} className="mt-2 block text-base leading-snug text-dark-slate hover:underline">
            {text.length > 160 ? `${text.slice(0, 159)}…` : text}
          </Link>
          <Link href={`/projects/${slug}/updates`} className="mt-2 inline-flex min-h-9 items-center text-base font-semibold underline underline-offset-4">{labels.readAll}</Link>
        </>
      ) : (
        <p className="mt-1 text-base text-dark-slate/70">{labels.none}</p>
      )}
      {canWrite && (
        <Link href={`/projects/${slug}/updates/new`} className="mt-3 block rounded-xl border border-[#E4E4DF] px-3 py-1.5 text-center text-sm font-semibold text-dark-slate hover:bg-dry-sage/40">{labels.write}</Link>
      )}
    </section>
  );
}
