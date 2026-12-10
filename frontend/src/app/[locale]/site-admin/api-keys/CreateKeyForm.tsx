"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { API_KEY_LIFETIMES } from "@/lib/apiKeyRules";
import { createApiKeyAction } from "./actions";

// Makes a key and shows it once: it can't be read back after this. An agent
// key (#635) names the role it works as.
export default function CreateKeyForm({ roles }: { roles: { key: string; label: string }[] }) {
  const t = useTranslations("ApiKeysAdminPage");
  const [name, setName] = useState("");
  const [days, setDays] = useState<number>(90);
  const [role, setRole] = useState<string>("");
  const [madeFor, setMadeFor] = useState<string | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  if (key) {
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-5">
        <p className="font-semibold text-dark-slate">{t("newKeyTitle")}</p>
        <p className="mt-1 text-sm text-dark-slate/70">{t("newKeyHelp")}</p>
        {madeFor && <p className="mt-1 text-sm text-dark-slate/70">{t("agentHelp", { role: madeFor })}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code data-testid="new-api-key" className="min-w-0 flex-1 break-all rounded-md border border-amber-200 bg-white px-3 py-2 font-mono text-sm text-dark-slate">
            {key}
          </code>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(key).then(() => setCopied(true));
            }}
            className="rounded-md bg-dark-slate px-3 py-2 text-sm font-medium text-white hover:bg-dark-slate/90"
          >
            {copied ? t("copied") : t("copy")}
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            setKey(null);
            setName("");
            setMadeFor(null);
            setCopied(false);
          }}
          className="mt-4 text-sm font-medium text-dark-slate underline"
        >
          {t("done")}
        </button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-lg border border-muted-teal/40 bg-white p-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await createApiKeyAction(name, days, role || null);
          if ("key" in res) {
            setKey(res.key);
            setMadeFor(roles.find((r) => r.key === role)?.label ?? null);
          }
          else setError(t("errorName"));
        });
      }}
    >
      <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-sm text-dark-slate">
        {t("nameLabel")}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("namePlaceholder")}
          maxLength={100}
          className="rounded-md border border-muted-teal/50 px-3 py-2"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm text-dark-slate">
        {t("kindLabel")}
        <select value={role} onChange={(e) => setRole(e.target.value)} className="rounded-md border border-muted-teal/50 px-3 py-2">
          <option value="">{t("kindAdmin")}</option>
          {roles.map((r) => (
            <option key={r.key} value={r.key}>
              {t("kindAgent", { role: r.label })}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm text-dark-slate">
        {t("lifetimeLabel")}
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-md border border-muted-teal/50 px-3 py-2">
          {API_KEY_LIFETIMES.map((d) => (
            <option key={d} value={d}>
              {t("days", { n: d })}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={pending || !name.trim()} className="rounded-md bg-coral px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {t("create")}
      </button>
      {error && <p className="w-full text-sm text-red-700">{error}</p>}
    </form>
  );
}
