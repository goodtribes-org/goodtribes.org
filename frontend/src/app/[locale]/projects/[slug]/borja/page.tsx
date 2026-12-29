import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { canEditProjectContent } from "@/lib/authz";
import { fillJobState } from "@/lib/aiJobs";
import { APP_URL } from "@/lib/metadata";
import { loadGuestLinkState } from "@/lib/projectGuests";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { loadStartQuestions } from "@/lib/startQuestions";
import GuestLinkBox from "../(workspace)/ide/GuestLinkBox";
import ProjectSky from "../ProjectSky";
import Questions from "./Questions";

// Where a new project begins (#984, Niklas's sketch 2026-12-25): the dream and
// one open question at a time, not the whole Dröm phase at once. Leads only.

type Props = { params: Promise<{ slug: string; locale: string }>; searchParams: Promise<{ skapad?: string; sparad?: string; utanForslag?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([
    prisma.project.findUnique({ where: { slug }, select: { title: true } }),
    getTranslations({ locale, namespace: "ProjectStart" }),
  ]);
  return project ? { title: t("pageTitle", { project: project.title }), robots: { index: false } } : {};
}

export default async function StartPage({ params, searchParams }: Props) {
  const [{ slug, locale }, { skapad, sparad, utanForslag }] = await Promise.all([params, searchParams]);
  await notFoundUnlessVisible(slug);
  const userId = (await auth())?.user?.id;
  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, slug: true, title: true, summary: true, description: true, publishedAt: true, openForHelpAt: true, removedAt: true },
  });
  if (!project) notFound();
  if (!userId || project.removedAt || !(await canEditProjectContent(project.id, userId))) redirect(`/${locale}/projects/${slug}`);

  const [t, tIdea, start, fill, guests] = await Promise.all([
    getTranslations("ProjectStart"),
    getTranslations("IdeaOverview"),
    loadStartQuestions(project),
    fillJobState(project.id, "idea"),
    project.publishedAt ? null : loadGuestLinkState(project.id),
  ]);

  return (
    <>
      <ProjectSky picture={null} />
      <Questions
        slug={slug}
        heading={sparad === "1" ? t("savedHeading") : skapad === "1" ? (project.openForHelpAt ? t("shared") : t("created")) : t("later")}
        dream={start.dream ?? project.summary?.trim() ?? project.title}
        questions={start.questions}
        published={!!project.publishedAt}
        fresh={skapad === "1" || sparad === "1"}
        notice={utanForslag === "grans" ? tIdea("createdWithoutSuggestionsLimit") : utanForslag === "1" ? tIdea("createdWithoutSuggestions") : fill.active ? t("drafting") : null}
        invite={guests && (
          <GuestLinkBox
            startOpen
            slug={slug}
            state={{ url: guests.link ? `${APP_URL.replace(/\/$/, "")}/${locale}/gast/${guests.link.token}` : null, guests: guests.guests.map((g) => g.name ?? tIdea("guestUnnamed")) }}
          />
        )}
      />
    </>
  );
}
