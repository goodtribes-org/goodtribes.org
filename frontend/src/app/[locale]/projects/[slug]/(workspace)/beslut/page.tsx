import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { auth } from "@/auth";
import { canViewDraft } from "@/lib/projectVisibility";
import { swedishDay } from "@/lib/timelineRules";
import { Link } from "@/i18n/navigation";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import BeslutSearch from "./BeslutSearch";
import DecisionsPage from "@/components/beslut/DecisionsPage";
import { isOnePlace } from "@/lib/featureFlags";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([
    prisma.project.findUnique({ where: { slug }, select: { title: true } }),
    getTranslations({ locale, namespace: "DecisionRegister" }),
  ]);
  if (!project) return {};
  return { title: t("pageTitle", { projectTitle: project.title }) };
}

// Beslut (#840, Codex and Claude's recommendation, Niklas "Ja, bygg den"):
// every decision the team has taken, newest first, searchable, under Pengar
// och beslut. Read only: each row opens the decision where it lives, in the
// phase overview (/tidslinje?beslut=… or ?grind=…), where people react and
// the decider answers. Outside the team (Niklas, 2026-12-26) a row is what was
// decided and when, and leads to that week.
export default async function DecisionRegisterPage({ params, searchParams }: { params: Promise<{ slug: string; locale: string }>; searchParams: Promise<{ beslut?: string; grind?: string }> }) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  if (await isOnePlace((await auth())?.user?.id)) return <DecisionsPage slug={slug} locale={locale} open={await searchParams} />;
  const [project, t, tPhase, tStep] = await Promise.all([
    prisma.project.findUnique({ where: { slug }, select: { id: true } }),
    getTranslations({ locale, namespace: "DecisionRegister" }),
    getTranslations({ locale, namespace: "ProjectPhase" }),
    getTranslations({ locale, namespace: "ProjectPhaseChecklist" }),
  ]);
  if (!project) notFound();
  const inside = await canViewDraft(project.id, (await auth())?.user?.id ?? null);
  const weekHref = (d: Date) => `/projects/${slug}/tidslinje?vecka=${swedishDay(d)}`;

  const [decisions, gates] = await Promise.all([
    prisma.projectDecision.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        why: true,
        phase: true,
        stepKey: true,
        createdAt: true,
        decidedBy: { select: { name: true } },
        reactions: { select: { kind: true } },
      },
    }),
    prisma.phaseGateDecision.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, fromPhase: true, outcome: true, note: true, createdAt: true },
    }),
  ]);

  const date = (d: Date) => d.toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "short", year: "numeric" });
  const rows = [
    ...decisions.map((d) => {
      const objections = d.reactions.filter((r) => r.kind === "OBJECTION").length;
      const questions = d.reactions.filter((r) => r.kind === "QUESTION").length;
      return {
        id: `d-${d.id}`,
        at: d.createdAt,
        href: inside ? `/projects/${slug}/tidslinje?beslut=${d.id}` : weekHref(d.createdAt),
        title: d.title,
        text: (inside && d.why) || "",
        where: [d.phase ? tPhase(d.phase) : null, d.stepKey ? tStep(d.stepKey as Parameters<typeof tStep>[0]) : null].filter(Boolean).join(" · "),
        meta: !inside ? "" : [d.decidedBy.name, objections ? t("objections", { count: objections }) : null, questions ? t("questions", { count: questions }) : null].filter(Boolean).join(" · "),
      };
    }),
    ...gates.map((g) => ({
      id: `g-${g.id}`,
      at: g.createdAt,
      href: inside ? `/projects/${slug}/tidslinje?grind=${g.id}` : weekHref(g.createdAt),
      title: t("gateTitle", { phase: tPhase(g.fromPhase), outcome: t(`outcome.${g.outcome}`) }),
      text: (inside && g.note) || "",
      where: tPhase(g.fromPhase),
      meta: t("gateMeta"),
    })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .map((r) => ({ ...r, date: date(r.at), at: undefined }));

  return (
    <div className="max-w-3xl">
      <WorkspacePageHeader title={t("heading")} help={t(inside ? "helpText" : "helpTextOutside")} />
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-dark-slate/20 px-4 py-6 text-center text-sm text-dark-slate/70">
          {t("empty")}{" "}
          <Link href={`/projects/${slug}/tidslinje`} className="font-semibold text-seagrass hover:underline">{t("emptyLink")}</Link>
        </p>
      ) : (
        <BeslutSearch rows={rows} />
      )}
    </div>
  );
}
