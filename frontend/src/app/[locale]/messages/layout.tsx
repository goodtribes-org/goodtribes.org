export const dynamic = "force-dynamic";

import { auth } from "@/auth";
import { getDirectAndGroupRooms } from "@/lib/rooms";
import { getForumList } from "@/lib/forum";
import ProjectSky from "../projects/[slug]/ProjectSky";
import ConversationsFrame from "./ConversationsFrame";

// Two kinds of conversation (#970, Niklas: "tanken är att allt ska vara öppet
// samtidigt finns det ett behov av att ha privata diskussioner"): the
// projects' forum, open and first, and private conversations between people.
// Logged-out visitors are let in: a published project's forum is readable
// without an account, and the page itself decides what may be read.
export default async function MessagesLayout({ children }: { children: React.ReactNode }) {
  const userId = (await auth())?.user?.id;
  const [forums, rooms] = userId ? await Promise.all([getForumList(userId), getDirectAndGroupRooms(userId)]) : [[], []];
  return (
    <>
      <ProjectSky picture={null} />
      <ConversationsFrame loggedIn={!!userId} forums={forums} rooms={rooms.map((r) => ({ ...r, lastMessageAt: r.lastMessageAt.toISOString() }))}>
        {children}
      </ConversationsFrame>
    </>
  );
}
