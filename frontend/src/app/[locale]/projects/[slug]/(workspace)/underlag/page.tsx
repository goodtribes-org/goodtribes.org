import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import DocRows, { type DocRow } from "@/components/dokument/DocRows";
import { LEAD, TITLE } from "@/components/resan/styles";
import { canSeeInterviewNotes } from "@/lib/interviewAccess";
import { isOnePlace } from "@/lib/featureFlags";
import { interviewCount } from "@/lib/interviews";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { LEAN_CANVAS_BLOCKS, CUSTOMER_MODEL_BLOCKS } from "../lean-canvas/fields";
import { VALUE_PROPOSITION_BLOCKS } from "../value-proposition/fields";
import { IMPACT_MODEL_BLOCKS } from "../impact-model/fields";

// Underlag (#1073): what the team has written about its idea, in one list, so
// nobody has to remember in which phase it was made. When it changed and who
// looks after it; the documents themselves are where they always were.
type Props = { params: Promise<{ slug: string; locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([prisma.project.findUnique({ where: { slug }, select: { title: true } }), getTranslations({ locale, namespace: "OnePlace.groundwork" })]);
  return project ? { title: `${t("title")} – ${project.title}` } : {};
}

export default async function GroundworkPage({ params }: Props) {
  const { slug } = await params;
  await notFoundUnlessVisible(slug);
  const [session, project, t, locale] = await Promise.all([auth(), prisma.project.findUnique({ where: { slug }, select: { id: true } }), getTranslations("OnePlace.groundwork"), getLocale()]);
  if (!project || !(await isOnePlace(session?.user?.id))) notFound();
  const at = { where: { projectSlug: slug } } as const;
  const [canvas, value, impact, scans, conclusion, inside, reviews, tCanvas, tValue, tImpact] = await Promise.all([
    prisma.leanCanvas.findUnique(at),
    prisma.valueProposition.findUnique(at),
    prisma.impactModel.findUnique(at),
    prisma.marketScanEntry.findMany({ ...at, orderBy: { createdAt: "desc" }, select: { id: true, name: true, description: true, createdAt: true } }),
    prisma.marketScanConclusion.findUnique({ ...at, select: { strengths: true, gap: true } }),
    canSeeInterviewNotes(project.id, session?.user?.id),
    prisma.pageReview.findMany({ where: { projectId: project.id, target: { in: ["leanCanvas", "impactModel"] } }, select: { target: true, owner: { select: { name: true } } } }),
    getTranslations("LeanCanvasHistory"),
    getTranslations("ValuePropositionHistory"),
    getTranslations("ImpactModelPage"),
  ]);
  const interviews = inside ? await interviewCount(project.id, slug) : null;
  const owner = (target: string) => reviews.find((r) => r.target === target)?.owner?.name ?? null;
  const day = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" });
  const state = (d: Date | null | undefined, who: string | null = null) => (d ? (who ? t("changedOwner", { date: day(d), name: who }) : t("changed", { date: day(d) })) : t("empty"));
  // The first things written, a few lines of each: enough to know what it says.
  const inShort = (parts: { label: string; text: string | null | undefined }[]) => {
    const filled = parts.filter((x) => x.text?.trim());
    if (filled.length === 0) return <p className="m-0 mt-3 text-[16px] text-dark-slate/85">{t("nothingYet")}</p>;
    return <dl className="m-0 mt-3 grid gap-4">{filled.slice(0, 4).map((x) => <div key={x.label}><dt className="text-[16px] font-semibold text-dark-slate">{x.label}</dt><dd className="m-0 mt-0.5 line-clamp-3 whitespace-pre-line text-[16px] leading-relaxed text-dark-slate/90 [overflow-wrap:anywhere]">{x.text}</dd></div>)}</dl>;
  };
  const of = (field: string, label: string, row: object | null) => ({ label, text: (row as Record<string, string | null> | null)?.[field] });
  const canvasLabel = (k: string) => tCanvas(`field${k}` as Parameters<typeof tCanvas>[0]);
  const base = `/projects/${slug}/`;
  const make = (key: "canvas" | "customer" | "value" | "impact" | "scan" | "interviews", path: string | null, note: string, brief: React.ReactNode): DocRow => ({ key, title: t(`doc.${key}`), what: t(`what.${key}`), note, href: path && base + path, brief });
  const rows = [
    make("canvas", "lean-canvas", state(canvas?.updatedAt, owner("leanCanvas")), inShort(LEAN_CANVAS_BLOCKS.map((b) => of(b.field, canvasLabel(b.translationKey), canvas)))),
    make("customer", "customer-model", state(canvas?.updatedAt, owner("leanCanvas")), inShort(CUSTOMER_MODEL_BLOCKS.map((b) => of(b.field, canvasLabel(b.translationKey), canvas)))),
    make("value", "value-proposition", state(value?.updatedAt), inShort(VALUE_PROPOSITION_BLOCKS.map((b) => of(b.field, tValue(`field${b.translationKey}` as Parameters<typeof tValue>[0]), value)))),
    make("impact", "impact-model", state(impact?.updatedAt, owner("impactModel")), inShort(IMPACT_MODEL_BLOCKS.map((b) => of(b.field, tImpact(`field${b.translationKey}` as Parameters<typeof tImpact>[0]), impact)))),
    make("scan", "market-scan", state(scans[0]?.createdAt), inShort([{ label: t("scanStrengths"), text: conclusion?.strengths }, { label: t("scanGap"), text: conclusion?.gap }, ...scans.map((x) => ({ label: x.name, text: x.description }))])),
    // Closed to others: said plainly, without how many there are.
    interviews === null
      ? make("interviews", null, t("teamOnly"), null)
      : make("interviews", "interviews", t("interviews", { count: interviews }), <p className="m-0 mt-3 text-[16px] text-dark-slate/85">{t("interviewsTeam")}</p>),
  ];
  return (
    <div className="pb-4 pt-3 sm:px-2 sm:pt-5">
      <h1 className={TITLE}>{t("title")}</h1>
      <p className={LEAD}>{t("intro")}</p>
      <DocRows rows={rows} />
    </div>
  );
}
