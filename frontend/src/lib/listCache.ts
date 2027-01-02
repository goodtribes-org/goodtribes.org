import { unstable_cache, revalidateTag } from "next/cache"
import { prisma } from "@/lib/prisma"

// Tags for the public list pages (the projects' rows are in lib/dreamList.ts) — none of
// these queries are session-scoped (auth() on those pages only gates CTA
// buttons, never the query itself), so caching the query result across all
// visitors is safe. revalidate is a time-based safety net: this codebase has
// ~30 mutation sites across Project/Idea/User that can affect these lists,
// and revalidateTag() has only been added at the primary ones (create,
// hide/moderate, membership join/leave) — see CLAUDE.md. Missing a less
// common site degrades to "up to 60s stale", not a permanent staleness bug.
export const PROJECTS_LIST_TAG = "projects-list"
export const MEMBERS_LIST_TAG = "members-list"
export const LIST_REVALIDATE_SECONDS = 60

// Next.js 16 made the second (`profile`) argument to revalidateTag
// effectively required — omitting it only warns, but is deprecated in favour
// of either passing a cacheLife profile or switching to updateTag(). We
// can't use updateTag() uniformly: it throws outside a Server Action, and
// contentModeration.ts's hideTarget/unhideTarget are called from both Server
// Actions and a plain route handler (api/content-flags). "max" is just a
// label for the new use-cache primitive's staleness bookkeeping — it has no
// effect on unstable_cache's own tag-invalidation, which still runs the same
// way regardless of profile.
export function invalidateListCache(tag: string) {
  revalidateTag(tag, "max")
}

const MEMBERS_PAGE_SIZE = 24;

export const getCachedMembersPage = unstable_cache(
  async (skill: string | undefined, page: number) => {
    const where = {
      showProfile: true,
      name: { not: null as null },
      ...(skill ? { skills: { some: { skill: { slug: skill } } } } : {}),
    };

    const [total, members, allSkills] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { name: "asc" },
        skip: (page - 1) * MEMBERS_PAGE_SIZE,
        take: MEMBERS_PAGE_SIZE,
        select: {
          id: true,
          name: true,
          bio: true,
          image: true,
          skills: {
            select: { skill: { select: { name: true, tag: true, slug: true } } },
            take: 3,
          },
        },
      }),
      prisma.skill.findMany({
        where: { users: { some: { user: { showProfile: true } } } },
        orderBy: { name: "asc" },
        select: { name: true, slug: true },
      }),
    ]);

    return { total, members, allSkills };
  },
  ["members-list-page"],
  { tags: [MEMBERS_LIST_TAG], revalidate: LIST_REVALIDATE_SECONDS }
);
