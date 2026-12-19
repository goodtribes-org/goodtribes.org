"use client";

import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { MAX_RESOURCE_DETAIL, MAX_RESOURCE_OFFER, MAX_RESOURCE_TITLE, MAX_RESOURCE_WHEN } from "@/lib/projectResources";
import { deleteResourceNeed, moveResourceNeed, offerResource, saveResourceNeed, setResourceNeedFulfilled } from "./resource-actions";

// Resurser under Stöd (#400): the things the project takes in or borrows.
// Visitors offer something with "Jag kan bidra"; leads write the needs, see
// the offers under each and close a need when it's solved.

export type ResourceOfferView = { id: string; name: string; userId: string; showProfile: boolean; message: string; when: string };
export type ResourceNeedView = { id: string; title: string; detail: string | null; when: string | null; offers: ResourceOfferView[] | null; myOffer: boolean };

const LINE = "#E4E4DF";
const SUBTLE = "#6B726E";
const field = "w-full rounded-xl border bg-white px-3 py-2 text-[15px] text-dark-slate outline-none focus:border-[#CFCBC2]";
const KNOWN_ERRORS = new Set(["empty", "tooLong", "login", "notFound", "forbidden"]);

function useErrorText() {
  const t = useTranslations("ProjectConversation");
  return (e: string) => (KNOWN_ERRORS.has(e) ? t(`error.${e}` as "error.empty") : e);
}

function NeedEditor({ slug, need, onDone }: { slug: string; need: { id: string | null; title: string; detail: string; when: string }; onDone: () => void }) {
  const t = useTranslations("ProjectPublic");
  const tc = useTranslations("ProjectConversation");
  const errorText = useErrorText();
  const router = useRouter();
  const [title, setTitle] = useState(need.title);
  const [detail, setDetail] = useState(need.detail);
  const [when, setWhen] = useState(need.when);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2 rounded-2xl border bg-[#FBFAF7] p-4" style={{ borderColor: LINE }}>
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={MAX_RESOURCE_TITLE} placeholder={t("resourceTitlePlaceholder")} className={field} style={{ borderColor: LINE }} />
      <textarea value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={MAX_RESOURCE_DETAIL} rows={3} placeholder={t("resourceDetailPlaceholder")} className={field} style={{ borderColor: LINE }} />
      <input value={when} onChange={(e) => setWhen(e.target.value)} maxLength={MAX_RESOURCE_WHEN} placeholder={t("resourceWhenPlaceholder")} className={field} style={{ borderColor: LINE }} />
      {error && <p className="m-0 text-xs text-[#C8553D]">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className="rounded-xl px-3 py-1.5 text-sm font-semibold" style={{ color: SUBTLE }}>{tc("cancel")}</button>
        <button
          type="button"
          disabled={pending || !title.trim()}
          onClick={() =>
            start(async () => {
              const r = await saveResourceNeed(slug, { id: need.id, title, detail, when });
              if ("error" in r) return setError(errorText(r.error));
              onDone();
              router.refresh();
            })
          }
          className="rounded-xl bg-coral px-4 py-1.5 text-sm font-bold text-white disabled:opacity-50"
        >
          {tc("save")}
        </button>
      </div>
    </div>
  );
}

function OfferForm({ slug, needId, onDone }: { slug: string; needId: string; onDone: (sent: boolean) => void }) {
  const t = useTranslations("ProjectPublic");
  const tc = useTranslations("ProjectConversation");
  const errorText = useErrorText();
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="mt-3 space-y-2">
      <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_RESOURCE_OFFER} rows={3} placeholder={t("resourceOfferPlaceholder")} className={field} style={{ borderColor: LINE }} />
      {error && <p className="m-0 text-xs text-[#C8553D]">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => onDone(false)} className="rounded-xl px-3 py-1.5 text-sm font-semibold" style={{ color: SUBTLE }}>{tc("cancel")}</button>
        <button
          type="button"
          disabled={pending || !text.trim()}
          onClick={() =>
            start(async () => {
              const r = await offerResource(slug, needId, text);
              if ("error" in r) return setError(errorText(r.error));
              onDone(true);
              router.refresh();
            })
          }
          className="rounded-xl bg-seagrass px-4 py-1.5 text-sm font-bold text-white disabled:opacity-50"
        >
          {t("resourceSend")}
        </button>
      </div>
    </div>
  );
}

export default function ResourcesColumn({
  slug,
  needs,
  fulfilled,
  isLead,
  loggedIn,
  loginHref,
}: {
  slug: string;
  needs: ResourceNeedView[];
  fulfilled: { id: string; title: string }[];
  isLead: boolean;
  loggedIn: boolean;
  loginHref: string;
}) {
  const t = useTranslations("ProjectPublic");
  const tc = useTranslations("ProjectConversation");
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [offering, setOffering] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<unknown>) => start(async () => { await fn(); router.refresh(); });
  const small = "rounded-lg px-2 py-1 text-xs font-semibold text-dark-slate/60 hover:bg-[#F3F1EC] hover:text-dark-slate disabled:opacity-40";

  return (
    <div className="mt-4">
      {needs.length === 0 && !isLead && (
        <div className="rounded-2xl border border-[#E4E4DF] bg-white p-4">
          <p className="m-0 text-sm text-dark-slate/70">{t("resourcesText")}</p>
          <Link href={`/projects/${slug}/kommentarer`} className="mt-3 inline-block rounded-xl border border-[#E4E4DF] px-4 py-2 text-sm font-semibold text-dark-slate hover:bg-[#F6F6F3]">{t("offerSomething")}</Link>
        </div>
      )}
      {needs.length === 0 && isLead && editing !== "new" && <p className="m-0 text-sm text-dark-slate/60">{t("resourceEmptyLead")}</p>}

      <ul className="m-0 list-none space-y-3 p-0">
        {needs.map((n, i) =>
          editing === n.id ? (
            <li key={n.id}><NeedEditor slug={slug} need={{ id: n.id, title: n.title, detail: n.detail ?? "", when: n.when ?? "" }} onDone={() => setEditing(null)} /></li>
          ) : (
            <li key={n.id} id={`resurs-${n.id}`} className="scroll-mt-28 rounded-2xl border border-[#E4E4DF] bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="m-0 font-semibold leading-snug text-dark-slate">{n.title}</p>
                {n.when && <span className="shrink-0 rounded-full bg-[#F3F1EC] px-2 py-0.5 text-[11px] text-dark-slate/65">{n.when}</span>}
              </div>
              {n.detail && <p className="m-0 mt-1 whitespace-pre-line text-sm text-dark-slate/70">{n.detail}</p>}

              {sentTo === n.id ? (
                <p className="m-0 mt-3 text-sm font-semibold text-seagrass">{t("resourceThanks")}</p>
              ) : offering === n.id ? (
                <OfferForm slug={slug} needId={n.id} onDone={(sent) => { setOffering(null); if (sent) setSentTo(n.id); }} />
              ) : n.myOffer ? (
                <p className="m-0 mt-3 text-sm text-seagrass">✓ {t("resourceYouOffered")}</p>
              ) : loggedIn ? (
                <button type="button" onClick={() => setOffering(n.id)} className="mt-3 rounded-xl border border-[#E4E4DF] px-3 py-1.5 text-sm font-semibold text-dark-slate hover:bg-[#F6F6F3]">{t("resourceCanHelp")}</button>
              ) : (
                <Link href={loginHref} className="mt-3 inline-block rounded-xl border border-[#E4E4DF] px-3 py-1.5 text-sm font-semibold text-dark-slate hover:bg-[#F6F6F3]">{t("resourceCanHelp")}</Link>
              )}

              {isLead && (
                <div className="mt-3 border-t border-[#EFECE5] pt-3">
                  <p className="m-0 text-xs font-bold uppercase tracking-[0.06em] text-dark-slate/50">{n.offers && n.offers.length > 0 ? t("resourceOffers", { count: n.offers.length }) : t("resourceNoOffers")}</p>
                  {n.offers && n.offers.length > 0 && (
                    <ul className="m-0 mt-2 list-none space-y-2 p-0">
                      {n.offers.map((o) => (
                        <li key={o.id} className="rounded-lg bg-[#FBFAF7] px-3 py-2 text-sm">
                          <p className="m-0 text-xs text-dark-slate/55">
                            {o.showProfile ? <Link href={`/members/${o.userId}`} className="font-semibold text-dark-slate hover:underline">{o.name}</Link> : <span className="font-semibold text-dark-slate">{o.name}</span>} · {o.when}
                          </p>
                          <p className="m-0 mt-0.5 whitespace-pre-line text-dark-slate/80">{o.message}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1">
                    <button type="button" disabled={pending || i === 0} onClick={() => act(() => moveResourceNeed(slug, n.id, -1))} className={small} aria-label={t("moveUp")}>↑</button>
                    <button type="button" disabled={pending || i === needs.length - 1} onClick={() => act(() => moveResourceNeed(slug, n.id, 1))} className={small} aria-label={t("moveDown")}>↓</button>
                    <button type="button" onClick={() => setEditing(n.id)} className={small}>{tc("edit")}</button>
                    <button type="button" disabled={pending} onClick={() => act(() => setResourceNeedFulfilled(slug, n.id, true))} className={small}>✓ {t("resourceDone")}</button>
                    <button type="button" disabled={pending} onClick={() => { if (confirm(t("resourceDeleteConfirm"))) act(() => deleteResourceNeed(slug, n.id)); }} className={`${small} hover:text-[#C8553D]`}>{tc("remove")}</button>
                  </div>
                </div>
              )}
            </li>
          ),
        )}
      </ul>

      {isLead && (
        <div className="mt-3">
          {editing === "new" ? (
            <NeedEditor slug={slug} need={{ id: null, title: "", detail: "", when: "" }} onDone={() => setEditing(null)} />
          ) : (
            <button type="button" onClick={() => setEditing("new")} className="w-full rounded-2xl border-2 border-dashed border-[#DDD9D0] px-4 py-3 text-sm font-semibold text-dark-slate/70 hover:bg-[#F6F6F3]">{t("resourceAdd")}</button>
          )}
          {fulfilled.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-semibold text-dark-slate/60">{t("resourceFulfilled", { count: fulfilled.length })}</summary>
              <ul className="m-0 mt-2 list-none space-y-1.5 p-0">
                {fulfilled.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-2 rounded-lg bg-[#FBFAF7] px-3 py-2 text-sm">
                    <span className="min-w-0 text-dark-slate/70 line-through">{f.title}</span>
                    <button type="button" disabled={pending} onClick={() => act(() => setResourceNeedFulfilled(slug, f.id, false))} className={small}>{t("resourceReopen")}</button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
