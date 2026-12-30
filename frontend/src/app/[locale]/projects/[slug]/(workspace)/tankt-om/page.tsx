export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { getCanvasFieldLabels } from "@/lib/canvasFieldLabels";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { mayRethink, paidThisMonth, rethinkTexts, teamOf, textBefore } from "@/lib/rethinks";
import RethinkForm from "./RethinkForm";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([prisma.project.findUnique({ where: { slug }, select: { title: true } }), getTranslations({ locale, namespace: "Rethink" })]);
  return project ? { title: `${t("title")}: ${project.title}`, robots: { index: false } } : {};
}

// "Vi har tänkt om" (#1100): what we believed, what we learned and which texts
// change. ?ruta=<field>: the canvas box that was just changed, already in.
export default async function RethinkPage({ params, searchParams }: { params: Promise<{ slug: string; locale: string }>; searchParams: Promise<{ ruta?: string }> }) {
  const [{ slug, locale }, { ruta }] = await Promise.all([params, searchParams]);
  await notFoundUnlessVisible(slug);
  const userId = (await auth())?.user?.id;
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, slug: true, phase: true, publishedAt: true, removedAt: true } });
  if (!project) notFound();
  if (!userId || project.removedAt || !(await mayRethink(project.id, userId))) redirect(`/${locale}/projects/${slug}/arbetsyta`);
  const labels = await getCanvasFieldLabels(locale);
  const [values, team, taken] = await Promise.all([rethinkTexts(project.id, Object.keys(labels)), teamOf(project.id), paidThisMonth(project.id, project.phase)]);
  const choices = Object.keys(labels).filter((k) => k.startsWith("leanCanvas.") && values[k]);
  if (!choices.length) redirect(`/${locale}/projects/${slug}/lean-canvas`);
  const before = ruta && values[ruta] ? await textBefore(project, ruta, userId) : null;
  return (
    <RethinkForm
      slug={slug}
      me={userId}
      team={team}
      labels={labels}
      values={values}
      choices={choices}
      saved={ruta && before ? { field: ruta, before } : null}
      open={!!project.publishedAt}
      taken={taken}
    />
  );
}
