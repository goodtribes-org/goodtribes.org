"use client";

// "Våra medarbetare" (PRD 4h): members who chose to be shown, with what they
// do in projects — marked when it's on the organisation's time. A member also
// makes their own choices here; nobody else can make them for them.

import { useOptimistic, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { PROJECT_PHASE_COLOR } from "@/lib/projectPhase";
import { setShowOnOrgPage, setWorkTime } from "./people-actions";

export type PersonView = {
  id: string; name: string | null; showProfile: boolean;
  projects: { slug: string; title: string; phase: string; onWorkTime: boolean; latestDone: string | null }[];
};
export type MyChoices = {
  showOnPage: boolean;
  projects: { id: string; title: string; onWorkTime: boolean; otherOrg: boolean }[];
} | null;

function initials(name: string) {
  return name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

export default function OrgPeople({ slug, orgName, people, mine }: {
  slug: string; orgName: string; people: PersonView[]; mine: MyChoices;
}) {
  const t = useTranslations("OrgPeople");
  const tPhase = useTranslations("ProjectPhase");
  if (!people.length && !mine) return null;
  return (
    <section>
      <h2 className={`${newHomeDisplayFont.className} text-[32px] font-extrabold leading-tight`}>{t("heading")}</h2>
      <p className="mb-5 mt-1 text-lg text-[#4A514D]">{t("intro", { name: orgName })}</p>
      {mine && <MyChoicesBox slug={slug} orgName={orgName} mine={mine} />}
      {!people.length ? (
        <p className="text-base text-[#4A514D]">{t("empty")}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {people.map((p) => {
            const name = p.name ?? t("anonymous");
            return (
              <article key={p.id} className="rounded-[20px] border border-[#DEE1DD] bg-white p-4">
                <div className="mb-2 flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted-teal/30 text-[15px] font-bold text-dark-slate">{initials(name)}</span>
                  {p.showProfile
                    ? <Link href={`/members/${p.id}`} className="font-semibold text-dark-slate hover:underline">{name}</Link>
                    : <span className="font-semibold text-dark-slate">{name}</span>}
                </div>
                {p.projects.length === 0 ? (
                  <p className="text-[15px] text-[#4A514D]">{t("noProjects")}</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {p.projects.map((pr) => (
                      <li key={pr.slug} className="text-base">
                        <p className="flex flex-wrap items-center gap-1.5">
                          <Link href={`/projects/${pr.slug}`} className="font-medium text-dark-slate hover:underline">{pr.title}</Link>
                          <span className={`rounded px-1.5 py-0.5 text-sm ${PROJECT_PHASE_COLOR[pr.phase] ?? ""}`}>{tPhase(pr.phase)}</span>
                          {pr.onWorkTime && <span className="rounded bg-coral/10 px-1.5 py-0.5 text-sm font-semibold text-coral">{t("onWorkTime")}</span>}
                        </p>
                        {pr.latestDone && <p className="text-[15px] text-[#4A514D]">{t("latestDone", { title: pr.latestDone })}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function MyChoicesBox({ slug, orgName, mine }: { slug: string; orgName: string; mine: NonNullable<MyChoices> }) {
  const t = useTranslations("OrgPeople");
  const [, start] = useTransition();
  // Ticks show at once; the server's answer replaces them when it arrives.
  const [view, setView] = useOptimistic(mine, (cur, patch: { show?: boolean; project?: { id: string; on: boolean } }) => ({
    showOnPage: patch.show ?? cur.showOnPage,
    projects: cur.projects.map((p) => (patch.project && p.id === patch.project.id ? { ...p, onWorkTime: patch.project.on, otherOrg: patch.project.on ? false : p.otherOrg } : p)),
  }));
  return (
    <div className="mb-4 rounded-lg border border-dashed border-muted-teal/60 bg-dry-sage/20 p-4 text-base">
      <p className="mb-2 font-semibold text-dark-slate">{t("myHeading")}</p>
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-0.5" checked={view.showOnPage}
          onChange={(e) => { const v = e.target.checked; start(async () => { setView({ show: v }); await setShowOnOrgPage(slug, v); }); }} />
        <span>{t("showMe", { name: orgName })}<span className="block text-[15px] text-[#4A514D]">{t("showMeHint")}</span></span>
      </label>
      {view.projects.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-[15px] font-semibold text-dark-slate/70">
            {t("workTimeHeading", { name: orgName })}
            {view.projects.some((p) => p.onWorkTime) && ` · ${t("workTimeCount", { count: view.projects.filter((p) => p.onWorkTime).length })}`}
          </summary>
          <ul className="mt-1 flex flex-col gap-1">
            {view.projects.map((p) => (
              <li key={p.id}>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={p.onWorkTime}
                    onChange={(e) => { const v = e.target.checked; start(async () => { setView({ project: { id: p.id, on: v } }); await setWorkTime(slug, p.id, v); }); }} />
                  <span>{p.title}</span>
                  {p.otherOrg && <span className="text-sm text-[#4A514D]">{t("otherOrg")}</span>}
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
