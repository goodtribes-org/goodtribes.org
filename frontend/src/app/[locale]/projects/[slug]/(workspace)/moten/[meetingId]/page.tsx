import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Link } from "@/i18n/navigation";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { isLeadRole } from "@/lib/authz";
import { isAiEnabled, isAiTemporarilyUnavailable } from "@/lib/anthropic";
import { resolveAiMode } from "@/lib/aiMode";
import { meetingForMember } from "@/lib/meetings";
import MeetingView, { type MeetingItemView } from "./MeetingView";

export const dynamic = "force-dynamic";

// One meeting (#483): the notes, the coach's suggestions to go through, and
// what the meeting became (decisions in the timeline, cards on the board).
export default async function MeetingPage({ params }: { params: Promise<{ locale: string; slug: string; meetingId: string }> }) {
  const { locale, slug, meetingId } = await params;
  await notFoundUnlessVisible(slug);
  const userId = (await auth())?.user?.id;
  if (!userId) notFound();
  const meeting = await meetingForMember(meetingId, userId);
  if (!meeting || meeting.project.slug !== slug) notFound();

  const [full, t, aiAvailable] = await Promise.all([
    prisma.projectMeeting.findUnique({
      where: { id: meeting.id },
      select: {
        heldOn: true, suggestedAt: true, createdById: true,
        items: {
          orderBy: { createdAt: "asc" },
          select: { id: true, kind: true, status: true, title: true, detail: true, category: true, quote: true, fromCoach: true, decisionId: true, cardId: true },
        },
      },
    }),
    getTranslations({ locale, namespace: "ProjectMeetings" }),
    (async () => isAiEnabled() && !(await isAiTemporarilyUnavailable())
      && (await resolveAiMode({ projectId: meeting.project.id, feature: "meeting-notes" })).mode !== "MANUAL")(),
  ]);
  if (!full) notFound();

  const items: MeetingItemView[] = full.items.map((i) => ({ ...i }));

  return (
    <div data-meeting className="max-w-3xl">
      <Link href={`/projects/${slug}/moten`} className="text-sm text-dark-slate/60 hover:text-dark-slate">
        ← {t("back")}
      </Link>
      <MeetingView
        slug={slug}
        meetingId={meeting.id}
        initial={{ title: meeting.title, heldOn: full.heldOn.toISOString().slice(0, 10), notes: meeting.notes }}
        items={items}
        suggested={!!full.suggestedAt}
        aiAvailable={aiAvailable}
        canDelete={full.createdById === userId || isLeadRole(meeting.role)}
      />
    </div>
  );
}
