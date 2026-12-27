"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { addWebhook, reenableWebhook, removeWebhook, testWebhook } from "./actions";

type Delivery = { id: string; event: string; ok: boolean; httpStatus: number | null; error: string | null; at: string };
type Hook = { id: string; url: string; events: string[]; disabled: boolean; failuresInRow: number; deliveries: Delivery[] };

export default function WebhookManager({ slug, max, events, hooks }: { slug: string; max: number; events: string[]; hooks: Hook[] }) {
  const t = useTranslations("OrgWebhooks");
  const [url, setUrl] = useState("");
  const [chosen, setChosen] = useState<string[]>(events);
  const [error, setError] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, boolean>>({});
  const [pending, start] = useTransition();

  const add = () =>
    start(async () => {
      setError(null);
      const r = await addWebhook(slug, url, chosen);
      if (r.ok) {
        setSecret(r.secret);
        setUrl("");
      } else setError(t(`error.${r.reason}`, { max }));
    });

  return (
    <div className="space-y-6">
      {secret && (
        <div className="rounded-xl border border-seagrass/40 bg-seagrass/5 p-4 text-sm">
          <p className="font-semibold text-dark-slate">{t("secretHeading")}</p>
          <p className="mt-1 text-dark-slate/70">{t("secretOnce")}</p>
          <code className="mt-2 block break-all rounded bg-white p-2 text-xs">{secret}</code>
          <button type="button" className="mt-2 text-xs underline" onClick={() => setSecret(null)}>{t("secretDone")}</button>
        </div>
      )}

      {hooks.length === 0 ? (
        <p className="text-sm text-dark-slate/60">{t("none")}</p>
      ) : (
        <ul className="space-y-3">
          {hooks.map((h) => (
            <li key={h.id} className="rounded-xl border border-dark-slate/10 bg-white p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <code className="break-all text-dark-slate">{h.url}</code>
                {h.disabled && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">{t("disabled")}</span>}
              </div>
              <p className="mt-1 text-xs text-dark-slate/60">{h.events.map((e) => t(`event.${e.replace(".", "_")}`)).join(" · ")}</p>
              <div className="mt-3 flex flex-wrap gap-3 text-xs">
                <button type="button" disabled={pending} className="rounded-full border border-dark-slate/20 px-3 py-1" onClick={() => start(async () => { const ok = await testWebhook(slug, h.id); setTestResult((s) => ({ ...s, [h.id]: ok })); })}>{t("test")}</button>
                {h.disabled && <button type="button" disabled={pending} className="rounded-full border border-dark-slate/20 px-3 py-1" onClick={() => start(() => reenableWebhook(slug, h.id))}>{t("enable")}</button>}
                <button type="button" disabled={pending} className="rounded-full px-3 py-1 text-red-700" onClick={() => { if (confirm(t("confirmRemove"))) start(() => removeWebhook(slug, h.id)); }}>{t("remove")}</button>
                {h.id in testResult && <span className={testResult[h.id] ? "text-seagrass" : "text-red-700"}>{testResult[h.id] ? t("testOk") : t("testFailed")}</span>}
              </div>
              {h.deliveries.length > 0 && (
                <ul className="mt-3 space-y-1 border-t border-dark-slate/10 pt-2 text-xs text-dark-slate/70">
                  {h.deliveries.map((d) => (
                    <li key={d.id}>
                      <span className={d.ok ? "text-seagrass" : "text-red-700"}>{d.ok ? "✓" : "✕"}</span> {new Date(d.at).toLocaleString("sv-SE", { timeZone: "Europe/Stockholm" })} · {d.event} · {d.httpStatus ?? d.error}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}

      {hooks.length < max && (
        <div className="rounded-xl border border-dark-slate/10 bg-white p-4 text-sm">
          <h2 className="font-semibold text-dark-slate">{t("addHeading")}</h2>
          <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" className="mt-3 w-full rounded-lg border border-dark-slate/20 px-3 py-2" />
          <fieldset className="mt-3 space-y-1">
            {events.map((e) => (
              <label key={e} className="flex items-center gap-2">
                <input type="checkbox" checked={chosen.includes(e)} onChange={(ev) => setChosen((c) => (ev.target.checked ? [...c, e] : c.filter((x) => x !== e)))} />
                {t(`event.${e.replace(".", "_")}`)}
              </label>
            ))}
          </fieldset>
          {error && <p className="mt-2 text-red-700">{error}</p>}
          <button type="button" disabled={pending || !url} onClick={add} className="mt-3 rounded-full bg-seagrass px-4 py-2 font-semibold text-white disabled:opacity-50">{t("add")}</button>
        </div>
      )}
    </div>
  );
}
