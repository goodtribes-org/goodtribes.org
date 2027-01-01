"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { changeMemberRole, changeOwnApproval, removeMember } from "@/app/[locale]/projects/[slug]/member-actions";
import AddOrInviteMember from "@/app/[locale]/projects/[slug]/AddOrInviteMember";
import { LINKED } from "@/components/ekonomi/parts";
import { LIGHT } from "@/components/resan/styles";
import { WriteTo } from "@/components/teamet/buttons";
import { Link, useRouter } from "@/i18n/navigation";
import type { ProjectRole } from "@/lib/authz";

/** One person's role, changed at once, and the way out of the project. */
export function PersonRole({ projectId, slug, userId, name, email, role, self, mayFound, person, own }: { projectId: string; slug: string; userId: string; name: string; email: string; role: ProjectRole; self: boolean; /** Only a founder makes another founder. */ mayFound: boolean; /** Not one of the agents. */ person: boolean; /** Who approves their own tasks (#1113); null for agents and followers. */ own: { owner: boolean; has: boolean; mayChange: boolean } | null }) {
  const t = useTranslations("OnePlace.roles");
  const tSet = useTranslations("OnePlace.settings");
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saved" | "failed">("idle");
  const [pending, start] = useTransition();
  const run = (action: () => Promise<void>) => start(async () => { try { await action(); setState("saved"); router.refresh(); } catch { setState("failed"); setPicked(role); setOwnPicked(!!own?.has); } });
  const founder = role === "FOUNDER";
  // Shown at once; back to what holds if it can't be saved.
  const [picked, setPicked] = useState(role);
  const [ownPicked, setOwnPicked] = useState(!!own?.has);
  return (
    <div className="max-w-[720px] text-[17px] leading-relaxed">
      {self && <p className="m-0">{t("self")}</p>}
      {person && <p className="m-0 break-words"><a href={`mailto:${email}`} className={LINKED}>{email}</a></p>}
      {founder ? (
        <p className="m-0 mt-3">{t("isFounder")} <Link href={`/projects/${slug}/edit#avsluta`} className={LINKED}>{t("toHandOver")}</Link></p>
      ) : (
        <>
          <fieldset disabled={pending} className="m-0 mt-4 border-0 p-0">
            <legend className="p-0 font-semibold">{t("role", { name })}</legend>
            <div className="mt-2 divide-y divide-dark-slate/15 border-y border-dark-slate/15">
              {(["ADMIN", "MEMBER", "FOLLOWER"] as const).map((r) => (
                <label key={r} className="flex min-h-14 cursor-pointer items-start gap-3 py-3">
                  <input type="radio" name={`roll-${userId}`} checked={picked === r} onChange={() => { if (!self || window.confirm(t("selfAsk"))) { setPicked(r); run(() => changeMemberRole(projectId, userId, r, slug)); } }} className="mt-1 h-5 w-5 shrink-0 accent-[var(--c)]" />
                  <span><b className="block font-semibold">{t(r)}</b><span className="block text-[16px]">{t(`${r}_what`)}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          {mayFound && !self && person && role !== "FOLLOWER" && (
            <div className="mt-5"><button type="button" disabled={pending} onClick={() => { if (window.confirm(t("founderAsk", { name }))) run(() => changeMemberRole(projectId, userId, "FOUNDER", slug)); }} className={`${LIGHT} disabled:opacity-60`}>{t("founder")}</button><p className="m-0 mt-2 text-[16px]">{t("founderWhat")}</p></div>
          )}
        </>
      )}
      {own && (own.mayChange ? (
        <label className="mt-5 flex min-h-14 cursor-pointer items-start gap-3 border-y border-dark-slate/15 py-3">
          <input type="checkbox" checked={ownPicked} disabled={pending} onChange={(e) => { const give = e.target.checked; setOwnPicked(give); run(async () => { if (!(await changeOwnApproval(projectId, userId, give, slug)).ok) throw new Error(); }); }} className="mt-1 h-5 w-5 shrink-0 accent-[var(--c)]" />
          <span><b className="block font-semibold">{t("own")}</b><span className="block text-[16px]">{t("ownWhat", { name })}</span></span>
        </label>
      ) : (
        <p className="m-0 mt-5">{t(own.owner ? "ownFounder" : own.has ? "ownHas" : "ownNot")}</p>
      ))}
      {!self && (
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 text-[16px]">
          {person && <WriteTo userId={userId} name={name} />}
          {!founder && <button type="button" disabled={pending} onClick={() => { if (window.confirm(t("removeAsk", { name }))) run(() => removeMember(projectId, userId, slug)); }} className="min-h-11 font-semibold text-[#A83A00] underline underline-offset-4 disabled:opacity-60">{t("remove")}</button>}
        </div>
      )}
      <p role="status" className="m-0 mt-3 text-[16px] font-semibold">{state === "idle" || pending ? "" : tSet(state)}</p>
    </div>
  );
}

export function Invite({ projectId, slug }: { projectId: string; slug: string }) {
  const t = useTranslations("OnePlace.roles");
  const router = useRouter();
  return <div className="max-w-[720px]"><p className="m-0 mb-4 text-[17px] leading-relaxed">{t("inviteText")}</p><AddOrInviteMember projectId={projectId} slug={slug} onAdded={() => router.refresh()} /></div>;
}
