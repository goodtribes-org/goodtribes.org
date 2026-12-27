"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { setResponseHandled } from "../actions";

export type ResponseRow = {
  id: string;
  at: string;
  name: string | null;
  email: string | null;
  handled: boolean;
  erased: boolean;
  answers: { label: string; value: string | null }[];
};

export default function ResponseList({ rows, locale }: { rows: ResponseRow[]; locale: string }) {
  const t = useTranslations("ProjectForms");
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {rows.map((r) => (
        <li key={r.id} className="rounded-2xl border border-[#E4E4DF] bg-white p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="m-0 text-sm font-semibold text-dark-slate">
              {r.name || r.email ? (
                <>
                  {r.name}
                  {r.email && (
                    <a href={`mailto:${r.email}`} className="ml-2 font-normal text-muted-teal underline">
                      {r.email}
                    </a>
                  )}
                </>
              ) : (
                <span className="font-normal text-dark-slate/55">{r.erased ? t("erased") : t("anonymous")}</span>
              )}
            </p>
            <span className="text-xs text-dark-slate/50">{new Date(r.at).toLocaleString(locale === "en" ? "en-GB" : "sv-SE", { timeZone: "Europe/Stockholm", dateStyle: "medium", timeStyle: "short" })}</span>
          </div>
          <dl className="m-0 mt-3 flex flex-col gap-2">
            {r.answers.map((a, i) => (
              <div key={i}>
                <dt className="text-xs font-semibold text-dark-slate/55">{a.label}</dt>
                <dd className={`m-0 whitespace-pre-line text-sm ${a.value ? "text-dark-slate" : "text-dark-slate/40"}`}>{a.value ?? t("noAnswer")}</dd>
              </div>
            ))}
          </dl>
          {r.email && (
            <div className="mt-3 flex items-center gap-2">
              {r.handled && <span className="rounded-full bg-dry-sage/50 px-2 py-0.5 text-xs font-semibold text-dark-slate/60">{t("handled")}</span>}
              <button
                type="button"
                disabled={pending}
                onClick={() => start(async () => { await setResponseHandled(r.id, !r.handled); router.refresh(); })}
                className="text-sm text-dark-slate/60 underline hover:text-dark-slate disabled:opacity-60"
              >
                {r.handled ? t("markUnhandled") : t("markHandled")}
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
