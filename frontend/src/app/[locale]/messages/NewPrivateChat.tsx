"use client";

import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { UserPlus, X } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { createGroupChat, openDirectMessage, searchUsersForDm } from "./actions";
import { Face, field, muted, primary, quiet } from "./style";

type Person = { id: string; name: string | null; image: string | null };

// A private conversation starts from a person, never from a project (#970).
// One person makes a conversation for two, more make a group.
export function NewPrivateChat() {
  const t = useTranslations("Forum");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Person[] | null>(null);
  const [chosen, setChosen] = useState<Person[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();

  useEffect(() => {
    if (!query.trim()) { setHits(null); return; }
    let on = true;
    const wait = setTimeout(() => searchUsersForDm(query).then((r) => on && setHits(r)).catch(() => on && setHits([])), 200);
    return () => { on = false; clearTimeout(wait); };
  }, [query]);

  const close = () => { setOpen(false); setQuery(""); setChosen([]); setFailed(false); };
  const begin = () => start(async () => {
    setFailed(false);
    try {
      const { roomId } = chosen.length === 1 ? await openDirectMessage(chosen[0].id) : await createGroupChat(chosen.map((p) => p.id));
      close();
      router.push(`/messages/${roomId}`);
      router.refresh();
    } catch { setFailed(true); }
  });

  if (!open) return <button type="button" onClick={() => setOpen(true)} className={`${quiet} mt-3 shrink-0`}><UserPlus className="h-4 w-4" aria-hidden /> {t("talkToSomeone")}</button>;
  return (
    <div className="mt-3 shrink-0 rounded-[20px] bg-[#EEF4F0] p-3" onKeyDown={(e) => e.key === "Escape" && close()}>
      <label className="block text-base font-semibold text-dark-slate">
        {t("who")}
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("whoPlaceholder")} className={`${field} mt-1 font-normal`} />
      </label>
      {chosen.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {chosen.map((p) => (
            <li key={p.id}><button type="button" onClick={() => setChosen((c) => c.filter((x) => x.id !== p.id))} aria-label={t("removePerson", { name: p.name ?? "?" })} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white pl-1 pr-2.5 text-[15px] font-semibold text-dark-slate"><Face name={p.name} image={p.image} size={28} /> {p.name} <X className="h-4 w-4" aria-hidden /></button></li>
          ))}
        </ul>
      )}
      {hits && (
        <ul className="mt-2 max-h-56 overflow-y-auto">
          {hits.filter((h) => !chosen.some((c) => c.id === h.id)).map((p) => (
            <li key={p.id}><button type="button" onClick={() => { setChosen((c) => [...c, p]); setQuery(""); }} className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2 text-left text-base text-dark-slate hover:bg-white"><Face name={p.name} image={p.image} size={32} /> {p.name ?? "?"}</button></li>
          ))}
          {hits.length === 0 && <li className={`px-2 py-2 text-[15px] ${muted}`}>{t("nobodyFound")}</li>}
        </ul>
      )}
      {failed && <p role="alert" className="mt-2 text-[15px] font-semibold text-watermelon">{t("failed")}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={chosen.length === 0 || busy} onClick={begin} className={primary}>{t("beginTalking")}</button>
        <button type="button" onClick={close} className={quiet}>{t("cancel")}</button>
      </div>
    </div>
  );
}
