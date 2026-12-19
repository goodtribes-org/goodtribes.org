import { Link } from "@/i18n/navigation";
import type { ProjectUpdateStatus } from "@prisma/client";
import ProjectUpdateStatusBadge from "@/components/ProjectUpdateStatusBadge";
import { daysSince } from "@/lib/projectUpdates";

// The latest project update (#469) in the project page's right column: the
// lead's status, when, and the opening words. With none: a calm "Ingen
// uppdatering än" — no red, no ranking.
export default function LatestUpdateBox({
  slug, post, canWrite, box, boxHead, labels,
}: {
  slug: string;
  post: { id: string; title: string; body: string; status: ProjectUpdateStatus | null; createdAt: Date } | null;
  canWrite: boolean;
  box: string;
  boxHead: string;
  labels: { heading: string; none: string; readAll: string; write: string; status: (s: ProjectUpdateStatus) => string; ago: (days: number) => string };
}) {
  const text = post ? (post.title || post.body).replace(/\s+/g, " ").trim() : "";
  return (
    <section className={box}>
      <p className={boxHead}>{labels.heading}</p>
      {post ? (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-dark-slate/55">
            {post.status && <ProjectUpdateStatusBadge status={post.status} label={labels.status(post.status)} />}
            <span>{labels.ago(daysSince(post.createdAt, Date.now()))}</span>
          </div>
          <Link href={`/projects/${slug}/updates#post-${post.id}`} className="mt-2 block text-sm leading-snug text-dark-slate/80 hover:text-dark-slate">
            {text.length > 160 ? `${text.slice(0, 159)}…` : text}
          </Link>
          <Link href={`/projects/${slug}/updates`} className="mt-2 inline-block text-xs font-semibold text-seagrass hover:underline">{labels.readAll}</Link>
        </>
      ) : (
        <p className="mt-2 text-sm text-dark-slate/55">{labels.none}</p>
      )}
      {canWrite && (
        <Link href={`/projects/${slug}/updates/new`} className="mt-3 block rounded-xl border border-[#E4E4DF] px-3 py-1.5 text-center text-sm font-semibold text-dark-slate hover:bg-dry-sage/40">{labels.write}</Link>
      )}
    </section>
  );
}
