import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import MeetingsRoom from "@/components/kalender/MeetingsRoom";
import { isOnePlace } from "@/lib/featureFlags";
import { prisma } from "@/lib/prisma";
import { Link } from "@/i18n/navigation";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { getProjectRole } from "@/lib/authz";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import NewMeetingForm from "./NewMeetingForm";

export const dynamic = "force-dynamic";

// Möten (#483): the project's meetings, for real members only.
export default async function MeetingsPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const userId = (await auth())?.user?.id;
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) notFound();
  if (await isOnePlace(userId)) return <MeetingsRoom slug={slug} />;
  const t = await getTranslations({ locale, namespace: "ProjectMeetings" });
  const role = userId ? await getProjectRole(project.id, userId) : null;

  if (!role || role === "FOLLOWER") {
    return (
      <div className="max-w-3xl">
        <WorkspacePageHeader title={t("heading")} description={t("description")} />
        <p className="rounded-2xl border border-[#E4E4DF] bg-white p-6 text-sm text-dark-slate/60">{t("membersOnly")}</p>
      </div>
    );
  }

  const meetings = await prisma.projectMeeting.findMany({
    where: { projectId: project.id },
    orderBy: [{ heldOn: "desc" }, { createdAt: "desc" }],
    select: { id: true, title: true, heldOn: true, items: { select: { kind: true, status: true } } },
  });
  const fmt = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="max-w-3xl">
      <WorkspacePageHeader title={t("heading")} description={t("description")} />
      <NewMeetingForm slug={slug} today={new Date().toISOString().slice(0, 10)} />
      {meetings.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-[#E4E4DF] bg-white p-6 text-sm text-dark-slate/60">{t("empty")}</p>
      ) : (
        <ul className="m-0 mt-6 flex list-none flex-col gap-3 p-0">
          {meetings.map((m) => {
            const decisions = m.items.filter((i) => i.kind === "DECISION" && i.status === "ACCEPTED").length;
            const cards = m.items.filter((i) => i.kind === "CARD" && i.status === "ACCEPTED").length;
            const open = m.items.filter((i) => i.status === "OPEN").length;
            return (
              <li key={m.id}>
                <Link
                  href={`/projects/${slug}/moten/${m.id}`}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-[#E4E4DF] bg-white p-4 hover:border-coral/50"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold text-dark-slate">{m.title}</span>
                    <span className="text-sm text-dark-slate/55">
                      {fmt.format(m.heldOn)} · {t("counts", { decisions, cards })}
                    </span>
                  </span>
                  {open > 0 && (
                    <span className="shrink-0 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">{t("openCount", { count: open })}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
