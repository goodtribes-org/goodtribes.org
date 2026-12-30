"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { getSdgSuggestions } from "@/app/[locale]/projects/new/actions";
import { deleteProject } from "@/app/[locale]/projects/[slug]/leave-actions";
import { markProjectAbandoned, transferOwnership, unmarkProjectAbandoned } from "@/app/[locale]/projects/[slug]/ownership-actions";
import { advanceProjectPhase, requestInvoicing, updateGithubColumnMap } from "@/app/[locale]/projects/[slug]/(workspace)/edit/actions";
import OptionalImageField from "@/app/[locale]/projects/[slug]/(workspace)/edit/OptionalImageField";
import { saveProjectPart } from "@/app/[locale]/projects/[slug]/(workspace)/edit/part-actions";
import RestartPhase from "@/app/[locale]/projects/[slug]/(workspace)/edit/RestartPhase";
import FileUpload from "@/components/FileUpload";
import RichTextEditor from "@/components/RichTextEditor";
import { SdgIcon } from "@/components/SdgIcon";
import { HINT, INPUT, LABEL, LINKED } from "@/components/ekonomi/parts";
import { DISPLAY, LIGHT, MAIN } from "@/components/resan/styles";
import { Link, useRouter } from "@/i18n/navigation";
import { CATEGORIES } from "@/lib/categories";
import { columnForStatus } from "@/lib/githubColumnMap";
import { COLUMN_LABEL_KEYS, COLUMNS } from "@/lib/kanbanColumns";
import { phasePath } from "@/lib/projectMenu";
import { getNextPhase, type ProjectPhaseValue } from "@/lib/projectPhase";
import type { SettingsPart } from "@/lib/projectSettingsRules";
import { SDG_NUMBERS, sdgLabelsFor } from "@/lib/sdg";
import { MAX_NEW_SKILLS_PER_SAVE, MAX_SKILL_NAME_LENGTH } from "@/lib/skillLimits";
import { MAX_VISION } from "@/lib/storyRules";

const TEXT = "m-0 max-w-[62ch] text-[17px] leading-relaxed";
const BAD = "m-0 text-[16px] font-semibold text-[#A83A00]";

/** One part's own form and its Spara. Only this part's fields are sent. touched: something changed that isn't an ordinary field. */
function PartForm({ slug, part, touched = 0, busy = false, ask, children }: { slug: string; part: SettingsPart; touched?: number; busy?: boolean; /** A question before it is saved, or null. */ ask?: (form: FormData) => string | null; children: ReactNode }) {
  const t = useTranslations("OnePlace.settings");
  const router = useRouter();
  const [state, setState] = useState<"clean" | "dirty" | "saved" | "failed" | "needTitle" | "githubBad">("clean");
  const [pending, start] = useTransition();
  useEffect(() => { if (touched) setState("dirty"); }, [touched]);
  const dirty = state !== "clean" && state !== "saved";
  // Leaving the site with something unsaved asks first.
  useEffect(() => {
    if (!dirty) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [dirty]);
  return (
    <form
      className="max-w-[720px] flex flex-col gap-6"
      onChange={() => setState("dirty")}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget), question = ask?.(form);
        if (question && !window.confirm(question)) return;
        start(async () => {
          const res = await saveProjectPart(slug, part, form).catch(() => ({ error: "failed" as const }));
          if ("ok" in res) { setState("saved"); router.refresh(); } else setState(res.error === "title" ? "needTitle" : res.error === "github" ? "githubBad" : "failed");
        });
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="submit" disabled={pending || busy} className={`${MAIN} disabled:opacity-60`}>{pending ? t("saving") : t("save")}</button>
        <p role="status" className={state === "clean" || state === "dirty" || state === "saved" ? "m-0 text-[16px]" : BAD}>{pending || state === "clean" ? "" : state === "dirty" ? t("unsaved") : t(state)}</p>
      </div>
    </form>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return <div><label htmlFor={id} className={LABEL}>{label}</label>{hint && <p id={`${id}-hint`} className={HINT}>{hint}</p>}{children}</div>;
}

export function TextPart({ slug, initial }: { slug: string; initial: { title: string; slogan: string | null; summary: string | null; description: string | null; vision: string | null } }) {
  const t = useTranslations("OnePlace.settings");
  const [story, setStory] = useState(initial.description ?? "");
  const [touched, setTouched] = useState(0);
  return (
    <PartForm slug={slug} part="text" touched={touched}>
      <Field id="titel" label={t("name")}><input id="titel" name="title" required defaultValue={initial.title} className={INPUT} /></Field>
      <Field id="slogan" label={t("slogan")} hint={t("sloganHint")}><input id="slogan" name="slogan" defaultValue={initial.slogan ?? ""} aria-describedby="slogan-hint" className={INPUT} /></Field>
      <Field id="kort" label={t("summary")} hint={t("summaryHint")}><textarea id="kort" name="summary" rows={3} defaultValue={initial.summary ?? ""} aria-describedby="kort-hint" className={INPUT} /></Field>
      <div role="group" aria-labelledby="berattelsen">
        <p id="berattelsen" className={`${LABEL} m-0`}>{t("story")}</p><p className={`${HINT} mb-2`}>{t("storyHint")}</p>
        <input type="hidden" name="description" value={story} />
        <div data-editor><RichTextEditor content={story} onChange={(html) => { if (html !== story) { setStory(html); setTouched((n) => n + 1); } }} /></div>
      </div>
      <Field id="vision" label={t("vision")} hint={t("visionHint")}><textarea id="vision" name="vision" rows={4} maxLength={MAX_VISION} defaultValue={initial.vision ?? ""} aria-describedby="vision-hint" className={INPUT} /></Field>
    </PartForm>
  );
}

export function PicturesPart({ slug, imageUrl, coverImageUrl, logoUrl }: { slug: string; imageUrl: string | null; coverImageUrl: string | null; logoUrl: string | null }) {
  const t = useTranslations("OnePlace.settings");
  const tOld = useTranslations("EditProjectForm");
  const [main, setMain] = useState(imageUrl ?? "");
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(0);
  return (
    <PartForm slug={slug} part="pictures" touched={touched} busy={busy}>
      <div>
        <p className={`${LABEL} m-0`}>{t("cover")}</p><p className={`${HINT} mb-3`}>{t("coverHint")}</p>
        <div className="flex [&>div]:items-start"><FileUpload visibility="public" accept="image/*" currentImageUrl={imageUrl ?? undefined} previewClassName="aspect-[3/2] w-full max-w-[360px] rounded-2xl" onBusy={setBusy} onUpload={(url) => { setMain(url); setTouched((n) => n + 1); }} /></div>
        <input type="hidden" name="imageUrl" value={main} />
      </div>
      <OptionalImageField kind="logo" initialUrl={logoUrl} hint={tOld("logoHint")} onBusy={setBusy} onChange={() => setTouched((n) => n + 1)} />
      <OptionalImageField kind="background" initialUrl={coverImageUrl} hint={tOld(main ? "backgroundHint" : "backgroundHintNoImage")} onBusy={setBusy} onChange={() => setTouched((n) => n + 1)} />
    </PartForm>
  );
}

export function AboutPart({ slug, projectId, story, orgs, orgId, category, tags, goals }: { slug: string; projectId: string; story: string; orgs: { id: string; name: string }[]; orgId: string | null; category: string | null; tags: string[]; goals: number[] }) {
  const t = useTranslations("OnePlace.settings");
  const names = sdgLabelsFor(useLocale());
  const [picked, setPicked] = useState(goals);
  const [why, setWhy] = useState("");
  const [touched, setTouched] = useState(0);
  const [reading, start] = useTransition();
  const suggest = () => start(async () => {
    const res = await getSdgSuggestions(story, projectId).catch(() => null);
    if (!res) return setWhy(t("failed"));
    setPicked(res.goals); setWhy(res.reasoning); setTouched((n) => n + 1);
  });
  return (
    <PartForm slug={slug} part="about" touched={touched}>
      <Field id="amne" label={t("category")}><select id="amne" name="category" defaultValue={category ?? ""} className={INPUT}><option value="">{t("nothing")}</option>{[...CATEGORIES, ...(category && !(CATEGORIES as readonly string[]).includes(category) ? [category] : [])].map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
      {orgs.length > 0 && <Field id="organisation" label={t("org")} hint={t("orgHint")}><select id="organisation" name="orgId" defaultValue={orgId ?? ""} aria-describedby="organisation-hint" className={INPUT}><option value="">{t("nothing")}</option>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>}
      <Field id="sokord" label={t("tags")} hint={t("tagsHint")}><input id="sokord" name="tags" defaultValue={tags.join(", ")} aria-describedby="sokord-hint" className={INPUT} /></Field>
      <fieldset className="m-0 border-0 p-0">
        <legend className={`${LABEL} p-0`}>{t("goals")}</legend><p className={HINT}>{t("goalsHint")}</p>
        <input type="hidden" name="hasGoals" value="1" />
        {story.length >= 20 && <button type="button" disabled={reading} onClick={suggest} className={`${LIGHT} mt-3 disabled:opacity-60`}>{reading ? t("suggesting") : t("suggest")}</button>}
        {why && <p role="status" className={`${TEXT} mt-3`}>{why}</p>}
        <div className="mt-3 grid gap-x-6 sm:grid-cols-2">
          {SDG_NUMBERS.map((n) => (
            <label key={n} className="flex min-h-12 cursor-pointer items-center gap-3 text-[16px]">
              <input type="checkbox" name="sdgGoals" value={n} checked={picked.includes(n)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, n] : p.filter((x) => x !== n)))} className="h-5 w-5 shrink-0 accent-[var(--c)]" />
              <SdgIcon n={n} size={28} /><span>{names[n]}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </PartForm>
  );
}

export function SkillsPart({ slug, skills, current }: { slug: string; skills: { id: string; name: string }[]; current: string[] }) {
  const t = useTranslations("OnePlace.settings");
  const [picked, setPicked] = useState(new Set(current));
  const [added, setAdded] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [touched, setTouched] = useState(0);
  // Saved: a new one has its own place in the list now.
  const saved = current.join();
  useEffect(() => { setPicked(new Set(saved ? saved.split(",") : [])); setAdded([]); }, [saved]);
  const same = (a: string, b: string) => a.toLocaleLowerCase("sv") === b.toLocaleLowerCase("sv");
  const add = () => {
    const name = draft.replace(/\s+/g, " ").trim();
    if (!name) return;
    const known = skills.find((s) => same(s.name, name));
    if (known) setPicked((p) => new Set(p).add(known.id));
    else if (!added.some((x) => same(x, name)) && added.length < MAX_NEW_SKILLS_PER_SAVE) setAdded((a) => [...a, name]);
    setDraft(""); setTouched((n) => n + 1);
  };
  return (
    <PartForm slug={slug} part="skills" touched={touched}>
      <p className={TEXT}>{t("skillsHint")}</p>
      <div className="flex flex-wrap gap-2">
        {skills.map((s) => (
          <label key={s.id} className="cursor-pointer">
            <input type="checkbox" name="skillIds" value={s.id} checked={picked.has(s.id)} onChange={(e) => setPicked((p) => { const next = new Set(p); if (e.target.checked) next.add(s.id); else next.delete(s.id); return next; })} className="peer sr-only" />
            <span className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-[16px] ring-1 ring-dark-slate/25 hover:bg-[var(--t)] peer-checked:bg-[var(--c)] peer-checked:font-semibold peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--c)]">{s.name}</span>
          </label>
        ))}
        {added.map((name) => (
          <span key={name} className="inline-flex min-h-11 items-center gap-1 rounded-full bg-[var(--c)] pl-4 text-[16px] font-semibold text-white">
            <input type="hidden" name="newSkillNames" value={name} />{name}
            <button type="button" aria-label={t("skillRemove", { name })} onClick={() => setAdded((a) => a.filter((x) => x !== name))} className="grid h-11 w-11 place-items-center text-[20px]">×</button>
          </span>
        ))}
      </div>
      <div>
        <label htmlFor="ny-kunskap" className={LABEL}>{t("skillAdd")}</label>
        <div className="flex items-end gap-3">
          <input id="ny-kunskap" value={draft} maxLength={MAX_SKILL_NAME_LENGTH} onChange={(e) => { e.stopPropagation(); setDraft(e.target.value); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} className={`${INPUT} min-w-0 flex-1`} />
          <button type="button" onClick={add} disabled={!draft.trim()} className={`${LIGHT} !min-h-12 shrink-0 disabled:opacity-60`}>{t("skillAddGo")}</button>
        </div>
      </div>
    </PartForm>
  );
}

export function PhasePart({ slug, phase }: { slug: string; phase: ProjectPhaseValue }) {
  const t = useTranslations("OnePlace.settings");
  const tPhase = useTranslations("ProjectPhase");
  const next = getNextPhase(phase);
  const [pending, start] = useTransition();
  return (
    <div className="max-w-[720px] flex flex-col gap-5">
      <p className={TEXT}>{t("phaseText", { phase: tPhase(phase) })}</p>
      <div className="flex flex-wrap gap-3">
        <Link href={`/projects/${slug}${phasePath(phase)}`} className={MAIN}>{t("phaseGo")}</Link>
        {next && <button type="button" disabled={pending} onClick={() => { if (window.confirm(t("phaseAsk", { phase: tPhase(next) }))) start(() => advanceProjectPhase(slug)); }} className={`${LIGHT} !min-h-12 disabled:opacity-60`}>{pending ? t("phaseMoving") : t("phaseNext", { phase: tPhase(next) })}</button>}
      </div>
      {!next && <p className={TEXT}>{t("phaseLast")}</p>}
      <RestartPhase slug={slug} phase={phase} />
    </div>
  );
}

export function InvoicePart({ slug, state, note }: { slug: string; state: "none" | "pending" | "rejected" | "draft"; note: string | null }) {
  const t = useTranslations("EditProjectForm");
  const [pending, start] = useTransition();
  return (
    <div className="max-w-[720px] flex flex-col gap-4">
      <p className={TEXT}>{state === "draft" ? t("invoicingPublishFirst") : state === "pending" ? t("invoicingPending") : state === "rejected" ? (note ? t("invoicingRejectedWithNote", { note }) : t("invoicingRejectedPlain")) : t("invoicingPrompt")}</p>
      {(state === "none" || state === "rejected") && <button type="button" disabled={pending} onClick={() => start(() => requestInvoicing(slug))} className={`${MAIN} self-start disabled:opacity-60`}>{pending ? t("invoicingApplying") : t("invoicingApply")}</button>}
    </div>
  );
}

export type Github = { projectInput: string; projectTitle: string | null; statusOptions: { id: string; name: string }[]; columnMap: Record<string, string>; lastSyncedAt: string | null; lastSyncError: string | null } | null;

export function GithubPart({ slug, github }: { slug: string; github: Github }) {
  const t = useTranslations("OnePlace.settings");
  const tColumn = useTranslations("KanbanShared");
  const locale = useLocale();
  const router = useRouter();
  const [mapping, setMapping] = useState<"idle" | "saved" | "failed">("idle");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-8">
      <PartForm slug={slug} part="github" ask={(form) => (github && ((form.get("githubProject") as string) ?? "").trim() !== github.projectInput ? t("githubAsk") : null)}>
        <p className={TEXT}>{t("githubHint")}</p>
        <Field id="github" label={t("githubField")}><input id="github" name="githubProject" inputMode="url" placeholder="https://github.com/orgs/…/projects/2" defaultValue={github?.projectInput ?? ""} className={INPUT} /></Field>
        {github?.lastSyncError ? <p className={BAD}>{t("githubError", { error: github.lastSyncError })}</p> : github?.lastSyncedAt && <p className="m-0 text-[16px]">{github.projectTitle && `${github.projectTitle}. `}{t("githubLast", { date: new Date(github.lastSyncedAt).toLocaleString(locale === "sv" ? "sv-SE" : "en-GB", { timeZone: "Europe/Stockholm", dateStyle: "long", timeStyle: "short" }) })}</p>}
      </PartForm>
      {github && github.statusOptions.length > 0 && (
        <form className="max-w-[720px]" onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); start(async () => { try { await updateGithubColumnMap(slug, form); setMapping("saved"); router.refresh(); } catch { setMapping("failed"); } }); }}>
          <h4 className={`${DISPLAY} m-0 text-[20px]`}>{t("githubMap")}</h4><p className={HINT}>{t("githubMapHint")}</p>
          <div className="mt-3 divide-y divide-dark-slate/15 border-y border-dark-slate/15">
            {github.statusOptions.map((o) => (
              <label key={o.id} className="flex flex-wrap items-center justify-between gap-x-4 py-2 text-[16px]"><span className="min-w-0 break-words font-semibold">{o.name}</span>
                <select name={`columnMap:${o.name}`} defaultValue={columnForStatus(o.name, github.columnMap)} onChange={() => setMapping("idle")} className={`${INPUT} !mt-0 !w-auto`}>{COLUMNS.map((c) => <option key={c.key} value={c.key}>{tColumn(COLUMN_LABEL_KEYS[c.key])}</option>)}</select>
              </label>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-4"><button type="submit" disabled={pending} className={`${LIGHT} !min-h-12 disabled:opacity-60`}>{pending ? t("saving") : t("save")}</button><p role="status" className="m-0 text-[16px]">{mapping === "idle" ? "" : t(mapping)}</p></div>
        </form>
      )}
    </div>
  );
}

export function EndPart({ slug, seeking, interests, founder }: { slug: string; seeking: boolean; interests: { id: string; userId: string; name: string | null; message: string | null }[]; founder: boolean }) {
  const t = useTranslations("OnePlace.settings");
  const tWait = useTranslations("OnePlace.waiting");
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const run = (question: string | null, action: () => Promise<{ ok?: boolean } | { error: string }>) => {
    if (question && !window.confirm(question)) return;
    setFailed(false);
    start(async () => { const res = await action().catch(() => ({ error: "failed" })); if ("error" in res) setFailed(true); else router.refresh(); });
  };
  return (
    <div className="max-w-[720px]">
      <h4 className={`${DISPLAY} m-0 text-[20px]`}>{t("seek")}</h4>
      <p className={`${TEXT} mt-1`}>{t(seeking ? "seekingText" : "seekText")}</p>
      {seeking && (interests.length === 0 ? <p className={`${TEXT} mt-3 font-semibold`}>{t("seekNone")}</p> : (
        <ul className="m-0 mt-4 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
          {interests.map((i) => {
            const name = i.name ?? tWait("someone");
            return <li key={i.id} className="py-4"><b className="block text-[17px] font-semibold">{name}</b>{i.message && <p className={`${TEXT} mt-1 whitespace-pre-line break-words`}>{i.message}</p>}<button type="button" disabled={pending} onClick={() => run(t("seekPickAsk", { name }), () => transferOwnership(slug, i.userId))} className={`${LIGHT} mt-3 disabled:opacity-60`}>{t("seekPick", { name })}</button></li>;
          })}
        </ul>
      ))}
      <button type="button" disabled={pending} onClick={() => run(seeking ? null : t("seekAsk"), () => (seeking ? unmarkProjectAbandoned(slug) : markProjectAbandoned(slug)))} className={`${LIGHT} mt-4 !min-h-12 disabled:opacity-60`}>{pending ? t("saving") : t(seeking ? "seekStop" : "seekGo")}</button>
      {failed && <p role="alert" className={`${BAD} mt-3`}>{t("failed")}</p>}
      {founder && (
        <div className="mt-8 border-t border-dark-slate/15 pt-6">
          <h4 className={`${DISPLAY} m-0 text-[20px]`}>{t("remove")}</h4>
          <p className={`${TEXT} mt-1`}>{t("removeText")}</p>
          <form action={deleteProject.bind(null, slug)} onSubmit={(e) => { if (!window.confirm(t("removeAsk"))) e.preventDefault(); }}><button type="submit" className="mt-4 inline-flex min-h-12 items-center rounded-full bg-white px-5 text-[16px] font-bold text-[#A83A00] ring-2 ring-[#A83A00] hover:bg-[#FFF1EA]">{t("remove")}</button></form>
        </div>
      )}
    </div>
  );
}

/** A quiet way on to another part of the settings. */
export function GoTo({ href, children }: { href: string; children: ReactNode }) {
  return <p className="m-0 mt-4 text-[16px]"><Link href={href} className={LINKED}>{children}</Link></p>;
}
