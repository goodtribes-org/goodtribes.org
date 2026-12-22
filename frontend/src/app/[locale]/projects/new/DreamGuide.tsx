"use client";

import { takeGuideHandoff, dropSharedGuideHandoff, saveGuideHandoff, keepGuideHandoff, dropOwnGuideHandoff, HANDOFF_PARAM } from "@/lib/guideHandoff";
import { clearGuideProgress, clearGuideProgressFor, readGuideProgress, saveGuideProgress } from "@/lib/guideProgress";
import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import {
  AMBITIONS,
  GUIDE_AREAS,
  MAX_ANSWER_LENGTH,
  MAX_FOUNDER_NAME_LENGTH,
  MAX_NAME_LENGTH,
  TEAM_MODES,
  WEEKLY_HOURS,
  isVagueAnswer,
  type GuideArea,
  type GuideConditions,
  type GuideInput,
  type WeeklyHoursKey,
} from "@/lib/dreamGuide";
import { createProjectFromGuide, similarDreamsForGuide, stashGuide, suggestGuideFollowUp } from "./guide-actions";
import { MAX_DRAFTS, type OwnDraft } from "@/lib/draftLimit";
import FounderVetoChoice from "@/components/FounderVetoChoice";
import { DEFAULT_FOUNDER_VETO, isFounderVetoMode, type FounderVetoMode } from "@/lib/founderVetoRules";

export type ProjectModelOption = { slug: string; title: string };

// The whole guide, kept across the login round trip: the questions need no
// account, the login comes at "Skapa mitt projekt". Never in the URL. The
// start page's dream box (DreamHero, #358) asks the questions itself and
// hands its answers over under the same key, marked fromHome.
const GUIDE_KEEP_MS = 24 * 60 * 60 * 1000;

type FollowUp = { question: string; answer: string };
// "Jag vill driva den här" on an open idea (#233): its texts fill the
// answers, and the new project links back to it.
// "Dela en idé till utmaningen" (#228): the open challenge this answers.
export type ForChallenge = { slug: string; title: string; organisation: string };
// "Dela en dröm till utlysningen" (#344, #620): the open funding call it's for.
export type ForCall = { slug: string; title: string; funder: string };

export default function DreamGuide({
  userId = null,
  isLoggedIn,
  askName = false,
  aiAvailable,
  withoutAi = false,
  stashed = null,
  stashId,
  ownDrafts = null,
  challenge = null,
  forCall = null,
  models = [],
  model = null,
}: {
  // Whose answers in progress to keep (lib/guideProgress). Null: logged out.
  userId?: string | null;
  isLoggedIn: boolean;
  // #269: logged in without a name on the account — ask for one on the
  // summary, so the project shows who has the dream.
  askName?: boolean;
  // AI configured and the flag on. Logged out it is unknown (the flag can be
  // per user), so the choice is shown and the server decides on create.
  aiAvailable: boolean;
  withoutAi?: boolean;
  // Back from logging in: the answers kept on the server (see
  // dreamGuideStash.ts), for when this origin's localStorage doesn't have them.
  stashed?: GuideInput | null;
  stashId?: string;
  // Logged in: the drafts this person owns (#226). At MAX_DRAFTS, a new
  // project needs one of them published or removed first.
  ownDrafts?: OwnDraft[] | null;
  challenge?: ForChallenge | null;
  forCall?: ForCall | null;
  // Förebild (#481): published projects a new one may start from, and the
  // one picked on its own page ("Starta ett eget med det här som förebild").
  models?: ProjectModelOption[];
  model?: ProjectModelOption | null;
}) {
  const t = useTranslations("DreamGuide");
  const router = useRouter();
  const pathname = usePathname();
  const steps = GUIDE_AREAS.length + 2; // + conditions + summary
  const summaryStep = steps - 1;

  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Partial<Record<GuideArea, string>>>({});
  const [followUps, setFollowUps] = useState<Partial<Record<GuideArea, FollowUp>>>({});
  const [unknown, setUnknown] = useState<GuideArea[]>([]);
  const [conditions, setConditions] = useState<GuideConditions>({});
  const [name, setName] = useState("");
  const [founderName, setFounderName] = useState("");
  const [withAi, setWithAi] = useState(!withoutAi && (aiAvailable || !isLoggedIn));
  // "Någon annan får driva det" (#234): share the answers as an idea.
  // Answering a challenge (#228) means sharing, unless you pick otherwise.
  const [share, setShare] = useState(!!challenge || !!forCall);
  const [founderVeto, setFounderVeto] = useState<FounderVetoMode>(DEFAULT_FOUNDER_VETO);
  // Beslut 8: an open micro task anyone can take, ticked from the start.
  const [microTask, setMicroTask] = useState(true);
  const [challengeSlug, setChallengeSlug] = useState<string | undefined>(challenge?.slug);
  const [callSlug, setCallSlug] = useState<string | undefined>(forCall?.slug);
  const [modelSlug, setModelSlug] = useState<string | undefined>(model?.slug);
  const [draftLimit, setDraftLimit] = useState<OwnDraft[] | null>(ownDrafts && ownDrafts.length >= MAX_DRAFTS ? ownDrafts : null);
  const atDraftLimit = !!draftLimit && !share;
  const [openDreamLimit, setOpenDreamLimit] = useState<number | null>(null);
  // The challenge or call closed while the person wrote: nothing was made.
  const [targetClosed, setTargetClosed] = useState<"challenge" | "call" | null>(null);
  // The search for similar dreams runs only when the person asks for it,
  // also after coming back (Blueprint: a private dream is searched by choice).
  // It belongs to the text it searched: once the answers change, its hits
  // (and a late answer) are no longer shown and a new search is offered.
  const [search, setSearch] = useState<{ text: string; status: "searching" | "done" | "error"; hits: { slug: string; title: string }[] } | null>(null);
  const [backFromLogin, setBackFromLogin] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState(false);
  const [creating, startCreating] = useTransition();
  // The saved answers are taken once: a second run of the effect (React's
  // development check) must not take another tab's copy instead.
  const restored = useRef(false);
  const [resumed, setResumed] = useState(false);
  // A new dream from the start page while another one was begun: the
  // person picks (Codex, afc00e78), and nothing is saved over either until then.
  type Saved = GuideInput & { at?: number; fromHome?: boolean; toLogin?: boolean; partial?: boolean; step?: number };
  const [choice, setChoice] = useState<{ saved: Saved; incoming: Saved; incomingFromLogin: boolean } | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  // Saving starts once the restored answers are in state (set together with
  // them), so the first renders never overwrite or clear what was just read,
  // also when React runs effects twice in development.
  const [ready, setReady] = useState(false);

  // Back from logging in: everything answered, straight to the summary.
  // fromLogin: the answers were saved on the way to logging in (only then
  // is "welcome back" true; a restored guide alone isn't a return).
  // partial: the start page's one-line dream box (2026-12-21) gives only
  // the dream; the guide goes on from its first open question.
const restore = (g: Saved, fromLogin: boolean) => {
    setAnswers(g.answers ?? {});
    setFollowUps(g.followUps ?? {});
    setUnknown(Array.isArray(g.unknown) ? g.unknown : []);
    setConditions(g.conditions ?? {});
    setName(typeof g.name === "string" ? g.name : "");
    // An explicit ?ai=off on this visit wins over the saved choice.
    setWithAi(!withoutAi && g.withAi !== false && (aiAvailable || !isLoggedIn));
    setShare(g.share === true);
    setMicroTask(g.microTask !== false);
    setFounderVeto(isFounderVetoMode(g.founderVeto) ? g.founderVeto : DEFAULT_FOUNDER_VETO);
    setChallengeSlug(g.challengeSlug ?? challenge?.slug);
    setCallSlug(g.callSlug ?? forCall?.slug);
    setModelSlug(g.modelSlug ?? model?.slug);
    setBackFromLogin(isLoggedIn && fromLogin);
    const firstOpen = GUIDE_AREAS.findIndex((a) => !g.answers?.[a]?.trim());
    setStep(g.partial && firstOpen >= 0 ? firstOpen : summaryStep);
  };
  // What was saved while answering, back where it was left (lib/guideProgress).
  const resume = (g: Saved) => {
    restore(g, false);
    setStep(Math.min(Math.max(0, Number(g.step) || 0), summaryStep));
    setResumed(true);
  };

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    // Batched with whatever is restored below: saving begins on that render.
    setReady(true);
    // This tab's own copy first; another tab's copy stays for that tab
    // (Codex, 33251781 and 60b5a475: two tabs, the wrong dream).
    const { own, shared } = takeGuideHandoff();
    // A handover with no answers in it (an empty box) is no reason to drop
    // what the person wrote last time.
    const hasAnswers = (g: { answers?: unknown } | null) => !!g && Object.values((g.answers ?? {}) as Record<string, unknown>).some((v) => typeof v === "string" && v.trim());
    const fresh = (g: { at?: number; answers?: unknown } | null) => g && Date.now() - (g.at ?? 0) < GUIDE_KEEP_MS && (hasAnswers(g) || !readGuideProgress(userId, GUIDE_KEEP_MS));
    const progress = readGuideProgress(userId, GUIDE_KEEP_MS) as Saved | null;
    const dreamOf = (g: Saved | null) => g?.answers?.dream?.trim() || "";
    // Back from logging in: the server copy belongs to this very return.
    const fromLogin = !!stashed;
    const handedOver = (stashed ? stashed : own && fresh(own) ? own : shared && fresh(shared) ? shared : null) as Saved | null;
    if (handedOver) {
      // Back from logging in again with the same link (a reload): what was
      // chosen and written since wins over the server copy (Codex, a2c0dabb8).
      if (fromLogin && progress && stashId && (progress as { stashId?: string }).stashId === stashId) {
        if (handedOver === shared) dropSharedGuideHandoff();
        return resume(progress);
      }
      const incoming = dreamOf(handedOver);
      const saved = dreamOf(progress);
      if (progress && saved && incoming) {
        // The same dream again: carry on with everything written so far.
        if (saved === incoming && !fromLogin && !handedOver.toLogin) {
          if (handedOver === shared) dropSharedGuideHandoff();
          return resume(progress);
        }
        // Another dream (also when coming back from logging in): ask first,
        // keep both, and keep the new one, also when it came from the shared
        // copy, for a reload until it's settled (Codex, a2c0dabb8).
        if (saved !== incoming) {
          if (!stashed) keepGuideHandoff(handedOver);
          setChoice({ saved: progress, incoming: handedOver, incomingFromLogin: fromLogin || handedOver.toLogin === true });
          return restore(handedOver, fromLogin || handedOver.toLogin === true);
        }
      }
      if (handedOver === shared) dropSharedGuideHandoff();
      return restore(handedOver, fromLogin || handedOver.toLogin === true);
    }
    // Nothing handed over: what this person wrote last time, where they left off.
    if (progress) resume(progress);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // #236: on the summary, look for open dreams like this one when asked.
  // Search only, no AI, and the text searched is the text at that moment:
  // editing an answer afterwards doesn't search again.
  // Only answers the person kept: one marked "Vet inte än" is left out.
  const searchText = (["dream", "idea"] as const)
    .filter((a) => !unknown.includes(a))
    .map((a) => answers[a]?.trim())
    .filter(Boolean)
    .join(" ");
  const currentSearch = search && search.text === searchText ? search : null;
  const similar = currentSearch?.status === "done" ? currentSearch.hits : [];
  function searchSimilar() {
    const text = searchText;
    if (text.length < 3) return;
    const settle = (next: NonNullable<typeof search>) => setSearch((s) => (s && s.text === text ? next : s));
    setSearch({ text, status: "searching", hits: [] });
    similarDreamsForGuide(text)
      .then((hits) => settle({ text, status: "done", hits }))
      .catch(() => settle({ text, status: "error", hits: [] }));
  }

  const area: GuideArea | undefined = GUIDE_AREAS[step];
  const input = (): GuideInput => ({ answers, followUps, unknown, conditions, name, withAi, share, microTask, founderVeto, challengeSlug, callSlug, modelSlug: share ? undefined : modelSlug, ...(askName && founderName.trim() ? { founderName: founderName.trim() } : {}) });
  // Keep what has been written so far, so stopping halfway and coming back
  // finds it again (lib/guideProgress). Nothing written: nothing kept.
  useEffect(() => {
    if (!ready || choice) return;
    const wrote = GUIDE_AREAS.some((a) => answers[a]?.trim()) || unknown.length > 0 || step > 0;
    // stashId: which return from logging in this is, so reloading that same
    // link keeps what was chosen since.
    if (wrote) setSaveFailed(!saveGuideProgress(userId, { ...(input() as unknown as Record<string, unknown>), ...(stashId ? { stashId } : {}) }, step));
    else clearGuideProgress(userId);
    // input() reads the same state as the list below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, followUps, unknown, conditions, name, withAi, share, microTask, founderVeto, step, userId, choice, ready, stashId]);

  // A fresh, private start: nothing shared and no old challenge, call or
  // model carried over (Codex, afc00e78), only what this page itself asks.
  function startOver() {
    clearGuideProgress(userId);
    setAnswers({});
    setFollowUps({});
    setUnknown([]);
    setConditions({});
    setName("");
    setShare(!!challenge || !!forCall);
    setChallengeSlug(challenge?.slug);
    setCallSlug(forCall?.slug);
    setModelSlug(model?.slug);
    setWithAi(!withoutAi && (aiAvailable || !isLoggedIn));
    setResumed(false);
    setStep(0);
  }

  function keepBegun() {
    if (!choice) return;
    resume(choice.saved);
    dropOwnGuideHandoff();
    dropSharedGuideHandoff();
    setChoice(null);
  }

  function chooseNew() {
    dropOwnGuideHandoff();
    dropSharedGuideHandoff();
    setChoice(null);
  }

  const go = (s: number) => {
    setStep(s);
    window.scrollTo({ top: 0 });
  };

  // "Nästa" on a vague answer asks one follow-up first (worded by the AI
  // when it's on); "Nästa" again moves on, answered or not.
  async function next() {
    if (area && !followUps[area] && !unknown.includes(area) && isVagueAnswer(answers[area] ?? "")) {
      // Without AI the fixed follow-up is used and nothing is sent.
      let suggestion: Awaited<ReturnType<typeof suggestGuideFollowUp>> = null;
      if (withAi) {
        setThinking(true);
        suggestion = await suggestGuideFollowUp(area, answers[area] ?? "", answers.dream).catch(() => null);
        setThinking(false);
      }
      // The AI found the answer concrete enough: move on.
      if (!suggestion || !("none" in suggestion)) {
        const question = suggestion?.question ?? t(`questions.${area}.followUp`);
        setFollowUps((f) => ({ ...f, [area]: { question, answer: "" } }));
        return;
      }
    }
    go(Math.min(step + 1, summaryStep));
  }

  function markUnknown(a: GuideArea, value: boolean) {
    setUnknown((u) => (value ? [...new Set([...u, a])] : u.filter((x) => x !== a)));
  }

  function create(ai: boolean) {
    setError(false);
    const data = { ...input(), withAi: ai };
    // The version as the guide saved it, to clear exactly that one after.
    const saved = input() as unknown as Record<string, unknown>;
    if (!isLoggedIn) {
      const handoff = saveGuideHandoff({ ...data, toLogin: true });
      startCreating(async () => {
        // Also on the server, so the answers survive a login link that
        // opens on another origin or in another browser.
        const id = await stashGuide(data).catch(() => null);
        const params = new URLSearchParams();
        if (id) params.set("guide", id);
        if (handoff) params.set(HANDOFF_PARAM, handoff);
        const back = params.size ? `${pathname}?${params}` : pathname;
        router.push(`/login?from=dream&callbackUrl=${encodeURIComponent(back)}`);
      });
      return;
    }
    startCreating(async () => {
      try {
        const res = await createProjectFromGuide(data, stashId);
        if (res && "draftLimit" in res) setDraftLimit(res.draftLimit);
        if (res && "openDreamLimit" in res) setOpenDreamLimit(res.openDreamLimit);
        if (res && "targetClosed" in res) setTargetClosed(res.targetClosed);
      } catch (e) {
        // A redirect (to the new project) is thrown on purpose.
        if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) {
          // Made: the project holds it now, so both copies go. Not when the
          // redirect is to logging in (an expired session): then it's kept.
          // Only the copies of the dream just made: another one begun in
          // another tab stays (Codex, 0ffcf116).
          if (!String((e as { digest: unknown }).digest).includes("/login")) {
            // Exactly this version: a newer one of the same dream in another
            // tab stays (Codex, a2c0dabb8).
            clearGuideProgressFor(userId, saved);
            clearGuideProgressFor(null, saved);
          }
          throw e;
        }
        setError(true);
      }
    });
  }

  const progress = Math.round(((step + 1) / steps) * 100);
  const answeredAny = GUIDE_AREAS.some((a) => answers[a]?.trim() && !unknown.includes(a));

  return (
    <div className="mx-auto max-w-2xl py-6">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-dark-slate/45">{t("overline")}</p>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-dark-slate/10">
        <div className="h-full rounded-full bg-seagrass transition-all" style={{ width: `${progress}%` }} />
      </div>
      <p className="mt-1 text-right text-xs text-dark-slate/45">{t("progress", { step: step + 1, total: steps })}</p>
      {choice ? (
        <div role="group" aria-labelledby="guide-choice" className="mt-3 rounded-xl border border-seagrass/30 bg-seagrass/5 px-4 py-3 text-sm text-dark-slate">
          <p id="guide-choice" className="m-0">{t("choice", { saved: choice.saved.answers?.dream ?? "", incoming: choice.incoming.answers?.dream ?? "" })}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={keepBegun} className="rounded-full border border-seagrass px-3 py-1 text-sm font-semibold text-dark-slate hover:bg-white">{t("choiceKeep")}</button>
            <button type="button" onClick={chooseNew} className="rounded-full bg-seagrass px-3 py-1 text-sm font-semibold text-white hover:bg-seagrass/90">{t("choiceNew")}</button>
          </div>
        </div>
      ) : resumed ? (
        <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-seagrass/30 bg-seagrass/5 px-4 py-2.5 text-sm text-dark-slate">
          <span>{t("resumed")}</span>
          <button type="button" onClick={startOver} className="text-sm font-semibold text-dark-slate/70 underline underline-offset-2 hover:text-dark-slate">{t("startOver")}</button>
        </div>
      ) : step === 0 && (
        <p className="mt-2 text-xs text-dark-slate/60">{t("notPublished")}</p>
      )}
      {saveFailed && <p role="alert" className="mt-2 text-xs text-[#8A2A0B]">{t("saveFailed")}</p>}
      {/* Nothing goes on until the person has chosen which dream (Codex, 0ffcf116). */}
      <div inert={!!choice} aria-hidden={choice ? true : undefined} className={choice ? "opacity-40" : undefined}>

      <div className="mt-4 rounded-3xl border border-dark-slate/10 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-16px_rgba(0,0,0,0.15)] sm:p-8">
        {area && (
          <>
            {step === 0 && forCall && (
              <p className="mb-4 rounded-xl border border-seagrass/30 bg-seagrass/5 p-3 text-sm text-dark-slate/75">
                {t("forCall", { funder: forCall.funder, title: forCall.title })}
              </p>
            )}
            {step === 0 && model && (
              <p className="mb-4 rounded-xl border border-seagrass/30 bg-seagrass/5 p-3 text-sm text-dark-slate/75">
                {t("fromModel", { title: model.title })}
              </p>
            )}
            {step === 0 && challenge && (
              <p className="mb-4 rounded-xl border border-seagrass/30 bg-seagrass/5 p-3 text-sm text-dark-slate/75">
                {t("forChallenge", { organisation: challenge.organisation, title: challenge.title })}
              </p>
            )}
            {step === 0 && <p className="mb-4 text-sm text-dark-slate/65">{t("intro")}</p>}
            <p className="text-xs font-semibold uppercase tracking-wide text-seagrass">{t(`questions.${area}.area`)}</p>
            <h1 className={`${newHomeDisplayFont.className} mt-1 text-2xl font-bold text-dark-slate sm:text-3xl`}>{t(`questions.${area}.title`)}</h1>
            <p className="mt-2 text-sm text-dark-slate/65">{t(`questions.${area}.help`)}</p>
            {unknown.includes(area) ? (
              <div className="mt-4 rounded-xl border border-dashed border-[#E08A00]/50 bg-[#E08A00]/5 p-4 text-sm text-dark-slate/75">
                {t("unknownNote")}
                <button type="button" onClick={() => markUnknown(area, false)} className="ml-2 font-medium text-seagrass hover:underline">
                  {t("answerAnyway")}
                </button>
              </div>
            ) : (
              <>
                <label htmlFor={`guide-${area}`} className="sr-only">
                  {t(`questions.${area}.title`)}
                </label>
                <textarea
                  id={`guide-${area}`}
                  key={area}
                  autoFocus
                  rows={4}
                  maxLength={MAX_ANSWER_LENGTH}
                  value={answers[area] ?? ""}
                  onChange={(e) => {
                    setAnswers({ ...answers, [area]: e.target.value });
                    // A rewritten answer may not need the follow-up any more.
                    if (followUps[area] && !followUps[area]!.answer) setFollowUps((f) => ({ ...f, [area]: undefined }));
                  }}
                  placeholder={t("examplePrefix", { example: t(`questions.${area}.example`) })}
                  className="mt-4 w-full rounded-xl border border-dark-slate/20 px-4 py-3 text-sm text-dark-slate placeholder:text-dark-slate/35 focus:border-seagrass focus:outline-none"
                />
                {thinking && <p className="mt-3 text-sm text-dark-slate/50">{t("followUpThinking")}</p>}
                {followUps[area] && (
                  <div className="mt-3 rounded-xl border border-seagrass/30 bg-seagrass/5 p-4">
                    <label htmlFor={`guide-${area}-followup`} className="text-sm font-medium text-dark-slate">
                      {followUps[area]!.question}
                    </label>
                    <textarea
                      id={`guide-${area}-followup`}
                      autoFocus
                      rows={2}
                      maxLength={MAX_ANSWER_LENGTH}
                      value={followUps[area]!.answer}
                      onChange={(e) => setFollowUps({ ...followUps, [area]: { ...followUps[area]!, answer: e.target.value } })}
                      className="mt-2 w-full rounded-lg border border-dark-slate/15 bg-white px-3 py-2 text-sm focus:border-seagrass focus:outline-none"
                    />
                    <p className="text-[11px] text-dark-slate/45">{t("followUpHint")}</p>
                  </div>
                )}
              </>
            )}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className="min-h-6 text-sm text-dark-slate/60 hover:text-dark-slate disabled:opacity-30">
                {t("back")}
              </button>
              <span className="flex items-center gap-4">
                {!unknown.includes(area) && (
                  <button
                    type="button"
                    onClick={() => {
                      markUnknown(area, true);
                      go(step + 1);
                    }}
                    className="min-h-6 text-sm text-dark-slate/55 hover:text-dark-slate"
                  >
                    {t("unknown")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={next}
                  disabled={thinking}
                  className="rounded-full bg-seagrass px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-seagrass/90 disabled:opacity-60"
                >
                  {t("next")}
                </button>
              </span>
            </div>
          </>
        )}

        {step === GUIDE_AREAS.length && (
          <>
            <p className="text-xs font-semibold uppercase tracking-wide text-seagrass">{t("conditions.area")}</p>
            <h1 className={`${newHomeDisplayFont.className} mt-1 text-2xl font-bold text-dark-slate sm:text-3xl`}>{t("conditions.heading")}</h1>
            <Chips
              label={t("conditions.time")}
              options={(Object.keys(WEEKLY_HOURS) as WeeklyHoursKey[]).map((k) => [k, t(`conditions.timeOptions.${k}`)])}
              value={conditions.time}
              onPick={(v) => setConditions({ ...conditions, time: v })}
            />
            <Chips
              label={t("conditions.team")}
              options={TEAM_MODES.map((k) => [k, t(`conditions.teamOptions.${k}`)])}
              value={conditions.team}
              onPick={(v) => setConditions({ ...conditions, team: v })}
            />
            <Chips
              label={t("conditions.ambition")}
              options={AMBITIONS.map((k) => [k, t(`conditions.ambitionOptions.${k}`)])}
              value={conditions.ambition}
              onPick={(v) => setConditions({ ...conditions, ambition: v })}
            />
            <label className="mt-5 block text-sm font-medium text-dark-slate">
              {t("conditions.nameLabel")} <span className="font-normal text-dark-slate/50">{t("conditions.nameOptional")}</span>
              <input
                value={name}
                maxLength={MAX_NAME_LENGTH}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-dark-slate/20 px-4 py-2.5 text-sm focus:border-seagrass focus:outline-none"
              />
            </label>
            <div className="mt-6 flex items-center justify-between">
              <button type="button" onClick={() => go(step - 1)} className="text-sm text-dark-slate/60 hover:text-dark-slate">
                {t("back")}
              </button>
              <button type="button" onClick={() => go(summaryStep)} className="rounded-full bg-seagrass px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-seagrass/90">
                {t("conditions.toSummary")}
              </button>
            </div>
          </>
        )}

        {step === summaryStep && (
          <>
            {backFromLogin && <p className="mb-3 rounded-xl bg-seagrass/5 p-3 text-sm text-dark-slate/75">{t("summary.welcomeBack")}</p>}
            {askName && (
              <div className="mb-5 rounded-2xl border border-seagrass/30 bg-seagrass/5 p-4">
                <label htmlFor="dream-founder-name" className="text-sm font-semibold text-dark-slate">
                  {t("summary.yourNameHeading")}
                </label>
                <p className="mt-0.5 text-xs text-dark-slate/60">{t("summary.yourNameHint")}</p>
                <input
                  id="dream-founder-name"
                  type="text"
                  autoComplete="given-name"
                  value={founderName}
                  maxLength={MAX_FOUNDER_NAME_LENGTH}
                  onChange={(e) => setFounderName(e.target.value)}
                  placeholder={t("summary.yourNamePlaceholder")}
                  className="mt-2 w-full rounded-xl border border-dark-slate/15 bg-white px-3 py-2 text-sm text-dark-slate focus:border-seagrass focus:outline-none"
                />
              </div>
            )}
            <p className="text-xs font-semibold uppercase tracking-wide text-seagrass">{t("summary.area")}</p>
            <h1 className={`${newHomeDisplayFont.className} mt-1 text-2xl font-bold text-dark-slate sm:text-3xl`}>{t("summary.heading")}</h1>
            <ul className="mt-4 flex flex-col gap-3">
              {GUIDE_AREAS.map((a, i) => (
                <li key={a} className="rounded-xl border border-dark-slate/10 bg-dry-sage/5 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-dark-slate/50">{t(`questions.${a}.area`)}</p>
                    <button type="button" onClick={() => go(i)} className="text-xs text-seagrass hover:underline">
                      {t("change")}
                    </button>
                  </div>
                  {unknown.includes(a) ? (
                    <p className="mt-1 text-sm text-[#9a5f00]">{t("unknownSummary")}</p>
                  ) : (
                    <p className="mt-1 whitespace-pre-line text-sm text-dark-slate/80">
                      {[answers[a], followUps[a]?.answer].filter((s) => s?.trim()).join("\n") || <span className="text-dark-slate/35">{t("noAnswer")}</span>}
                    </p>
                  )}
                </li>
              ))}
              {/* Only for running it yourself: dimmed when sharing, not
                  removed, so nothing is lost if the choice changes back. */}
              <li className={`rounded-xl border border-dark-slate/10 bg-dry-sage/5 p-3 text-sm text-dark-slate/80 transition-opacity ${share ? "opacity-45" : ""}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-dark-slate/50">{t("conditions.area")}</p>
                  {share ? (
                    <span className="text-xs text-dark-slate/50">{t("summary.conditionsDriveOnly")}</span>
                  ) : (
                    <button type="button" onClick={() => go(GUIDE_AREAS.length)} className="text-xs text-seagrass hover:underline">
                      {t("change")}
                    </button>
                  )}
                </div>
                <p className="mt-1">
                  {[
                    conditions.time && t(`conditions.timeOptions.${conditions.time}`),
                    conditions.team && t(`conditions.teamOptions.${conditions.team}`),
                    conditions.ambition && t(`conditions.ambitionOptions.${conditions.ambition}`),
                    name.trim(),
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </p>
              </li>
            </ul>

            {currentSearch?.status !== "done" && searchText.length >= 3 && (
              <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-dark-slate/10 p-4">
                <p role={currentSearch?.status === "error" ? "alert" : undefined} className="min-w-0 flex-1 text-sm text-dark-slate/75">
                  {currentSearch?.status === "error" ? t("summary.similarError") : t("summary.similarAsk")}
                </p>
                <button type="button" onClick={searchSimilar} disabled={currentSearch?.status === "searching"} className="gt-control rounded-full border border-action px-4 py-2 text-sm font-semibold text-action hover:bg-mint disabled:opacity-60">
                  {currentSearch?.status === "searching" ? t("summary.similarSearching") : t("summary.similarSearch")}
                </button>
              </div>
            )}
            {currentSearch?.status === "done" && similar.length === 0 && (
              <p role="status" className="mt-5 text-sm text-dark-slate/65">{t("summary.similarNone")}</p>
            )}
            {similar.length > 0 && (
              <div className="mt-5 rounded-2xl border border-[#E08A00]/30 bg-[#E08A00]/5 p-4">
                <p className="text-sm font-semibold text-dark-slate">{t("summary.similarHeading")}</p>
                <ul className="mt-2 flex flex-col gap-2">
                  {similar.map((s) => (
                    <li key={s.slug} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3">
                      <span className="min-w-0 text-sm font-medium text-dark-slate">{s.title}</span>
                      {/* New tab, so the answers here aren't lost. */}
                      <span className="flex gap-3 text-xs font-medium">
                        <a href={`/projects/${s.slug}`} target="_blank" rel="noopener" className="text-seagrass hover:underline">
                          {t("summary.similarRead")}
                        </a>
                        <a href={`/projects/${s.slug}/ide`} target="_blank" rel="noopener" className="text-seagrass hover:underline">
                          {t("summary.similarHelp")}
                        </a>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <p className="mt-6 text-sm font-semibold text-dark-slate">{t("summary.choiceHeading")}</p>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
              <ChoiceCard active={!share} onClick={() => setShare(false)} title={t("summary.driveTitle")} body={t("summary.driveBody")} />
              <ChoiceCard active={share} onClick={() => setShare(true)} title={t("summary.shareTitle")} body={t("summary.shareBody")} />
            </div>

            <label className="mt-4 flex items-start gap-3 rounded-xl border border-dark-slate/10 bg-white p-3 text-sm text-dark-slate/80">
              <input type="checkbox" checked={microTask} onChange={(e) => setMicroTask(e.target.checked)} className="mt-0.5 h-4 w-4 accent-seagrass" />
              <span>
                <span className="block font-semibold text-dark-slate">{t("summary.microTaskLabel")}</span>
                <span className="mt-0.5 block text-xs text-dark-slate/60">{t("summary.microTaskHint")}</span>
              </span>
            </label>

            {/* Förebild (#481): only for a project of your own. */}
            {!share && (models.length > 0 || model) && (
              <label className="mt-6 block">
                <span className="text-sm font-semibold text-dark-slate">{t("summary.modelHeading")}</span>
                <span className="mt-0.5 block text-xs text-dark-slate/60">{t("summary.modelHint")}</span>
                <select
                  value={modelSlug ?? ""}
                  onChange={(e) => setModelSlug(e.target.value || undefined)}
                  className="mt-2 w-full rounded-xl border border-dark-slate/15 bg-white px-3 py-2 text-sm text-dark-slate"
                >
                  <option value="">{t("summary.modelNone")}</option>
                  {[...(model && !models.some((m) => m.slug === model.slug) ? [model] : []), ...models].map((m) => (
                    <option key={m.slug} value={m.slug}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {atDraftLimit && (
              <div className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4">
                <p className="text-sm font-semibold text-amber-900">{t("summary.draftLimitHeading", { max: MAX_DRAFTS })}</p>
                <p className="mt-1 text-sm text-amber-900/80">{t("summary.draftLimitBody")}</p>
                <ul className="mt-3 flex flex-col gap-2">
                  {draftLimit!.map((d) => (
                    <li key={d.slug} className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 text-sm">
                      <span className="min-w-0 truncate text-dark-slate">{d.title}</span>
                      <Link href={`/projects/${d.slug}`} className="shrink-0 font-medium text-seagrass hover:underline">
                        {t("summary.draftLimitOpen")}
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-amber-900/70">{t("summary.draftLimitShareHint")}</p>
              </div>
            )}

            <div className="mt-5 rounded-2xl border border-dark-slate/10 p-4">
              <p className="text-sm font-semibold text-dark-slate">{share ? t("summary.whatHappensShareDream") : t("summary.whatHappens")}</p>
              {isLoggedIn && !aiAvailable ? (
                <p className="mt-2 text-xs text-dark-slate/55">{t("summary.aiUnavailable")}</p>
              ) : (
                <div className="mt-2 flex gap-2 text-xs">
                  <button type="button" aria-pressed={withAi} onClick={() => setWithAi(true)} className={`rounded-full px-3 py-1 ${withAi ? "bg-seagrass text-white" : "border border-dark-slate/15 text-dark-slate/60"}`}>
                    {t("summary.withAi")}
                  </button>
                  <button type="button" aria-pressed={!withAi} onClick={() => setWithAi(false)} className={`rounded-full px-3 py-1 ${!withAi ? "bg-seagrass text-white" : "border border-dark-slate/15 text-dark-slate/60"}`}>
                    {t("summary.withoutAi")}
                  </button>
                </div>
              )}
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-dark-slate/75">
                {share ? (
                  <>
                    <li>{t("summary.shareDream1")}</li>
                    <li>{t("summary.shareDream2")}</li>
                    {withAi && (!isLoggedIn || aiAvailable) && <li>{t("summary.shareDreamAi")}</li>}
                    <li>{t("summary.shareDream3")}</li>
                  </>
                ) : withAi ? (
                  <>
                    <li>{t("summary.ai1")}</li>
                    <li>{t("summary.ai2")}</li>
                  </>
                ) : (
                  <>
                    <li>{t("summary.manual1")}</li>
                    <li>{t("summary.manual2")}</li>
                  </>
                )}
                <li>{t("summary.openQuestions")}</li>
                {!share && <li>{t("summary.draftNote")}</li>}
              </ul>
            </div>

            {/* Grundarens veto (#917): an open dream is for someone else to drive, so it isn't asked there. */}
            {!share && <FounderVetoChoice value={founderVeto} onChange={setFounderVeto} />}

            {targetClosed && (
              <div role="alert" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <p>{targetClosed === "challenge" ? t("summary.challengeClosed") : t("summary.callClosed")}</p>
                <div className="mt-2 flex flex-wrap gap-3">
                  <button type="button" onClick={() => { setTargetClosed(null); go(0); }} className="font-semibold text-seagrass hover:underline">
                    {t("summary.backToAnswers")}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTargetClosed(null); setShare(false); setChallengeSlug(undefined); setCallSlug(undefined); }}
                    className="font-semibold text-seagrass hover:underline"
                  >
                    {t("summary.continueAsDraft")}
                  </button>
                </div>
              </div>
            )}

            {share && openDreamLimit && (
              <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                {t("summary.openDreamLimit", { max: openDreamLimit })}
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-xl border border-coral/40 bg-coral/5 p-3 text-sm text-dark-slate/80">
                {share ? t("summary.errorShare") : t("summary.error")}
                {withAi && (
                  <button type="button" onClick={() => create(false)} className="ml-2 font-medium text-seagrass hover:underline">
                    {t("summary.retryWithoutAi")}
                  </button>
                )}
              </div>
            )}

            <div className="mt-6 flex items-center justify-between">
              <button type="button" onClick={() => go(step - 1)} className="text-sm text-dark-slate/60 hover:text-dark-slate">
                {t("back")}
              </button>
              <button
                type="button"
                onClick={() => create(withAi)}
                disabled={creating || !answeredAny || atDraftLimit}
                className="rounded-full bg-seagrass px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-seagrass/90 disabled:opacity-60"
              >
                {share ? (creating ? t("summary.sharing") : t("summary.shareDreamButton")) : creating ? t("summary.creating") : t("summary.create")}
              </button>
            </div>
            {!isLoggedIn && <p className="mt-3 text-right text-xs text-dark-slate/50">{share ? t("summary.loginNoteShare") : t("summary.loginNote")}</p>}
          </>
        )}
      </div>

      <p className="mt-6 text-center text-xs text-dark-slate/45">
        {t.rich("formInstead", {
          link: (chunks) => (
            <Link href="/projects/new?manual=1" className="text-seagrass hover:underline">
              {chunks}
            </Link>
          ),
        })}
      </p>
      </div>
    </div>
  );
}

function ChoiceCard({ active, onClick, title, body }: { active: boolean; onClick: () => void; title: string; body: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex flex-1 items-start gap-3 rounded-2xl border-2 p-4 text-left transition-colors ${active ? "border-seagrass bg-seagrass/5" : "border-dark-slate/15 hover:border-dark-slate/30"}`}
    >
      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${active ? "border-seagrass" : "border-dark-slate/25"}`}>
        {active && <span className="h-2.5 w-2.5 rounded-full bg-seagrass" />}
      </span>
      <span>
        <span className="block text-sm font-semibold text-dark-slate">{title}</span>
        <span className="mt-1 block text-[13px] leading-snug text-dark-slate/65">{body}</span>
      </span>
    </button>
  );
}

function Chips<K extends string>({ label, options, value, onPick }: { label: string; options: [K, string][]; value?: K; onPick: (v: K) => void }) {
  return (
    <div className="mt-5">
      <p className="text-sm font-medium text-dark-slate">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(([k, text]) => (
          <button
            key={k}
            type="button"
            aria-pressed={value === k}
            onClick={() => onPick(k)}
            className={`rounded-full px-4 py-2 text-sm transition ${value === k ? "bg-seagrass text-white" : "border border-dark-slate/15 text-dark-slate/70 hover:border-seagrass"}`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
