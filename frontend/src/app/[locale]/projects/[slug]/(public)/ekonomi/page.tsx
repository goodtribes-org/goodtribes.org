export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import MoneyPage from "@/components/ekonomi/MoneyPage";
import MoneyRoom from "@/components/ekonomi/MoneyRoom";
import { isOnePlace } from "@/lib/featureFlags";
import { loadMoney } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";

// What the project's money goes to (Niklas 2026-12-25). Outside the team
// nobody sees who got paid: lib/money.ts never sends the names.
type Props = { params: Promise<{ slug: string; locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([prisma.project.findUnique({ where: { slug }, select: { title: true } }), getTranslations({ locale, namespace: "Money" })]);
  return project ? { title: t("project.tab", { title: project.title }) } : {};
}

export default async function ProjectMoneyPage({ params }: Props) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, session, t] = await Promise.all([prisma.project.findUnique({ where: { slug }, select: { id: true } }), auth(), getTranslations("Money")]);
  if (!project) notFound();
  const data = await loadMoney(project.id, session?.user?.id ?? null, t("someone"));
  // Ett projekt, en plats (#1073): the room's own surface instead of the boxes.
  if (!(await isOnePlace(session?.user?.id))) return <MoneyPage data={data} lang={locale} />;
  // What the fundraiser holds that no card payment stands behind: said beside the sum, which counts it as money in.
  const promised = await prisma.fundingPledge.aggregate({ where: { campaign: { projectId: project.id, currency: "SEK" }, pledgeStatus: "confirmed", stripeSessionId: null }, _sum: { amount: true } });
  return <MoneyRoom data={data} lang={locale} promised={promised._sum.amount ?? 0} />;
}
