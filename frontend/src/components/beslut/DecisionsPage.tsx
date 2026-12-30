import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { isRealMember } from "@/lib/authz";
import { awaitingCardsIn } from "@/lib/cardAwaiting";
import { stepKeysFor } from "@/lib/phaseWork";
import { settlePhaseBonuses } from "@/lib/phaseBonus";
import { pollsFor, workReader } from "@/lib/openWork";
import { prisma } from "@/lib/prisma";
import { swedishDay } from "@/lib/timelineRules";
import DecisionsRoom, { type DecisionItem } from "./DecisionsRoom";

// Beslut in one place (#1073): every decision, latest first, and the one opened
// in the right column. Outside the team a decision from before the work was in
// the open is what was decided and when: why and who never leave the server.
export default async function DecisionsPage({ slug, locale, open }: { slug: string; locale: string; open: { beslut?: string; grind?: string } }) {
  const [session, project, t, tPhase, tStep] = await Promise.all([
    auth(),
    prisma.project.findUnique({ where: { slug }, select: { id: true, phase: true } }),
    getTranslations({ locale, namespace: "OnePlace.decisions" }),
    getTranslations({ locale, namespace: "ProjectPhase" }),
    getTranslations({ locale, namespace: "ProjectPhaseChecklist" }),
  ]);
  if (!project) notFound();
  const userId = session?.user?.id ?? null;
  await settlePhaseBonuses(project.id);
  const [reader, member] = await Promise.all([workReader(project.id, userId), userId ? isRealMember(project.id, userId) : false]);
  const waiting = { where: { kind: { in: ["OBJECTION", "QUESTION"] as ("OBJECTION" | "QUESTION")[] }, answeredAt: null }, select: { id: true }, take: 1 };
  const [decisions, gates, polls, awaiting] = await Promise.all([
    prisma.projectDecision.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "desc" }, select: { id: true, title: true, why: true, phase: true, stepKey: true, createdAt: true, decidedBy: { select: { name: true } }, reactions: waiting } }),
    prisma.phaseGateDecision.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "desc" }, select: { id: true, fromPhase: true, outcome: true, note: true, createdAt: true, reactions: waiting } }),
    prisma.poll.findMany({
      where: { projectSlug: slug, status: "open", AND: [{ OR: [{ deadline: null }, { deadline: { gt: new Date() } }] }, pollsFor(reader)] },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true },
    }),
    member ? awaitingCardsIn(slug) : [],
  ]);
  const day = (d: Date) => d.toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" });
  const row = (key: string, at: Date, title: string, where: string, team: { text: string | null; by: string | null; waits: boolean }): DecisionItem & { at: number } => ({
    key, title, where, date: day(at), at: at.getTime(),
    week: `/projects/${slug}/tidslinje?vecka=${swedishDay(at)}`,
    ...(reader.reads(at) ? { ...team, opens: true } : { text: null, by: null, waits: false, opens: false }),
  });
  const items = [
    ...decisions.map((d) =>
      row(`beslut:${d.id}`, d.createdAt, d.title, [d.phase ? tPhase(d.phase) : null, d.stepKey && tStep.has(d.stepKey as Parameters<typeof tStep>[0]) ? tStep(d.stepKey as Parameters<typeof tStep>[0]) : null].filter(Boolean).join(" · "), {
        text: d.why, by: d.decidedBy.name, waits: d.reactions.length > 0,
      }),
    ),
    ...gates.map((g) => row(`grind:${g.id}`, g.createdAt, t(`gate.${g.outcome}`, { phase: tPhase(g.fromPhase) }), tPhase(g.fromPhase), { text: g.note, by: null, waits: g.reactions.length > 0 })),
  ].sort((a, b) => b.at - a.at);
  const start = open.beslut ? `beslut:${open.beslut}` : open.grind ? `grind:${open.grind}` : null;
  return (
    <DecisionsRoom
      slug={slug}
      items={items}
      inside={reader.inside}
      member={member}
      polls={polls}
      steps={stepKeysFor(project.phase)}
      awaiting={awaiting}
      start={items.some((i) => i.key === start && i.opens) ? start : null}
    />
  );
}
