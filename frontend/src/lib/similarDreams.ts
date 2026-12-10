import { prisma } from "@/lib/prisma";
import { searchIndex } from "@/lib/meili";
import { OPEN_DREAM_WHERE } from "@/lib/openDreams";

export type SimilarDream = { slug: string; title: string };

// "Liknande drömmar" (#236, open dreams since #620): dreams already open for
// help that look like this text, so someone can join one instead of starting
// a duplicate. Plain Meilisearch on the projects index, then only those that
// are open dreams right now — no AI cost. Meilisearch only weighs the first
// words of a query, so the text is cut to its start. Returns [] when search
// is down or finds nothing; callers just hide the box.
export async function findSimilarDreams(text: string, opts: { limit?: number } = {}): Promise<SimilarDream[]> {
  const q = text.replace(/\s+/g, " ").trim().split(" ").slice(0, 12).join(" ");
  if (q.length < 3) return [];
  const limit = opts.limit ?? 3;
  const hits = await searchIndex("projects", q, { limit: limit * 4 });
  // Doc ids are "project-<slug>" (plus "__<locale>" for translations).
  const slugs = [...new Set(hits.map((h) => h.id.replace(/^project-/, "").replace(/__.*$/, "")).filter(Boolean))];
  if (slugs.length === 0) return [];
  const open = await prisma.project.findMany({ where: { ...OPEN_DREAM_WHERE, slug: { in: slugs } }, select: { slug: true, title: true } });
  const bySlug = new Map(open.map((p) => [p.slug, p]));
  return slugs.flatMap((s) => (bySlug.has(s) ? [bySlug.get(s)!] : [])).slice(0, limit);
}
