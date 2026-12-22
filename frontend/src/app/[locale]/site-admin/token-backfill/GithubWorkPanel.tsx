"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { addGithubSource, fetchGithubSource, setGithubPayee, startGithubPayout, stopGithubPayout, type GithubWorkResult } from "./github-actions";

export type SourceView = {
  id: string;
  repo: string;
  project: string;
  syncedAt: string | null;
  lastError: string | null;
  payOn: boolean;
  total: number;
  waiting: number;
  noWorker: number;
  unpaidTokens: number;
  members: { id: string; name: string | null }[];
  logins: { login: string; works: number; userId: string }[];
  preview: { name: string; tokens: number; before: number; after: number }[];
  stewardTokens: number;
};

const BUTTON = "rounded-lg border border-muted-teal/40 px-4 py-2 text-sm font-medium text-dark-slate hover:border-seagrass disabled:opacity-40";
const FIELD = "rounded-lg border border-muted-teal/40 bg-white px-3 py-2 text-sm";

function useRun() {
  const t = useTranslations("GithubWorkAdmin");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<GithubWorkResult>, after?: (r: Extract<GithubWorkResult, { ok: true }>) => void) => {
    setError(null);
    start(async () => {
      const res = await action();
      if (res.ok) after?.(res);
      else setError(t(`err.${res.reason}`));
      router.refresh();
    });
  };
  return { t, pending, error, run };
}

export function AddGithubSource() {
  const { t, pending, error, run } = useRun();
  const [slug, setSlug] = useState("");
  const [repo, setRepo] = useState("");
  return (
    <form className="mt-4" onSubmit={(e) => { e.preventDefault(); run(() => addGithubSource(slug, repo), () => { setSlug(""); setRepo(""); }); }}>
      <div className="flex flex-wrap gap-2">
        <input aria-label={t("project")} placeholder={t("project")} value={slug} onChange={(e) => setSlug(e.target.value)} required className={`${FIELD} min-w-0 flex-1`} />
        <input aria-label={t("repo")} placeholder={t("repo")} value={repo} onChange={(e) => setRepo(e.target.value)} required className={`${FIELD} min-w-0 flex-[2]`} />
        <button type="submit" disabled={pending} className={BUTTON}>{pending ? t("working") : t("add")}</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-watermelon">{error}</p>}
    </form>
  );
}

export default function GithubWorkPanel({ source: s }: { source: SourceView }) {
  const { t, pending, error, run } = useRun();
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<{ paid: number; tokens: number } | null>(null);
  const stat = (label: string, value: number) => (
    <div className="rounded-xl border border-muted-teal/30 p-3">
      <p className="text-xs text-dark-slate/60">{label}</p>
      <p className="text-xl font-bold text-dark-slate">{value}</p>
    </div>
  );
  return (
    <div className="mt-6 rounded-xl border border-muted-teal/30 p-4" data-github-source={s.repo}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-dark-slate">{s.project} · {s.repo}</h3>
          <p className="text-xs text-dark-slate/60">{s.syncedAt ? t("synced", { date: s.syncedAt.slice(0, 16).replace("T", " ") }) : t("notSynced")}</p>
        </div>
        <button type="button" disabled={pending} onClick={() => run(() => fetchGithubSource(s.id))} className={BUTTON}>{pending ? t("working") : t("fetch")}</button>
      </div>
      {s.lastError && <p className="mt-2 text-sm text-watermelon">{t("error", { error: s.lastError })}</p>}

      <div className="mt-4 grid grid-cols-3 gap-3">
        {stat(t("total"), s.total)}
        {stat(t("unpaid"), s.unpaidTokens)}
        {stat(t("waiting"), s.waiting)}
      </div>

      <h4 className="mt-5 text-sm font-semibold text-dark-slate">{t("who")}</h4>
      <p className="text-xs text-dark-slate/60">{t("whoHint")}</p>
      <ul className="mt-2 list-none space-y-2 p-0">
        {s.logins.map((l) => (
          <li key={l.login} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate"><strong>{l.login}</strong> <span className="text-dark-slate/60">{t("works", { count: l.works })}</span></span>
            <select aria-label={l.login} value={l.userId} disabled={pending} onChange={(e) => run(() => setGithubPayee(s.id, l.login, e.target.value))} className={FIELD}>
              <option value="">{t("nobody")}</option>
              {s.members.map((m) => <option key={m.id} value={m.id}>{m.name ?? m.id}</option>)}
            </select>
          </li>
        ))}
        {s.noWorker > 0 && <li className="text-sm text-dark-slate/60">{t("noWorker")}: {t("works", { count: s.noWorker })}</li>}
      </ul>

      {s.unpaidTokens > 0 && (
        <>
          <h4 className="mt-5 text-sm font-semibold text-dark-slate">{t("preview")}</h4>
          <ul className="mt-2 list-none space-y-1 p-0 text-sm">
            {s.preview.map((p) => (
              <li key={p.name} className="flex justify-between gap-3"><span>{p.name}</span><span className="tabular-nums text-dark-slate/70">{t("share", { tokens: p.tokens, before: p.before, after: p.after })}</span></li>
            ))}
            {s.stewardTokens > 0 && <li className="flex justify-between gap-3"><span>{t("steward")}</span><span className="tabular-nums text-dark-slate/70">{t("tokensOnly", { tokens: s.stewardTokens })}</span></li>}
          </ul>
        </>
      )}

      {done && <p role="status" className="mt-4 text-sm font-medium text-seagrass">{t("paidNow", { count: done.paid, tokens: Math.round(done.tokens) })}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-watermelon">{error}</p>}
      <div className="mt-4">
        {s.payOn ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="m-0 text-sm text-dark-slate">{t("payOn")}</p>
            <button type="button" disabled={pending} onClick={() => run(() => stopGithubPayout(s.id))} className={BUTTON}>{t("stop")}</button>
          </div>
        ) : confirming ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
            <p className="mb-3 text-sm text-amber-900">{t("payConfirm", { tokens: s.unpaidTokens })}</p>
            <div className="flex gap-2">
              <button type="button" disabled={pending} onClick={() => run(() => startGithubPayout(s.id), (r) => { setConfirming(false); setDone({ paid: r.paid ?? 0, tokens: r.tokens ?? 0 }); })} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50">{pending ? t("working") : t("payYes")}</button>
              <button type="button" disabled={pending} onClick={() => setConfirming(false)} className={BUTTON}>{t("cancel")}</button>
            </div>
          </div>
        ) : (
          <button type="button" disabled={pending || s.unpaidTokens === 0} onClick={() => setConfirming(true)} className="rounded-lg bg-seagrass px-4 py-2 text-sm font-medium text-white hover:bg-seagrass/80 disabled:opacity-40">{t("pay")}</button>
        )}
      </div>
    </div>
  );
}
