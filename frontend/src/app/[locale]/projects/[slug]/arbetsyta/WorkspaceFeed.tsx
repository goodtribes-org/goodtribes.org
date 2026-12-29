import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";
import ActivityFeed from "@/components/ActivityFeed";
import { fetchActivityItems, getFeedInteractionData } from "@/lib/activityFeed";
import FeedTabs from "../FeedTabs";

// The project's feed ("Flöde"), with the post box, moved from the project
// page to the workspace — it's where the team talks. The project page
// shows only what the team tells in its news (#1064).
const FEED_PREVIEW_SIZE = 10;
// Activity events about the board, folded into one line in the "Nyheter" tab.
const TASK_EVENT_TYPES = new Set(["task_created", "task_moved", "task_completed", "todo_completed"]);

export default async function WorkspaceFeed({ projectId, slug, userId, team }: { projectId: string; slug: string; userId: string | null; team: boolean }) {
  const t = await getTranslations("ProjectDetailPage");
  // Fetched twice as deep so "Nyheter" (people's posts, without task events) still has ten.
  const feedItems = await fetchActivityItems(FEED_PREVIEW_SIZE * 2, { projectId, projectSlug: slug, team });
  const pageItems = feedItems.slice(0, FEED_PREVIEW_SIZE);
  const isTaskEvent = (i: (typeof feedItems)[number]) =>
    i.targetType === "activityEvent" && !!i.activityType && TASK_EVENT_TYPES.has(i.activityType);
  const newsItems = feedItems.filter((i) => !isTaskEvent(i)).slice(0, FEED_PREVIEW_SIZE);
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentTaskEvents = feedItems.filter((i) => isTaskEvent(i) && i.date.getTime() >= weekAgo);
  const created = recentTaskEvents.filter((i) => i.activityType === "task_created").length;
  const done = recentTaskEvents.filter((i) => i.activityType === "task_completed" || i.activityType === "todo_completed").length;
  const interactions = await getFeedInteractionData([...new Map([...pageItems, ...newsItems].map((i) => [i.id, i])).values()], userId);

  const renderFeed = (items: typeof pageItems) => (
    <ActivityFeed
      pageItems={items}
      isLoggedIn={!!userId}
      page={1}
      total={items.length}
      perPage={FEED_PREVIEW_SIZE}
      basePath={`/projects/${slug}`}
      likeCountByTarget={interactions.likeCountByTarget}
      likedByMe={interactions.likedByMe}
      commentsByTarget={interactions.commentsByTarget}
      memberProjectIds={interactions.memberProjectIds}
      pendingJoinProjectIds={interactions.pendingJoinProjectIds}
      projectId={projectId}
      emptyMessage={t("noActivityYet")}
    />
  );

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-bold text-[#E8531F]">{t("activityHeading")}</h2>
        <Link href={`/projects/${slug}/activity`} className="text-xs text-seagrass hover:underline">{t("viewFullActivityFeed")}</Link>
      </div>
      <FeedTabs
        labels={{ news: t("feedTabNews"), all: t("feedTabAll") }}
        news={
          <>
            {created + done > 0 && (
              <p className="mb-3 rounded-lg border border-muted-teal/30 bg-white px-3 py-2 text-xs text-dark-slate/70">{t("feedTaskSummary", { created, done })}</p>
            )}
            {renderFeed(newsItems)}
          </>
        }
        all={renderFeed(pageItems)}
      />
    </section>
  );
}
