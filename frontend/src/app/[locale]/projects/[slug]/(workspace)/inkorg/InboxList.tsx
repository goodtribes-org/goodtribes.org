"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import type { InboxItem } from "@/lib/projectInbox";
import { respondToJoinRequest } from "../../join-actions";
import { chooseOffer, declineOffer } from "../../first-task-actions";
import { setResponseHandled } from "../formular/actions";

// Per kind (a plain Omit over the union would merge the kinds into one).
type Serialized<T> = T extends InboxItem ? Omit<T, "at"> & { at: string } : never;
export type InboxRow = Serialized<InboxItem> & { waitingLong: boolean; fieldLabel?: string };

const DAY = 24 * 60 * 60 * 1000;

function Avatar({ name, image }: { name: string | null; image: string | null }) {
  if (image) return <img src={image} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />;
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-dry-sage/60 text-sm font-bold text-dark-slate/70">
      {(name ?? "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}

export default function InboxList({ slug, rows }: { slug: string; rows: InboxRow[] }) {
  const t = useTranslations("ProjectInbox");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Rows answered here disappear at once; the refresh brings the true list.
  const [done, setDone] = useState<Set<string>>(new Set());

  function act(row: InboxRow, run: () => Promise<unknown>) {
    setBusy(row.id);
    start(async () => {
      const res = await run();
      if (res && typeof res === "object" && "error" in res) {
        setErrors((e) => ({ ...e, [row.id]: String((res as { error: string }).error) }));
      } else {
        setDone((d) => new Set(d).add(row.id));
        router.refresh();
      }
      setBusy(null);
    });
  }

  const visible = rows.filter((r) => !done.has(r.id));
  if (visible.length === 0) return <p className="rounded-2xl border border-[#E4E4DF] bg-white p-6 text-sm text-dark-slate/60">{t("allDone")}</p>;

  const primary = "rounded-full bg-coral px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-coral/90 disabled:opacity-60";
  const secondary = "rounded-full border border-[#E4E4DF] bg-white px-3.5 py-1.5 text-sm font-semibold text-dark-slate hover:bg-dry-sage/30 disabled:opacity-60";

  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {visible.map((r) => {
        const days = Math.max(0, Math.floor((Date.now() - new Date(r.at).getTime()) / DAY));
        const name = r.who.name ?? t("someone");
        const disabled = pending && busy === r.id;
        return (
          <li key={`${r.kind}-${r.id}`} className="rounded-2xl border border-[#E4E4DF] bg-white p-4">
            <div className="flex items-start gap-3">
              <Avatar name={r.who.name} image={r.who.image} />
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[15px] text-dark-slate">
                  <span className="font-semibold">{name}</span>{" "}
                  {r.kind === "join" && t("join")}
                  {r.kind === "offer" && t.rich("offer", { task: r.task.title, b: (c) => <strong>{c}</strong> })}
                  {r.kind === "revision" && t.rich("revision", { field: r.fieldLabel ?? r.field, b: (c) => <strong>{c}</strong> })}
                  {r.kind === "reaction" && t.rich(r.reaction === "OBJECTION" ? "objection" : "question", { decision: r.decision, b: (c) => <strong>{c}</strong> })}
                  {r.kind === "form" && t.rich("form", { form: r.form.title, b: (c) => <strong>{c}</strong> })}
                </p>
                <p className="m-0 mt-0.5 text-xs text-dark-slate/50">
                  {t("daysAgo", { days })}
                  {r.waitingLong && <span className="ml-2 rounded-full bg-[#FEF3C7] px-2 py-0.5 font-semibold text-[#92400E]">{t("waitingLong")}</span>}
                </p>
                {r.kind === "join" && r.message && <p className="m-0 mt-2 whitespace-pre-line text-sm italic text-dark-slate/70">”{r.message}”</p>}
                {r.kind === "offer" && (r.answer || r.message) && (
                  <p className="m-0 mt-2 whitespace-pre-line text-sm italic text-dark-slate/70">”{[r.answer, r.message].filter(Boolean).join("\n")}”</p>
                )}
                {r.kind === "reaction" && r.text && <p className="m-0 mt-2 whitespace-pre-line text-sm italic text-dark-slate/70">”{r.text}”</p>}

                <div className="mt-3 flex flex-wrap gap-2">
                  {r.kind === "join" && (
                    <>
                      <button type="button" disabled={disabled} className={primary} onClick={() => act(r, () => respondToJoinRequest(r.id, "approved", slug))}>{t("accept")}</button>
                      <button type="button" disabled={disabled} className={secondary} onClick={() => act(r, () => respondToJoinRequest(r.id, "rejected", slug))}>{t("decline")}</button>
                    </>
                  )}
                  {r.kind === "offer" && (
                    <>
                      <button type="button" disabled={disabled} className={primary} onClick={() => act(r, () => chooseOffer(r.id))}>{t("giveTask")}</button>
                      <button type="button" disabled={disabled} className={secondary} onClick={() => act(r, () => declineOffer(r.id))}>{t("decline")}</button>
                    </>
                  )}
                  {r.kind === "revision" && <Link href={r.href} className={primary}>{t("review")}</Link>}
                  {r.kind === "reaction" && <Link href={r.href} className={primary}>{t("answer")}</Link>}
                  {r.kind === "form" && (
                    <>
                      <a href={`mailto:${r.email}`} className={primary}>{t("writeTo", { email: r.email })}</a>
                      <Link href={r.href} className={secondary}>{t("viewAnswer")}</Link>
                      <button type="button" disabled={disabled} className={secondary} onClick={() => act(r, () => setResponseHandled(r.id, true))}>{t("markHandled")}</button>
                    </>
                  )}
                </div>
                {r.kind === "join" && <p className="m-0 mt-2 text-xs text-dark-slate/45">{t("declineNoteJoin")}</p>}
                {r.kind === "offer" && <p className="m-0 mt-2 text-xs text-dark-slate/45">{t("declineNoteOffer")}</p>}
                {r.kind === "form" && <p className="m-0 mt-2 text-xs text-dark-slate/45">{t("formNote")}</p>}
                {errors[r.id] && <p className="m-0 mt-2 text-sm text-[#92400E]">{errors[r.id]}</p>}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
