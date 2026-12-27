"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import NextImage from "next/image";
import { useTranslations } from "next-intl";
import type { StoryPartKind } from "@prisma/client";
import { ArrowLeft, Check, Pencil, Trash2 } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import FileUpload from "@/components/FileUpload";
import { handwritingFontThin } from "@/lib/fonts";
import { AGENT_LOOKS } from "@/lib/agentLooks";
import { MAX_STORY_HEADING, MAX_STORY_TEXT, SAID_ONCE, STORY_COLORS, STORY_KINDS, type StoryColor } from "@/lib/storyRules";
import { sameWords } from "@/lib/storyParts";
import { BOX, DISPLAY } from "../pageStyle";
import StoryPart, { STORY_HEADING } from "../StoryPart";
import { addStoryPart, approveStoryPart, changeStoryPart, removeStoryPart, setStoryColor, setStoryPicture, type StoryResult } from "./actions";

type Step = StoryPartKind | "picture" | "color";
type Part = { id: string; kind: StoryPartKind; heading: string | null; text: string; authorId: string; authorName: string | null; date: string; approved: boolean };

const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-seagrass px-5 text-base font-semibold text-white hover:bg-seagrass/90 disabled:opacity-40";
const quiet = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#C9D3CD] bg-white px-5 text-base font-semibold text-dark-slate hover:border-seagrass disabled:opacity-40";
const field = "w-full rounded-2xl border border-[#8FA399] bg-white px-4 py-3 text-base text-dark-slate focus:border-seagrass focus:outline-none focus:ring-2 focus:ring-seagrass/30";
const coach = AGENT_LOOKS.coach;
const isPhone = () => window.matchMedia("(max-width: 1023px)").matches;

export default function Tell(props: {
  slug: string; userId: string; name: string | null; lead: boolean; first: StoryPartKind | null; asked: StoryPartKind | null;
  title: string; summary: string | null; dream: string | null; image: string | null; color: StoryColor | null; goalColor: string;
  has: Partial<Record<StoryPartKind, boolean>>; parts: Part[]; today: string; children: React.ReactNode;
}) {
  const { slug, lead, parts, has } = props;
  const t = useTranslations("ProjectStory");
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [text, setText] = useState<Partial<Record<StoryPartKind, string>>>({});
  const [heading, setHeading] = useState<string | null>(null);
  const [draft, setDraft] = useState(false);
  const [picture, setPicture] = useState<string | null>(null);
  const [color, setColor] = useState<StoryColor | null>(props.color);
  const [editing, setEditing] = useState<{ id: string; text: string; heading: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const suggestion = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  const steps: Step[] = [...STORY_KINDS, ...(lead ? (["picture", "color"] as const) : [])];
  const done = (s: Step) => (s === "picture" ? !!props.image : s === "color" ? !!props.color : !!has[s] || parts.some((p) => p.kind === s));
  // The dream and why are said once: afterwards they are changed where they stand.
  const canAsk = (s: Step) => !((SAID_ONCE as readonly Step[]).includes(s) && done(s));
  const next = (after: Step | null) => {
    const open = steps.filter((s) => canAsk(s) && s !== after);
    return open.find((s) => !done(s)) ?? null;
  };
  const [at, setAt] = useState<Step | null>(() => (props.first && canAsk(props.first) ? props.first : next(null)));

  // Move to what changed: the new question, or on a phone the suggestion on
  // the page below it. Not on the first view.
  useEffect(() => {
    if (!moved.current) return;
    if (draft && isPhone()) suggestion.current?.scrollIntoView({ block: "center" });
    else if (!draft) title.current?.focus({ preventScroll: !isPhone() });
  }, [at, draft]);

  const go = (s: Step | null) => {
    moved.current = true;
    setAt(s);
    setDraft(false);
    setHeading(null);
    setPicture(null);
    setColor(props.color);
    setError(null);
  };
  const run = (work: () => Promise<StoryResult>, then: (r: { waits?: boolean }) => void) => {
    setError(null);
    setSaid(null);
    start(async () => {
      try {
        const res = await work();
        if ("error" in res) return setError(t(`error.${res.error}`));
        then(res);
        router.refresh();
      } catch {
        setError(t("error.failed"));
      }
    });
  };

  const kind = at && at !== "picture" && at !== "color" ? at : null;
  const copy = !at ? null : kind ? (key: "label" | "because" | "question" | "help") => t(`q.${kind}.${key}`) : (key: "label" | "because" | "question" | "help") => t(`${at as "picture" | "color"}.${key}`);
  const label = (s: Step) => (s === "picture" || s === "color" ? t(`${s}.label`) : t(`q.${s}.label`));
  const answer = kind ? (text[kind] ?? "") : "";

  const accept = () => {
    if (!at) return;
    const current = at;
    if (kind) {
      run(() => addStoryPart(slug, { kind, text: answer, heading: heading ?? undefined }), (r) => {
        setText({ ...text, [kind]: "" });
        go(next(current));
        setSaid(t(r.waits ? "sent" : "added"));
      });
    } else if (current === "picture" && picture) {
      run(() => setStoryPicture(slug, picture), () => { go(next(current)); setSaid(t("added")); });
    } else if (current === "color" && color) {
      const picked = color;
      run(() => setStoryColor(slug, picked), () => { go(next(current)); setColor(picked); setSaid(t("added")); });
    }
  };

  const page = color ? STORY_COLORS[color] : props.goalColor;
  const image = picture ?? props.image;
  // Without a picture the dream stands in its place, so that is where it is previewed.
  const coverText = (draft && kind === "DREAM" && answer.trim()) || (props.dream ?? props.summary ?? props.title);
  const onCover = !kind || (kind === "DREAM" && !props.image);

  return (
    <div data-project-inner className="mx-auto w-full max-w-[1320px] flex-1 px-3 pb-14 pt-5 sm:px-8" style={{ "--c": page, "--t": `color-mix(in oklab, ${page} 12%, white)` } as React.CSSProperties}>
      <nav className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-1 px-1">
        <Link href={`/projects/${slug}/arbetsyta`} className="inline-flex min-h-10 items-center gap-1.5 text-base font-semibold text-dark-slate underline-offset-4 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden /> {t("back")}</Link>
        <Link href={`/projects/${slug}`} className="inline-flex min-h-10 items-center text-base font-semibold text-dark-slate underline-offset-4 hover:underline">{t("seePage")}</Link>
      </nav>
      <div className="grid items-start gap-5 lg:grid-cols-[400px_minmax(0,1fr)]">
        <div className={`${BOX} p-5 sm:p-6 lg:sticky lg:top-5`}>
          <p role="status" className={said ? "mb-4 rounded-2xl bg-[#EEF4F0] px-4 py-3 text-base font-semibold text-dark-slate" : "sr-only"}>{said}</p>
          {at && copy ? (
            <>
              {/* Why we ask: only true when it really just happened. */}
              {(!kind || kind === props.asked || kind === "DREAM" || kind === "WHY") && (
                <div className="mb-4 flex items-center gap-3">
                  <NextImage src={coach.face} alt="" width={44} height={44} unoptimized className="h-11 w-11 shrink-0 rounded-full" style={{ background: coach.tint }} />
                  <p className="text-base text-dark-slate/80">{copy("because")}</p>
                </div>
              )}
              <h1 ref={title} tabIndex={-1} className={`${STORY_HEADING} outline-none`}>{copy("question")}</h1>
              <p id="tell-help" className="mt-2 text-base text-dark-slate/80">{copy("help")}</p>

              {kind && !draft && (
                <>
                  <textarea aria-label={copy("question")} aria-describedby="tell-help" rows={5} maxLength={MAX_STORY_TEXT} value={answer} placeholder={t("answerPlaceholder")} onChange={(e) => setText({ ...text, [kind]: e.target.value })} className={`${field} mt-4`} />
                  {answer.length > MAX_STORY_TEXT - 150 && <p className="mt-1 text-sm text-dark-slate/80">{t("left", { count: MAX_STORY_TEXT - answer.length })}</p>}
                  <button type="button" disabled={!answer.trim()} className={`${primary} mt-3`} onClick={() => { moved.current = true; setSaid(null); setDraft(true); }}>{t("show")}</button>
                </>
              )}
              {at === "picture" && !draft && (
                <div className="mt-4">
                  <p className="text-base font-semibold text-dark-slate">{t("picture.ideas")}</p>
                  <ul className="mb-4 mt-1 list-disc space-y-1 pl-5 text-base text-dark-slate">
                    {(["idea1", "idea2", "idea3"] as const).map((k) => <li key={k}>{t(`picture.${k}`)}</li>)}
                  </ul>
                  <FileUpload visibility="public" accept="image/*" currentImageUrl={props.image ?? undefined} previewClassName="h-28 w-44 rounded-2xl" onUpload={(url) => { moved.current = true; setPicture(url); setDraft(true); }} />
                </div>
              )}
              {at === "color" && (
                <div role="group" aria-label={copy("question")} className="mt-4 grid grid-cols-5 gap-1">
                  {(Object.keys(STORY_COLORS) as StoryColor[]).map((k) => (
                    <button key={k} type="button" aria-pressed={color === k} onClick={() => { moved.current = true; setColor(k); setDraft(k !== props.color); }} className="flex min-w-0 flex-col items-center gap-1 text-sm font-medium text-dark-slate">
                      <span className={`flex h-11 w-11 items-center justify-center rounded-full text-white ${color === k ? "ring-2 ring-dark-slate ring-offset-2" : ""}`} style={{ background: STORY_COLORS[k] }}>{color === k && <Check className="h-5 w-5" aria-hidden />}</span>
                      {t(`color.${k}`)}
                    </button>
                  ))}
                </div>
              )}

              {draft && (
                // On a phone it follows along at the bottom, under the page it is about.
                <div className="mt-5 rounded-2xl bg-[#EEF4F0] p-4 max-lg:fixed max-lg:inset-x-3 max-lg:bottom-[calc(4.75rem+env(safe-area-inset-bottom))] max-lg:z-[60] max-lg:mt-0 max-lg:max-h-[55vh] max-lg:overflow-y-auto max-lg:shadow-[0_10px_40px_rgba(18,72,108,.4)]">
                  <p className="text-base font-semibold text-dark-slate">{t("draftTitle")}</p>
                  <p className="mt-1 text-base text-dark-slate/80">{t(kind === "DREAM" ? "draftDream" : kind ? "draftWords" : at === "picture" ? "draftPicture" : "draftColor")}</p>
                  {kind && kind !== "DREAM" && (
                    <label className="mt-3 block text-sm font-semibold text-dark-slate">
                      {t("headingLabel")}
                      <input value={heading ?? t(`q.${kind}.heading`)} maxLength={MAX_STORY_HEADING} onChange={(e) => setHeading(e.target.value)} className={`${field} mt-1 !py-2 font-normal`} />
                    </label>
                  )}
                  {kind && kind !== "DREAM" && kind !== "JOINED" && <p className="mt-2 text-base text-dark-slate">{t("consent")}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={busy} className={primary} onClick={accept}><Check className="h-4 w-4" aria-hidden /> {t(lead ? "add" : "send")}</button>
                    <button type="button" disabled={busy} className={quiet} onClick={() => { setDraft(false); setPicture(null); setColor(props.color); }}>{t(kind ? "change" : "cancel")}</button>
                  </div>
                </div>
              )}
              {!draft && steps.some((s) => s !== at && canAsk(s)) && (
                <button type="button" className="mt-3 block min-h-10 text-base font-semibold text-dark-slate underline underline-offset-4" onClick={() => { const all = steps.filter((s) => canAsk(s) || s === at); go(all[(all.indexOf(at) + 1) % all.length]); setSaid(null); }}>{t("other")}</button>
              )}
            </>
          ) : (
            <>
              <h1 ref={title} tabIndex={-1} className={`${STORY_HEADING} outline-none`}>{t("doneTitle")}</h1>
              <p className="mt-2 text-base text-dark-slate/80">{t("doneText")}</p>
              <Link href={`/projects/${slug}`} className={`${primary} mt-4`}>{t("seePage")}</Link>
            </>
          )}
          {error && <p role="alert" className="mt-3 text-base font-semibold text-[#A3261B]">{error}</p>}

          <div className="mt-6 border-t border-[#E6ECE8] pt-4">
            <h2 className={`${DISPLAY} text-lg font-bold text-dark-slate`}>{t("listTitle")}</h2>
            <ul className="mt-1 text-base text-dark-slate">
              {steps.map((s) => {
                const mark = done(s) ? <Check className="h-5 w-5 shrink-0 text-seagrass" aria-hidden /> : <span className="mx-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-[#8FA399]" aria-hidden />;
                const note = done(s) && <span className="ml-auto shrink-0 text-sm text-dark-slate/80">{t(s !== "picture" && s !== "color" && has[s] ? "fromText" : "told")}</span>;
                return (
                  <li key={s}>
                    {canAsk(s) ? (
                      <button type="button" aria-current={at === s ? "step" : undefined} disabled={busy} onClick={() => { go(s); setSaid(null); }} className={`flex min-h-10 w-full items-center gap-2.5 text-left hover:text-seagrass ${at === s ? "font-semibold" : ""}`}>{mark} {label(s)} {note}</button>
                    ) : (
                      <span className="flex min-h-10 items-center gap-2.5">{mark} {label(s)} {note}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <section aria-label={t("previewLabel")} className="min-w-0 space-y-5">
          <div ref={onCover ? suggestion : undefined} className={`${BOX} grid gap-5 p-4 sm:grid-cols-[1.35fr_1fr] sm:p-5`}>
            <div className={`relative min-h-[230px] overflow-hidden rounded-[18px] bg-[color:var(--c)] ${picture || (draft && onCover && kind) ? "outline-2 outline-dashed outline-offset-4 outline-[color:var(--c)]" : ""}`}>
              {image ? (
                <NextImage src={image} alt="" fill unoptimized className="object-cover" />
              ) : (
                <p className={`${handwritingFontThin.className} flex min-h-[230px] items-center px-7 py-6 text-[26px] leading-tight text-white`}><span className="line-clamp-6">{coverText}</span></p>
              )}
            </div>
            <div className="flex min-w-0 flex-col justify-center">
              <p className={`${DISPLAY} break-words text-[28px] font-extrabold leading-tight tracking-tight text-dark-slate`}>{props.title}</p>
              {props.summary && (image || !sameWords(coverText, props.summary)) && <p className="mt-2 line-clamp-5 text-base leading-snug text-dark-slate/80">{props.summary}</p>}
            </div>
          </div>
          <article className={`${BOX} space-y-9 px-5 py-7 sm:px-10 sm:py-10`}>
            {props.children}
            {parts.map((p) => {
              const mayChange = lead || (p.authorId === props.userId && !p.approved);
              if (!p.approved && !mayChange) return null;
              const shown = p.heading ?? t(`q.${p.kind}.heading`);
              if (editing?.id === p.id) {
                return (
                  <form key={p.id} className="space-y-3 rounded-[20px] bg-[#EEF4F0] p-5" onSubmit={(e) => { e.preventDefault(); run(() => changeStoryPart(slug, p.id, { text: editing.text, heading: editing.heading === t(`q.${p.kind}.heading`) ? undefined : editing.heading }), () => setEditing(null)); }}>
                    {p.kind !== "DREAM" && <label className="block text-sm font-semibold text-dark-slate">{t("headingLabel")}<input autoFocus value={editing.heading} maxLength={MAX_STORY_HEADING} onChange={(e) => setEditing({ ...editing, heading: e.target.value })} className={`${field} mt-1 font-normal`} /></label>}
                    <textarea aria-label={t(`q.${p.kind}.question`)} rows={5} maxLength={MAX_STORY_TEXT} value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} className={field} />
                    <div className="flex flex-wrap gap-2">
                      <button type="submit" disabled={busy || !editing.text.trim()} className={primary}>{t("save")}</button>
                      <button type="button" disabled={busy} className={quiet} onClick={() => setEditing(null)}>{t("cancel")}</button>
                    </div>
                  </form>
                );
              }
              return (
                <div key={p.id}>
                  <div className={p.approved ? "" : "rounded-[20px] outline-2 outline-dashed outline-offset-8 outline-[color:var(--c)]"}>
                    <StoryPart kind={p.kind} heading={shown} text={p.text} by={p.authorName ? t("byline", { name: p.authorName, date: p.date }) : null} />
                  </div>
                  {mayChange && (
                    <div className={`${p.approved ? "mt-2" : "mt-5"} flex flex-wrap items-center gap-x-2 gap-y-1`}>
                      {!p.approved && <p className="w-full text-base font-semibold text-dark-slate">{lead ? t("waitsLead", { name: p.authorName ?? t("someone") }) : t("waits")}</p>}
                      {removing === p.id ? (
                        <>
                          <p className="text-base text-dark-slate">{t("removeSure")}</p>
                          <button type="button" autoFocus disabled={busy} className={quiet} onClick={() => run(() => removeStoryPart(slug, p.id), () => setRemoving(null))}>{t("removeYes")}</button>
                          <button type="button" disabled={busy} className={quiet} onClick={() => setRemoving(null)}>{t("cancel")}</button>
                        </>
                      ) : (
                        <>
                          {lead && !p.approved && <button type="button" disabled={busy} className={primary} onClick={() => run(() => approveStoryPart(slug, p.id), () => setSaid(t("added")))}><Check className="h-4 w-4" aria-hidden /> {t("add")}</button>}
                          <button type="button" disabled={busy} aria-label={`${t("change")}: ${shown}`} className="inline-flex min-h-10 items-center gap-1.5 px-1 text-base font-semibold text-dark-slate hover:underline" onClick={() => { setRemoving(null); setEditing({ id: p.id, text: p.text, heading: shown }); }}><Pencil className="h-4 w-4" aria-hidden /> {t("change")}</button>
                          <button type="button" disabled={busy} aria-label={`${t("remove")}: ${shown}`} className="inline-flex min-h-10 items-center gap-1.5 px-1 text-base font-semibold text-dark-slate hover:underline" onClick={() => { setEditing(null); setRemoving(p.id); }}><Trash2 className="h-4 w-4" aria-hidden /> {t("remove")}</button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {kind && draft && !onCover && (
              <div ref={suggestion} className="rounded-[20px] outline-2 outline-dashed outline-offset-8 outline-[color:var(--c)]">
                <StoryPart kind={kind} heading={(heading ?? "").trim() || t(`q.${kind}.heading`)} text={answer.trim()} by={props.name ? t("byline", { name: props.name, date: props.today }) : null} />
              </div>
            )}
          </article>
        </section>
      </div>
    </div>
  );
}
