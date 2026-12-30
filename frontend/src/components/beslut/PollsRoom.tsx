import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { DISPLAY, LEAD, MAIN, TITLE } from "@/components/resan/styles";
import SideRows from "@/components/workspace/SideRows";
import WorkspaceAside from "@/components/workspace/WorkspaceAside";
import { getProjectRole, isLeadRole } from "@/lib/authz";
import { takesVotes, tally, winner } from "@/lib/pollRules";
import { prisma } from "@/lib/prisma";
import { canViewDraft } from "@/lib/projectVisibility";
import { votingHolders } from "@/lib/tokens";
import { InlineTitle } from "@/components/ekonomi/parts";
import PollFrame from "./PollFrame";
import Vote, { ClosePoll } from "./Vote";

// One's whole vote goes to one option, except where the options share it.
const SPLIT = new Set(["multiple", "ranked"]);
// Votes the platform starts about one matter: earlier ones of the kind are "the same matter".
const MATTER = new Set(["legal_type_change", "profit_distribution"]);

// Omröstningar in one place (#1073). In the middle the open ones in full: what is
// proposed, the last day, how a vote counts and the vote itself together; then the
// finished ones. To the right, what was decided before about the same matter.
// With pollId, that vote alone.
export default async function PollsRoom({ slug, pollId }: { slug: string; pollId?: string }) {
  const [session, project, locale] = await Promise.all([auth(), prisma.project.findUnique({ where: { slug }, select: { id: true } }), getLocale()]);
  if (!project) notFound();
  const userId = session?.user?.id ?? null;
  const [t, tPhase, role, inside, holders] = await Promise.all([
    getTranslations("OnePlace.decisions"),
    getTranslations("ProjectPhase"),
    userId ? getProjectRole(project.id, userId) : null,
    canViewDraft(project.id, userId),
    votingHolders(slug),
  ]);
  const member = !!role && role !== "FOLLOWER";
  const all = await prisma.poll.findMany({
    // A vote that objections to a decision started stays in the team.
    where: { projectSlug: slug, ...(inside ? {} : { decision: null, gateDecision: null }) },
    orderBy: { createdAt: "desc" },
    include: {
      options: { orderBy: { sortOrder: "asc" }, select: { id: true, label: true, description: true } },
      votes: { orderBy: { createdAt: "asc" }, select: { userId: true, tokenWeight: true, pollOptionId: true, user: { select: { name: true } } } },
      decision: { select: { id: true, title: true } },
      gateDecision: { select: { id: true, fromPhase: true, outcome: true } },
    },
  });
  type Poll = (typeof all)[number];
  const one = pollId ? all.find((p) => p.id === pollId) : null;
  if (pollId && !one) notFound();

  const day = (d: Date) => d.toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" });
  const dayAndTime = (d: Date) => d.toLocaleString(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Stockholm" });
  const totalTokens = holders.reduce((n, h) => n + h.balance, 0);
  const myTokens = holders.find((h) => h.userId === userId)?.balance ?? 0;
  const about = (p: Poll) =>
    p.decision ? { title: p.decision.title, href: `/projects/${slug}/beslut?beslut=${p.decision.id}` }
    : p.gateDecision ? { title: t(`gate.${p.gateDecision.outcome}`, { phase: tPhase(p.gateDecision.fromPhase) }), href: `/projects/${slug}/beslut?grind=${p.gateDecision.id}` }
    : null;
  const outcome = (p: Poll) => {
    const w = winner(tally(p.options, p.votes));
    return w === null ? t("noVotes") : w === "tie" ? t("tie") : t("won", { label: p.options.find((o) => o.id === w)?.label ?? "" });
  };
  const ended = (p: Poll) => (p.status === "closed" ? t("closedAt", { date: day(p.closedAt ?? p.deadline ?? p.createdAt) }) : t("expired"));

  const poll = (p: Poll, heading: "h1" | "h2" | null) => {
    const H = heading ?? "h2";
    const open = takesVotes(p);
    const mine = p.votes.filter((v) => v.userId === userId).map((v) => ({ optionId: v.pollOptionId, weight: v.tokenWeight }));
    // An ordinary vote kept hidden shows nothing, not even who chose what, until one has voted or it is over.
    const showResult = !open || p.visibility === "live" || mine.length > 0;
    const canVote = member && open;
    const voters = new Set(p.votes.map((v) => v.userId)).size;
    const used = p.votes.reduce((n, v) => n + v.tokenWeight, 0);
    const rows = tally(p.options, p.votes).map((o) => (showResult ? o : { ...o, weight: 0, pct: 0 }));
    const w = open ? null : winner(rows);
    const linked = about(p);
    return (
      <>
        {heading && <H className={`${heading === "h1" ? TITLE : `${DISPLAY} text-[26px] leading-tight`} m-0`}>{p.title}</H>}
        {p.description && <p className="m-0 mt-2 max-w-[68ch] whitespace-pre-wrap text-[17px] leading-relaxed">{p.description}</p>}
        {linked && <p className="m-0 mt-2 text-[16px]">{t("aboutLine")} <Link href={linked.href} className="font-semibold text-[var(--c)] underline underline-offset-4">{linked.title}</Link></p>}
        <p className="m-0 mt-3 text-[16px] font-semibold">{!open ? ended(p) : p.deadline ? t(canVote ? "lastDay" : "lastDayAll", { date: dayAndTime(p.deadline) }) : t("noLastDay")}{". "}<span className="font-normal">{t(p.isBinding ? "binding" : "advisory")}</span></p>
        {open && <p className="m-0 mt-1 max-w-[68ch] text-[16px] text-dark-slate/90">{!canVote ? t("weightAll") : myTokens > 0 ? t("weight", { tokens: myTokens }) : t("weightNone")}</p>}
        <Vote pollId={p.id} slug={slug} options={rows} showResult={showResult} canVote={canVote} split={SPLIT.has(p.type) && myTokens > 1} tokens={Math.max(myTokens, 1)} mine={mine} won={w === "tie" ? null : w} />
        <p className="m-0 mt-3 text-[16px] text-dark-slate/90">
          {t("voted", { count: voters })}{". "}
          {!showResult && t(canVote ? "hidden" : "hiddenOther")}
          {p.quorumPercent !== null && totalTokens > 0 && ` ${t("quorum", { needed: p.quorumPercent, now: Math.min(100, Math.floor((used / totalTokens) * 100)) })}`}
        </p>
        {open && !member && <p className="m-0 mt-1 text-[16px]">{t("teamVotes")}{!userId && <> <Link href={`/login?callbackUrl=${encodeURIComponent(`/${locale}/projects/${slug}/polls/${p.id}`)}`} className="font-semibold text-[var(--c)] underline underline-offset-4">{t("login")}</Link> {t("loginText")}</>}</p>}
        {member && showResult && voters > 0 && (
          <details className="mt-4"><summary className="min-h-11 cursor-pointer py-2 text-[16px] font-semibold text-[var(--c)]">{t("who")}</summary>
            <ul className="m-0 list-none p-0">{p.votes.map((v) => <li key={`${v.userId}-${v.pollOptionId}`} className="flex justify-between gap-4 py-1.5 text-[16px]"><span>{v.user.name ?? t("someone")}</span><span className="text-right">{p.options.find((o) => o.id === v.pollOptionId)?.label}{SPLIT.has(p.type) && ` · ${Math.round(v.tokenWeight)}`}</span></li>)}</ul>
          </details>
        )}
        {p.status === "open" && isLeadRole(role) && <ClosePoll pollId={p.id} slug={slug} />}
      </>
    );
  };

  const now = one ? [one] : all.filter((p) => takesVotes(p));
  const done = all.filter((p) => !takesVotes(p));
  // Only what is really tied to it: its own decision, and earlier votes of the same kind.
  const earlier = done.filter((d) => MATTER.has(d.type) && now.some((p) => p.type === d.type && p.id !== d.id && d.createdAt < p.createdAt));
  const linked = now.flatMap((p) => about(p) ?? []);
  const aside = (linked.length > 0 || earlier.length > 0) && (
    <WorkspaceAside title={t(linked.length ? "about" : "before")} columnOnly={earlier.length === 0} orInline={earlier.length > 0}>
      {linked.length === 0 && <InlineTitle>{t("before")}</InlineTitle>}
      {linked.map((l) => <div key={l.href} className="border-t border-dark-slate/15 pt-4"><p className={`${DISPLAY} m-0 text-[21px] leading-tight`}>{l.title}</p><Link href={l.href} className="mt-1 inline-flex min-h-11 items-center text-[16px] font-semibold text-[var(--c)] underline underline-offset-4">{t("readDecision")}</Link></div>)}
      {earlier.length > 0 && <div>{(linked.length > 0) && <h3 className={`${DISPLAY} m-0 mt-4 text-[21px]`}>{t("before")}</h3>}<ul className="m-0 list-none divide-y divide-dark-slate/15 p-0">{earlier.map((p) => <li key={p.id} className="py-3"><Link href={`/projects/${slug}/polls/${p.id}`} className="text-[17px] font-semibold underline-offset-4 hover:underline">{p.title}</Link><span className="block text-[16px]">{outcome(p)}</span><span className="block text-[15px] text-dark-slate/85">{ended(p)}</span></li>)}</ul></div>}
    </WorkspaceAside>
  );

  if (one) return <PollFrame slug={slug}><div className="mt-2">{poll(one, "h1")}</div>{aside}</PollFrame>;
  return (
    <div className="px-1 pt-3 sm:px-2 sm:pt-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-[280px]"><h1 className={`${TITLE} m-0`}>{t("polls")}</h1><p className={`${LEAD} m-0`}>{t("pollsLead")}</p></div>
        {member && <Link href={`/projects/${slug}/polls/new`} className={MAIN}><Plus aria-hidden className="h-5 w-5" />{t("newPoll")}</Link>}
      </div>
      {now.length === 0 && <p className="m-0 mt-6 border-t border-dark-slate/15 pt-6 text-[17px]">{t(done.length ? "pollsNone" : "pollsNoneYet")}</p>}
      {now.map((p) => <article key={p.id} className="mt-6 border-t border-dark-slate/15 pt-6">{poll(p, "h2")}</article>)}
      {done.length > 0 && <SideRows groups={[{ title: t("closed"), rows: done.map((p) => ({ id: p.id, title: p.title, text: outcome(p), meta: ended(p), body: poll(p, null) })) }]} />}
      {aside}
    </div>
  );
}
