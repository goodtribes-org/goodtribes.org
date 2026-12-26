"use client";

// A new task (#992): one question first. One line is enough, everything else
// has a default or waits under Fler val. A task that exists opens as TaskCard.

import { useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, ChevronDown, Plus, Settings2, Star, X } from "lucide-react";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { createCard } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/actions";
import CardDialog from "@/components/CardDialog";
import { CATEGORY_META, PRIORITY_LABEL_KEYS, PRIORITY_META, type Card, type Member } from "@/components/kanbanShared";
import { CARD_TEMPLATES, findCardTemplate } from "@/lib/cardTemplates";
import { CATEGORY_LABEL_KEYS } from "@/lib/kanbanCategories";
import { whenToDate, type WhenChoice } from "@/lib/newTaskRules";
import { getPriorityTokenValue } from "@/lib/priorityTokens";
import { DISPLAY_PHASES, getChecklistForPhase } from "@/lib/projectPhase";

const display = newHomeDisplayFont.className;
const INK = "text-[#1D2B26]";
const QUIET = "text-[#56605B]";
const BTN = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[16px] font-bold disabled:opacity-50";
const SOLID = `${BTN} bg-[var(--c)] text-white hover:opacity-90`;
const LINE = `${BTN} border-2 border-[var(--c)] bg-white text-[var(--c)] hover:bg-[var(--t)]`;
const SOFT = `inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-[15px] font-bold ${INK} hover:bg-[#EEF2EF]`;
const FIELD = "min-h-12 w-full min-w-0 rounded-2xl border border-[#8B9891] bg-white px-4 text-[17px] font-normal text-[#1D2B26]";
const WHEN: WhenChoice[] = ["any", "week", "month", "day"];
/** So many of the team as buttons; the rest are in a list. */
const FACES = 4;

export default function NewCardForm({ card, project, members, currentUserId, isLead, panel = false, onClose, onAdd, onOpen }: {
  card: Card;
  project: { title: string; color: string };
  members: Member[];
  currentUserId: string | null;
  isLead: boolean;
  panel?: boolean;
  onClose: () => void;
  onAdd: (card: Card) => void;
  onOpen: (card: Card) => void;
}) {
  const t = useTranslations("NewTask");
  const tCard = useTranslations("TaskCard");
  const tOld = useTranslations("KanbanCardModal");
  const tShared = useTranslations("KanbanShared");
  const tTpl = useTranslations("CardTemplates");
  const tPhase = useTranslations("ProjectPhase");
  const tStep = useTranslations("ProjectPhaseChecklist");
  const locale = useLocale();
  const heading = useId();
  const first = useRef<HTMLTextAreaElement>(null);

  // undefined = not opened: why and the steps are asked for only by a press.
  const blank = { title: "", why: undefined as string | undefined, steps: undefined as string[] | undefined, step: "", who: card.assigneeId ?? "", when: "any" as WhenChoice, day: "", priority: card.priority, category: card.category ?? "", partOf: "auto", startDate: "", open: false, template: undefined as string | undefined };
  const [v, setV] = useState(blank);
  const set = (p: Partial<typeof blank>) => setV((old) => ({ ...old, ...p }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [made, setMade] = useState<Card>();

  const started = v.title.trim().length > 0;
  const steps = v.steps;
  // What is typed but not added yet counts too.
  const allSteps = [...(steps ?? []), v.step].map((s) => s.trim()).filter(Boolean);
  const me = members.find((m) => m.id === currentUserId);
  const others = members.filter((m) => m.id !== currentUserId);
  const rest = others.length > FACES ? others.slice(FACES - 1) : [];
  const shown = others.slice(0, others.length - rest.length);

  // Escape or a click beside the box must not throw away what was written.
  const close = () => { if (started && !made && !leaving) setLeaving(true); else onClose(); };
  const again = () => { setV(blank); setMade(undefined); setTimeout(() => first.current?.focus()); };
  const addStep = () => { if (v.step.trim()) set({ steps: [...(steps ?? []), v.step.trim()], step: "" }); };
  const start = (key: string) => {
    const tpl = findCardTemplate(key);
    if (!tpl) return;
    set({ template: key, title: tTpl(`${key}.title` as "event.title"), why: tTpl(`${key}.why` as "event.why"), steps: tTpl.raw(`${key}.subtasks`) as string[], category: tpl.category });
    setTimeout(() => first.current?.focus());
  };

  async function save() {
    if (!started || busy) return;
    setBusy(true);
    setError(false);
    const [phase, stepKey] = v.partOf.split(":");
    const res = await createCard(
      card.projectSlug, v.title.trim(), card.column, undefined, whenToDate(v.when, v.day, new Date()), v.priority,
      v.who || undefined, v.startDate || undefined, allSteps, v.category || undefined,
      v.partOf === "auto" ? undefined : phase ? { phase, stepKey: stepKey || null } : null,
      v.template, { why: v.why, openToPublic: v.open },
    ).catch(() => null);
    setBusy(false);
    if (!res || !("card" in res) || !res.card) { setError(true); return; }
    const added = { ...res.card, projectSlug: card.projectSlug } as Card;
    onAdd(added);
    setLeaving(false);
    setMade(added);
  }

  const name = made?.assignee?.name ?? tCard("someone");
  const wrap = panel ? "px-5" : "px-5 sm:px-8";
  const h = `${display} m-0 mt-1 break-words text-[26px] font-bold leading-[1.15] ${panel ? "" : "sm:text-[31px]"} ${INK}`;

  return (
    <CardDialog label={made ? t("added") : t("question")} panel={panel} onClose={close}>
      <form
        style={{ "--c": project.color, "--t": `color-mix(in oklab, ${project.color} 12%, white)` } as CSSProperties}
        className="contents"
        onSubmit={(e) => { e.preventDefault(); void save(); }}
      >
        <div className={`min-h-0 flex-1 overflow-y-auto pb-6 pt-4 ${panel ? "" : "sm:pt-6"} ${wrap}`}>
          <div className="flex items-center gap-3">
            <p className="m-0 min-w-0 flex-1 text-[15px] font-semibold text-[var(--c)]">{project.title}</p>
            <button type="button" onClick={close} aria-label={tOld("closeAria")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#EEF2EF] hover:bg-[#E2E8E4]"><X aria-hidden className={`h-5 w-5 ${INK}`} /></button>
          </div>

          {made ? (
            <>
              <h2 tabIndex={-1} ref={(el) => el?.focus()} className={`${h} outline-none`}>{t("added")}</h2>
              <div className="mt-5 rounded-2xl border border-[#D5DDD8] p-4">
                <p className={`m-0 break-words text-[18px] font-bold leading-snug ${INK}`}>{made.title}</p>
                <p className={`m-0 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[15px] ${QUIET}`}>
                  <span>{!made.assigneeId ? (made.column === "BACKLOG" ? tCard("statusWish") : t("free")) : made.assigneeId === currentUserId ? tCard("statusMine") : tCard("statusTheirs", { name })}</span>
                  {made.dueDate && <span>{tCard("due", { date: new Date(made.dueDate).toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", timeZone: "UTC" }) })}</span>}
                  {!!made.subtasks?.length && <span>{t("stepCount", { count: made.subtasks.length })}</span>}
                </p>
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                <button type="button" onClick={again} className={SOLID}><Plus aria-hidden className="h-5 w-5" />{t("oneMore")}</button>
                <button type="button" onClick={() => onOpen(made)} className={LINE}>{t("open")}</button>
              </div>
            </>
          ) : (
            <>
              <h2 id={heading} className={h}>{t("question")}</h2>
              <textarea
                ref={first}
                data-autofocus
                aria-labelledby={heading}
                rows={2}
                value={v.title}
                onChange={(e) => set({ title: e.target.value.replace(/\n/g, " ") })}
                onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
                placeholder={t("placeholder")}
                className={`${FIELD} mt-4 resize-none py-3 !text-[19px] !font-semibold leading-snug placeholder:font-normal placeholder:text-[#6B7670]`}
              />

              {!started ? (
                <Block title={t("ready")}>
                  <div className="flex flex-wrap gap-2">
                    {CARD_TEMPLATES.map(({ key }) => <button key={key} type="button" onClick={() => start(key)} className="min-h-11 rounded-full bg-[var(--t)] px-4 text-[15px] font-bold text-[var(--c)] hover:brightness-95">{tTpl(`${key}.name` as "event.name")}</button>)}
                  </div>
                </Block>
              ) : (
                <>
                  {v.why !== undefined && (
                    <Block title={tCard("why")} remove={t("removePart", { part: tCard("why") })} removeText={tCard("remove")} onRemove={() => set({ why: undefined })}>
                      <textarea aria-label={tCard("why")} autoFocus={!v.why} rows={2} maxLength={500} value={v.why} onChange={(e) => set({ why: e.target.value })} placeholder={t("whyPlaceholder")} className={`${FIELD} resize-none py-3 leading-relaxed placeholder:text-[#6B7670]`} />
                    </Block>
                  )}
                  {steps !== undefined && (
                    <Block title={t("steps")} remove={t("removePart", { part: t("steps") })} removeText={tCard("remove")} onRemove={() => set({ steps: undefined, step: "" })}>
                      <ol className="m-0 grid list-none grid-cols-1 gap-1 p-0">
                        {steps.map((s, i) => (
                          <li key={i} className="flex items-center gap-3">
                            <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--t)] text-[14px] font-bold text-[var(--c)]">{i + 1}</span>
                            <textarea aria-label={t("step", { number: i + 1 })} rows={1} value={s} onChange={(e) => set({ steps: steps.map((x, k) => (k === i ? e.target.value.replace(/\n/g, " ") : x)) })} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} className={`min-h-11 min-w-0 flex-1 resize-none rounded-xl border border-transparent bg-transparent px-2 py-2 text-[17px] leading-snug [field-sizing:content] hover:border-[#C5CFC9] focus:border-[#8B9891] ${INK}`} />
                            <button type="button" aria-label={t("removeStep", { number: i + 1 })} onClick={() => set({ steps: steps.filter((_, k) => k !== i) })} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${QUIET} hover:bg-[#EEF2EF]`}><X aria-hidden className="h-4 w-4" /></button>
                          </li>
                        ))}
                      </ol>
                      <div className="mt-2 flex gap-2">
                        <input aria-label={t("newStep")} autoFocus={steps.length === 0} value={v.step} onChange={(e) => set({ step: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addStep(); } }} placeholder={t(steps.length ? "stepNext" : "stepFirst")} className={`${FIELD} placeholder:text-[#6B7670]`} />
                        <button type="button" aria-label={t("addStep")} disabled={!v.step.trim()} onClick={addStep} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--t)] text-[var(--c)] disabled:opacity-50"><Plus aria-hidden className="h-5 w-5" /></button>
                      </div>
                    </Block>
                  )}
                  {(v.why === undefined || steps === undefined) && (
                    <div className="-ml-3 mt-3 flex flex-wrap gap-1">
                      {v.why === undefined && <button type="button" onClick={() => set({ why: "" })} className={SOFT}><Plus aria-hidden className="h-4 w-4" />{t("addWhy")}</button>}
                      {steps === undefined && <button type="button" onClick={() => set({ steps: [] })} className={SOFT}><Plus aria-hidden className="h-4 w-4" />{tCard("addSteps")}</button>}
                    </div>
                  )}

                  <Block title={tCard("whoDoes")}>
                    <div role="group" aria-label={tCard("whoDoes")} className="flex flex-wrap gap-2">
                      <Choice on={!v.who} onPick={() => set({ who: "" })}>{tCard("whoever")}</Choice>
                      {me && <Choice on={v.who === me.id} onPick={() => set({ who: me.id })}><Face member={me} />{t("me")}</Choice>}
                      {shown.map((m) => <Choice key={m.id} on={v.who === m.id} onPick={() => set({ who: m.id })}><Face member={m} />{m.name ?? tCard("someone")}</Choice>)}
                      {rest.length > 0 && (
                        <select aria-label={t("otherPerson")} value={rest.some((m) => m.id === v.who) ? v.who : ""} onChange={(e) => set({ who: e.target.value })} className={`min-h-11 max-w-full rounded-full border-2 bg-white px-3 text-[15px] font-bold ${INK} ${rest.some((m) => m.id === v.who) ? "border-[var(--c)]" : "border-[#C5CFC9]"}`}>
                          <option value="">{t("otherPerson")}</option>
                          {rest.map((m) => <option key={m.id} value={m.id}>{m.name ?? tCard("someone")}</option>)}
                        </select>
                      )}
                    </div>
                  </Block>
                  <Block title={t("when")}>
                    <div role="group" aria-label={t("when")} className="flex flex-wrap gap-2">
                      {WHEN.map((w) => <Choice key={w} on={v.when === w} onPick={() => set({ when: w })}>{t(`when_${w}`)}</Choice>)}
                    </div>
                    {v.when === "day" && <input type="date" autoFocus aria-label={tCard("dueDate")} value={v.day} onChange={(e) => set({ day: e.target.value })} className={`${FIELD} mt-3 sm:max-w-60`} />}
                  </Block>

                  <details className="group mt-6 border-t border-[#DDE4E0] pt-2">
                    <summary className={`flex min-h-12 cursor-pointer list-none items-center gap-2 text-[16px] font-bold ${INK} [&::-webkit-details-marker]:hidden`}><Settings2 aria-hidden className="h-5 w-5" />{tCard("more")}<ChevronDown aria-hidden className="ml-auto h-5 w-5 group-open:rotate-180" /></summary>
                    <div className={`grid gap-4 pb-2 pt-2 ${panel ? "" : "sm:grid-cols-2"}`}>
                      {isLead && (
                        <Field label={tCard("priority")}>
                          <select value={v.priority} onChange={(e) => set({ priority: e.target.value })} className={FIELD}>
                            {Object.entries(PRIORITY_META).map(([k, p]) => <option key={k} value={k}>{tShared(PRIORITY_LABEL_KEYS[k] as "priorityLow")}, {p.tokenValue} TT</option>)}
                          </select>
                        </Field>
                      )}
                      <Field label={tCard("partOf")}>
                        <select value={v.partOf} onChange={(e) => set({ partOf: e.target.value })} className={FIELD}>
                          <option value="auto">{t("whereWeAre")}</option>
                          <option value="">{tOld("stepNone")}</option>
                          {DISPLAY_PHASES.map((p) => (
                            <optgroup key={p.value} label={tPhase(p.value)}>
                              <option value={p.value}>{tPhase(p.value)}: {tOld("stepPhaseOnly").toLowerCase()}</option>
                              {getChecklistForPhase(p.value).map((i) => <option key={i.key} value={`${p.value}:${i.key}`}>{tStep(i.key as "about")}</option>)}
                            </optgroup>
                          ))}
                        </select>
                      </Field>
                      <Field label={tCard("category")}>
                        <select value={v.category} onChange={(e) => set({ category: e.target.value })} className={FIELD}>
                          <option value="">{tOld("categoryNone")}</option>
                          {Object.keys(CATEGORY_META).map((k) => <option key={k} value={k}>{tShared(CATEGORY_LABEL_KEYS[k] as "categoryTeknik")}</option>)}
                        </select>
                      </Field>
                      <Field label={tCard("startDate")}><input type="date" value={v.startDate} onChange={(e) => set({ startDate: e.target.value })} className={FIELD} /></Field>
                      {isLead && (
                        <label className={`flex min-h-11 cursor-pointer items-center gap-3 text-[16px] ${panel ? "" : "sm:col-span-2"} ${INK}`}>
                          <input type="checkbox" checked={v.open} onChange={(e) => set({ open: e.target.checked })} className="h-5 w-5 shrink-0 accent-[var(--c)]" />{tCard("openToAll")}
                        </label>
                      )}
                    </div>
                  </details>
                </>
              )}
            </>
          )}
        </div>

        {started && !made && (
          <div className={`shrink-0 border-t border-[#DDE4E0] bg-white py-4 ${wrap}`}>
            {error && <p role="alert" className="m-0 mb-2 text-[15px] font-semibold text-[#A12B1B]">{t("failed")}</p>}
            {leaving ? (
              <div role="alertdialog" aria-label={t("leaveTitle")}>
                <p className={`${display} m-0 mb-3 text-[20px] font-bold ${INK}`}>{t("leaveTitle")}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" autoFocus onClick={() => { setLeaving(false); first.current?.focus(); }} className={SOLID}>{t("stay")}</button>
                  <button type="button" onClick={onClose} className={LINE}>{t("leave")}</button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <button type="submit" disabled={busy} className={SOLID}><Check aria-hidden className="h-5 w-5" />{t("add")}</button>
                <span className="inline-flex items-center gap-1.5 text-[15px] font-bold text-[#7A4B00]"><Star aria-hidden className="h-4 w-4 text-[#E39A00]" fill="currentColor" />{t("worth", { count: getPriorityTokenValue(v.priority) })}</span>
              </div>
            )}
          </div>
        )}
      </form>
    </CardDialog>
  );
}

function Block({ title, remove, removeText, onRemove, children }: { title: string; remove?: string; removeText?: string; onRemove?: () => void; children: ReactNode }) {
  return (
    <section className="mt-6">
      <div className="mb-2 flex min-h-8 items-center gap-2">
        <h3 className={`m-0 flex-1 text-[17px] font-bold ${INK}`}>{title}</h3>
        {onRemove && <button type="button" aria-label={remove} onClick={onRemove} className={`min-h-11 rounded-full px-3 text-[14px] font-semibold ${QUIET} hover:bg-[#EEF2EF]`}>{removeText}</button>}
      </div>
      {children}
    </section>
  );
}
function Choice({ on, onPick, children }: { on: boolean; onPick: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onPick} className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border-2 px-4 text-[15px] font-bold ${on ? "border-[var(--c)] bg-[var(--t)] text-[var(--c)]" : `border-[#C5CFC9] bg-white ${INK} hover:border-[#8B9891]`}`}>{children}</button>;
}
function Face({ member }: { member: Member }) {
  return member.image
    ? <img src={member.image} alt="" className="-ml-2 h-7 w-7 shrink-0 rounded-full object-cover" />
    : <span aria-hidden className="-ml-2 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#3D4A44] text-[13px] text-white">{(member.name ?? "?").trim().charAt(0).toUpperCase()}</span>;
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className={`grid min-w-0 content-start gap-1.5 text-[15px] font-semibold ${INK}`}>{label}{children}</label>;
}
