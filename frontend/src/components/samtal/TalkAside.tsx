import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import WorkspaceAside from "@/components/workspace/WorkspaceAside";
import { getForumPlace, listTopics } from "@/lib/forum";
import { topicLines } from "@/lib/forumRules";

/** Beside the questions (#1073): what the project is talking about in its forum, for whoever may read it. */
export default async function TalkAside({ slug, userId }: { slug: string; userId: string | null }) {
  const place = await getForumPlace({ project: slug }, userId);
  const topics = place ? (await listTopics(place.rooms.map((r) => r.id), 6)).topics.filter((x) => !x.deleted) : [];
  if (topics.length === 0) return null;
  const [t, tForum] = await Promise.all([getTranslations("OnePlace.faq"), getTranslations("Forum")]);
  return (
    <WorkspaceAside title={t("talkNow")} columnOnly>
      <ul className="m-0 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
        {topics.map((x) => (
          <li key={x.id}>
            <Link href={`/projects/${slug}/samtal?m=${x.id}`} className="block py-3 text-[16px] font-semibold text-dark-slate hover:underline">
              {topicLines(x).heading || tForum("aFile")}
              <span className="block text-[14.5px] font-normal text-dark-slate/80">{x.author.name ?? "?"} · {x.answers > 0 ? tForum("answers", { count: x.answers }) : tForum("noAnswers")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </WorkspaceAside>
  );
}
