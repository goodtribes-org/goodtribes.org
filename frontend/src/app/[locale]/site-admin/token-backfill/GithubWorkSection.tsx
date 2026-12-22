import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { payableMembers } from "@/lib/githubWork";
import { GITHUB_WORK_TOKENS, parsePayees, workPayouts } from "@/lib/githubWorkRules";
import { votingHolders } from "@/lib/tokens";
import GithubWorkPanel, { AddGithubSource, type SourceView } from "./GithubWorkPanel";

// GitHub-arbetet (#927) on the site admins' token page: what is counted, who
// did it and what a payout would do to the vote before anyone presses it.
export default async function GithubWorkSection() {
  const t = await getTranslations("GithubWorkAdmin");
  const sources = await prisma.githubWorkSource.findMany({
    orderBy: { createdAt: "asc" },
    include: { project: { select: { slug: true, title: true } }, works: { select: { workers: true, aiAssisted: true, paidAt: true } } },
  });
  const views: SourceView[] = await Promise.all(
    sources.map(async (s) => {
      const [members, holders] = await Promise.all([payableMembers(s.projectId), votingHolders(s.project.slug)]);
      const allowed = new Set(members.map((m) => m.id));
      const saved = parsePayees(s.payees);
      const payees = Object.fromEntries(Object.entries(saved).filter(([, id]) => allowed.has(id)));
      const logins = new Map<string, number>();
      const gets = new Map<string | null, number>();
      let waiting = 0;
      for (const w of s.works) {
        for (const l of w.workers) logins.set(l, (logins.get(l) ?? 0) + 1);
        if (w.paidAt) continue;
        const payouts = workPayouts(w, payees);
        if (!payouts) waiting++;
        for (const p of payouts ?? []) gets.set(p.userId, (gets.get(p.userId) ?? 0) + p.tokens);
      }
      const now = new Map(holders.map((h) => [h.userId, h.balance]));
      const total = holders.reduce((n, h) => n + h.balance, 0);
      const added = [...gets].reduce((n, [id, tok]) => (id ? n + tok : n), 0);
      const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
      return {
        id: s.id,
        repo: s.repo,
        project: s.project.title,
        syncedAt: s.syncedAt?.toISOString() ?? null,
        lastError: s.lastError,
        payOn: !!s.payFrom,
        total: s.works.length,
        waiting,
        noWorker: s.works.filter((w) => w.workers.length === 0).length,
        unpaidTokens: Math.round([...gets.values()].reduce((n, x) => n + x, 0)),
        members,
        logins: [...logins].sort((a, b) => b[1] - a[1]).map(([login, works]) => ({ login, works, userId: payees[login] ?? "" })),
        preview: members
          .filter((m) => gets.has(m.id) || now.has(m.id))
          .map((m) => ({ name: m.name ?? "?", tokens: Math.round(gets.get(m.id) ?? 0), before: pct(now.get(m.id) ?? 0, total), after: pct((now.get(m.id) ?? 0) + (gets.get(m.id) ?? 0), total + added) })),
        stewardTokens: Math.round(gets.get(null) ?? 0),
      };
    }),
  );
  return (
    <section className="mt-12" data-github-work>
      <h2 className="text-xl font-bold text-dark-slate">{t("heading")}</h2>
      <p className="mt-1 text-sm text-dark-slate/60">{t("intro", { tokens: GITHUB_WORK_TOKENS })}</p>
      <AddGithubSource />
      {views.map((v) => (
        <GithubWorkPanel key={v.id} source={v} />
      ))}
    </section>
  );
}
