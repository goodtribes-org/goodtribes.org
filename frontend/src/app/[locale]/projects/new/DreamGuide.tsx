"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { signIn } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { Gift, Lock, Users } from "lucide-react";
import { Link } from "@/i18n/navigation";
import DraftLimitNotice from "@/components/DraftLimitNotice";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { MAX_DRAFTS, type OwnDraft } from "@/lib/draftLimit";
import { MAX_FOUNDER_NAME_LENGTH, fallbackTitle, type GuideInput } from "@/lib/dreamGuide";
import { TALK_AREAS, parseTalk, type TalkKnown, type TalkMsg } from "@/lib/dreamTalkRules";
import { dropOwnGuideHandoff, dropSharedGuideHandoff, forgetHandoffInUrl, HANDOFF_PARAM, handoffFromUrl, keepGuideHandoff, saveGuideHandoff, takeGuideHandoff } from "@/lib/guideHandoff";
import { GUIDE_KEEP_MS, clearGuideProgress, clearGuideProgressFor, readGuideProgress, saveGuideProgress } from "@/lib/guideProgress";
import DreamTalk, { PRIMARY, QUIET, type Intent, type TalkPhase } from "./DreamTalk";
import { createProjectFromGuide, giveDreamAway, similarDreamsForGuide, stashGuide } from "./guide-actions";

// The start of every project (#984): a conversation about the dream
// (DreamTalk.tsx), and then one card with what happens next. This owns what is
// kept across logging in, reloads and tabs, never in the URL: the questions
// need no account, the login comes when something is saved.

export type ProjectModelOption = { slug: string; title: string };
const PHASES: readonly TalkPhase[] = ["talk", "mirror", "begin", "who", "final"];
const FIELD = "min-h-12 w-full rounded-2xl border border-[#7a938b] bg-white px-4 text-base text-[#17302a]";

// "Dela en idé till utmaningen" (#228): the open challenge this answers.
export type ForChallenge = { slug: string; title: string; organisation: string };
// "Dela en dröm till utlysningen" (#344, #620): the open funding call it's for.
export type ForCall = { slug: string; title: string; funder: string };

// The thanks replace a long conversation: begin where they are, not at the footer.
const toTop = (el: HTMLElement | null) => {
  el?.focus({ preventScroll: true });
  if (el) window.scrollTo({ top: 0 });
};

export default function DreamGuide({
  userId = null,
  lostId,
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
  embedded = false,
}: {
  // Whose answers in progress to keep (lib/guideProgress). Null: logged out.
  userId?: string | null;
  isLoggedIn: boolean;
  // #269: logged in without a name on the account: ask for one at the end,
  // so the project shows who has the dream.
  askName?: boolean;
  // AI configured and the flag on. False logged out: fixed questions there.
  aiAvailable: boolean;
  withoutAi?: boolean;
  // Back from logging in: the answers kept on the server (see
  // dreamGuideStash.ts), for when this origin's localStorage doesn't have them.
  stashed?: GuideInput | null;
  stashId?: string;
  // The link back from the mail names answers that can't be read any more.
  lostId?: string;
  // Logged in: the drafts this person owns (#226). At MAX_DRAFTS, a new
  // project needs one of them published or removed first.
  ownDrafts?: OwnDraft[] | null;
  challenge?: ForChallenge | null;
  forCall?: ForCall | null;
  // Förebild (#481): published projects a new one may start from, and the
  // one picked on its own page ("Starta ett eget med det här som förebild").
  models?: ProjectModelOption[];
  model?: ProjectModelOption | null;
  // On Förverkliga, under that page's own heading.
  embedded?: boolean;
}) {
  const t = useTranslations("DreamTalk");
  const tg = useTranslations("DreamGuide");
  const locale = useLocale();
  const Heading = embedded ? "h2" : "h1";
  const target = !!challenge || !!forCall;

  const [msgs, setMsgs] = useState<TalkMsg[]>([]);
  // In the box but not said yet: kept too.
  const [typed, setTyped] = useState("");
  const [phase, setPhase] = useState<TalkPhase>("talk");
  const [answers, setAnswers] = useState<TalkKnown>({});
  const [intent, setIntent] = useState<Intent>(target ? "share" : "lead");
  const share = intent === "share";
  // Off is only ever chosen (?ai=off). A first draft is asked for, never assumed.
  const [withAi, setWithAi] = useState(!withoutAi);
  const [draft, setDraft] = useState(false);
  const [name, setName] = useState("");
  const [founderName, setFounderName] = useState("");
  // Beslut 8: an open micro task anyone can take, ticked from the start.
  // Others see it once the dream is published; not for one only kept.
  const [microTask, setMicroTask] = useState(true);
  const [challengeSlug, setChallengeSlug] = useState<string | undefined>(challenge?.slug);
  const [callSlug, setCallSlug] = useState<string | undefined>(forCall?.slug);
  const [modelSlug, setModelSlug] = useState<string | undefined>(model?.slug);
  const [draftLimit, setDraftLimit] = useState<OwnDraft[] | null>(ownDrafts && ownDrafts.length >= MAX_DRAFTS ? ownDrafts : null);
  const atDraftLimit = !!draftLimit && !share;
  const [openDreamLimit, setOpenDreamLimit] = useState<number | null>(null);
  // The challenge or call closed while the person wrote: nothing was made.
  const [targetClosed, setTargetClosed] = useState<"challenge" | "call" | null>(null);
  const [declined, setDeclined] = useState<string | null>(null);
  // The search for similar dreams runs only when the person asks for it, and
  // belongs to the text it searched: once that changes, its hits (and a late
  // answer) are no longer shown.
  const [search, setSearch] = useState<{ text: string; status: "searching" | "done" | "error"; hits: { slug: string; title: string }[] } | null>(null);
  const [backFromLogin, setBackFromLogin] = useState(false);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<"create" | "mail" | null>(null);
  const [creating, startCreating] = useTransition();
  // The dream was given away without a name (lib/givenDreams.ts): it's gone from here too.
  const [gaveAway, setGaveAway] = useState(false);
  const [giveError, setGiveError] = useState<"crisis" | "wait" | "error" | null>(null);
  // The saved answers are taken once: a second run of the effect (React's
  // development check) must not take another tab's copy instead.
  const restored = useRef(false);
  const [resumed, setResumed] = useState(false);
  // A new dream from the start page while another one was begun: the
  // person picks (Codex, afc00e78), and nothing is saved over either until then.
  type Saved = GuideInput & { at?: number; fromHome?: boolean; toLogin?: boolean; partial?: boolean; given?: unknown; msgs?: unknown; typed?: unknown; phase?: unknown };
  const [choice, setChoice] = useState<{ saved: Saved; incoming: Saved; incomingFromLogin: boolean } | null>(null);
  // Never an older dream in the place of the one the link was about: say so,
  // and let the person pick (Codex, 0814fa3e2).
  const [lost, setLost] = useState<{ older: Saved | null } | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  // Saving starts once the restored answers are in state (set together with
  // them), so the first renders never overwrite or clear what was just read,
  // also when React runs effects twice in development.
  const [ready, setReady] = useState(false);

  // What the person first said, before anything was read back to them.
  const toldIn = (g: Saved | null) => {
    const typedThen = typeof g?.typed === "string" ? g.typed.trim() : "";
    return parseTalk(g?.msgs).find((m) => m.from === "you")?.text || g?.answers?.dream?.trim() || typedThen;
  };
  // fromLogin: the answers were saved on the way to logging in (only then
  // is "welcome back" true; a restored conversation alone isn't a return).
  const restore = (g: Saved, fromLogin: boolean) => {
    const kept = Object.fromEntries(TALK_AREAS.filter((a) => typeof g.answers?.[a] === "string" && g.answers[a]!.trim()).map((a) => [a, g.answers![a]!])) as TalkKnown;
    const talk = parseTalk(g.msgs);
    const at = PHASES.find((p) => p === g.phase) ?? (fromLogin ? "final" : talk.length || !(kept.people || kept.problem) ? "talk" : "mirror");
    setAnswers(kept);
    // Only the dream (the start page's box): it's the first thing said.
    setMsgs(talk.length || !kept.dream || at !== "talk" ? talk : [{ from: "you", text: kept.dream }]);
    setTyped(typeof g.typed === "string" ? g.typed : "");
    setPhase(at !== "talk" && !kept.dream ? "talk" : at);
    setIntent(g.given === true ? "given" : g.share === true ? "share" : g.later === true ? "later" : g.phase || fromLogin || !target ? "lead" : "share");
    setName(typeof g.name === "string" ? g.name : "");
    // An explicit ?ai=off on this visit wins over the saved choice.
    setWithAi(!withoutAi && g.withAi !== false);
    setDraft(g.draft === true);
    setMicroTask(g.microTask !== false);
    setChallengeSlug(g.challengeSlug ?? challenge?.slug);
    setCallSlug(g.callSlug ?? forCall?.slug);
    setModelSlug(g.modelSlug ?? model?.slug);
    setBackFromLogin(isLoggedIn && fromLogin);
  };
  // What was saved while talking, back where it was left (lib/guideProgress).
  const resume = (g: Saved) => {
    restore(g, false);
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
    // Back from logging in: the server copy belongs to this very return.
    const fromLogin = !!stashed;
    const handedOver = (stashed ? stashed : own && fresh(own) ? own : shared && fresh(shared) ? shared : null) as Saved | null;
    if (handedOver) {
      // Back from logging in again with the same link (a reload): what was
      // chosen and written since wins over the server copy (Codex, a2c0dabb8).
      if (fromLogin && progress && stashId && (progress as { stashId?: string }).stashId === stashId) {
        if (handedOver === shared) dropSharedGuideHandoff();
        forgetHandoffInUrl();
        return resume(progress);
      }
      const incoming = toldIn(handedOver);
      const saved = toldIn(progress);
      if (progress && saved && incoming) {
        // The same dream again: carry on with everything written so far.
        if ((saved === incoming || progress.answers?.dream?.trim() === incoming) && !fromLogin && !handedOver.toLogin) {
          if (handedOver === shared) dropSharedGuideHandoff();
          forgetHandoffInUrl();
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
      forgetHandoffInUrl();
      return restore(handedOver, fromLogin || handedOver.toLogin === true);
    }
    // The mailed link names answers that can't be found here: the server copy
    // (guide), or when that was never made only this browser's own (h). An
    // empty box handed over from the start page isn't a loss.
    const came = (own ?? shared) as Saved | null;
    const missing = lostId ?? (isLoggedIn && (!came || hasAnswers(came)) ? handoffFromUrl() : null);
    if (missing && (progress as { stashId?: string } | null)?.stashId !== missing) return setLost({ older: toldIn(progress) ? progress : null });
    forgetHandoffInUrl();
    // Nothing handed over: what this person wrote last time, where they left off.
    if (progress) resume(progress);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const searchText = answers.dream?.trim() ?? "";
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

  const input = (): GuideInput => ({
    answers, followUps: {}, unknown: [], conditions: {}, name, withAi, draft, share, later: intent === "later",
    microTask, challengeSlug, callSlug, modelSlug: intent === "lead" ? modelSlug : undefined,
    ...(askName && founderName.trim() ? { founderName: founderName.trim() } : {}),
  });
  // Keep the conversation, so stopping halfway and coming back finds it again
  // (lib/guideProgress). Nothing written: nothing kept.
  useEffect(() => {
    if (!ready || choice || lost || gaveAway) return;
    // stashId: which return from logging in this is, so reloading that same
    // link keeps what was chosen since.
    if (msgs.length || answers.dream || typed.trim()) setSaveFailed(!saveGuideProgress(userId, { ...(input() as unknown as Record<string, unknown>), given: intent === "given", msgs, typed, phase, ...(stashId || lostId ? { stashId: stashId ?? lostId } : {}) }, 0));
    else clearGuideProgress(userId);
    // input() reads the same state as the list below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msgs, typed, phase, answers, name, withAi, draft, intent, microTask, modelSlug, userId, choice, lost, ready, stashId, lostId, gaveAway]);

  // A fresh, private start: nothing shared and no old challenge, call or
  // model carried over (Codex, afc00e78), only what this page itself asks.
  function startOver() {
    forgetHandoffInUrl("guide");
    clearGuideProgress(userId);
    setMsgs([]);
    setTyped("");
    setPhase("talk");
    setAnswers({});
    setName("");
    setIntent(target ? "share" : "lead");
    setChallengeSlug(challenge?.slug);
    setCallSlug(forCall?.slug);
    setModelSlug(model?.slug);
    setDraft(false);
    setMicroTask(true);
    setWithAi(!withoutAi);
    setResumed(false);
    setBackFromLogin(false);
    setSentTo(null);
    setDeclined(null);
    setError(null);
    setGaveAway(false);
    setGiveError(null);
  }

  function keepBegun() {
    if (!choice) return;
    resume(choice.saved);
    dropOwnGuideHandoff();
    dropSharedGuideHandoff();
    forgetHandoffInUrl();
    setChoice(null);
  }

  function chooseNew() {
    dropOwnGuideHandoff();
    dropSharedGuideHandoff();
    forgetHandoffInUrl();
    setChoice(null);
  }

  // Logged out: the answers are kept on the server too, so they survive a
  // link that opens on another origin or in another browser, and the link
  // comes back to exactly this dream.
  function mailLink() {
    setError(null);
    const handoff = saveGuideHandoff({ ...input(), toLogin: true });
    startCreating(async () => {
      const id = await stashGuide(input()).catch(() => null);
      const params = new URLSearchParams();
      if (id) params.set("guide", id);
      if (handoff) params.set(HANDOFF_PARAM, handoff);
      if (challengeSlug) params.set("challenge", challengeSlug);
      if (callSlug) params.set("utlysning", callSlug);
      if (!withAi) params.set("ai", "off");
      const res = await signIn("resend", { email: email.trim(), redirect: false, callbackUrl: `/${locale}/projects/new?${params}` }).catch(() => null);
      if (!res || res.error) setError("mail");
      else setSentTo(email.trim());
    });
  }

  // Only the dream itself, as it stands in the card, and never who said it.
  function giveAway() {
    setGiveError(null);
    const dream = answers.dream ?? "";
    startCreating(async () => {
      const res = await giveDreamAway(dream).catch(() => "error" as const);
      if (res !== "given") return setGiveError(res === "empty" ? "error" : res);
      clearGuideProgress(userId);
      clearGuideProgress(null);
      dropOwnGuideHandoff();
      dropSharedGuideHandoff();
      setGaveAway(true);
    });
  }

  function create(wantDraft: boolean) {
    setError(null);
    setDeclined(null);
    const data = { ...input(), draft: wantDraft };
    // The version as it was saved here, to clear exactly that one after.
    const saved = input() as unknown as Record<string, unknown>;
    startCreating(async () => {
      try {
        const res = await createProjectFromGuide(data, stashId);
        if (res && "draftLimit" in res) setDraftLimit(res.draftLimit);
        if (res && "openDreamLimit" in res) setOpenDreamLimit(res.openDreamLimit);
        if (res && "targetClosed" in res) setTargetClosed(res.targetClosed);
        if (res && "declined" in res) setDeclined(res.declined);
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
        setError("create");
      }
    });
  }

  const aboutThis = challenge ? tg("forChallenge", { organisation: challenge.organisation, title: challenge.title })
    : forCall ? tg("forCall", { funder: forCall.funder, title: forCall.title })
    : model ? tg("fromModel", { title: model.title }) : null;
  const allModels = [...(model && !models.some((m) => m.slug === model.slug) ? [model] : []), ...models];
  const change = () => { setSentTo(null); setDeclined(null); setPhase("mirror"); };

  const microTaskChoice = (
    <label className="mb-4 flex cursor-pointer gap-3 text-base">
      <input type="checkbox" checked={microTask} onChange={(e) => setMicroTask(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[#115C43]" />
      <span><b>{tg("summary.microTaskLabel")}</b><span className="block text-sm text-[#33504a]">{t(share ? "microTaskHint" : "microTaskHintPrivate")}</span></span>
    </label>
  );

  const quietBack = () => { setGiveError(null); setMsgs(msgs.slice(0, -1)); setPhase(intent === "share" || intent === "given" ? "who" : "begin"); };
  const give = (
    <div className="mt-6 rounded-3xl bg-[#FFF1E2] p-5 text-[#17302a] sm:p-7">
      <h2 className={`${newHomeDisplayFont.className} m-0 text-2xl font-bold leading-8`}>{t("give.title")}</h2>
      <div className="mt-4 rounded-2xl bg-white p-4 sm:p-5">
        <p className="m-0 whitespace-pre-line text-lg leading-7 [overflow-wrap:anywhere]">{answers.dream}</p>
        <button type="button" onClick={change} className={QUIET}>{t("change")}</button>
      </div>
      <ul className="mb-0 mt-4 list-disc space-y-1.5 pl-5 text-base leading-7">
        {(["only", "read", "noReturn"] as const).map((k) => <li key={k}>{t(`give.${k}`)}</li>)}
      </ul>
      {giveError && <p role="alert" className="mb-0 mt-4 whitespace-pre-line rounded-2xl border border-[#8A2A0B]/40 bg-white p-4 text-base leading-7">{giveError === "crisis" ? t("crisis") : t(`give.${giveError}`)}</p>}
      <button type="button" disabled={creating || !answers.dream?.trim()} onClick={giveAway} className={`${PRIMARY} mt-5`}><Gift size={18} aria-hidden />{creating ? t("working") : t("give.button")}</button>
      <div className="mt-3"><button type="button" onClick={quietBack} className={QUIET}>{t("otherChoice")}</button></div>
    </div>
  );

  const finish = (intent: "lead" | "share" | "later") => (
    <div className="mt-6 rounded-3xl bg-[#E9F4EE] p-5 text-[#17302a] sm:p-7">
      {backFromLogin && <p role="status" className="m-0 mb-4 rounded-2xl bg-white p-3 text-sm">{t("welcomeBack")}</p>}
      <h2 className={`${newHomeDisplayFont.className} m-0 text-2xl font-bold leading-8`}>{t(`end.${intent}.title`)}</h2>
      <p className="mb-0 mt-1 text-base leading-7 text-[#33504a]">{t(`end.${intent}.body`)}</p>
      {/* Exactly what is kept or shown, and nothing else of what was said. */}
      <div className="mt-4 rounded-2xl bg-white p-4 sm:p-5">
        {share && <p className="m-0 mb-2 text-sm font-bold text-[#115C43]">{t("shownAs", { title: fallbackTitle(input()) })}</p>}
        {TALK_AREAS.filter((a) => answers[a]?.trim()).map((a) => (
          <p key={a} className="m-0 mb-2 whitespace-pre-line text-base leading-7 last:mb-0 [overflow-wrap:anywhere]"><b className="block text-sm text-[#1F5A82]">{t(`parts.${a}`)}</b>{answers[a]}</p>
        ))}
        {share && <p className="mb-0 mt-3 text-sm text-[#33504a]">{t("withYourName")}</p>}
        <button type="button" onClick={change} className={QUIET}>{t("change")}</button>
      </div>

      {atDraftLimit && (
        <div className="mt-5">
          <DraftLimitNotice drafts={draftLimit!}>
            <p className="mt-3 text-xs text-amber-900/70">{tg("summary.draftLimitShareHint")}</p>
          </DraftLimitNotice>
        </div>
      )}
      {targetClosed && (
        <div role="alert" className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="m-0">{targetClosed === "challenge" ? tg("summary.challengeClosed") : tg("summary.callClosed")}</p>
          <button type="button" onClick={() => { setTargetClosed(null); setIntent("lead"); setChallengeSlug(undefined); setCallSlug(undefined); }} className={QUIET}>{tg("summary.continueAsDraft")}</button>
        </div>
      )}
      {share && openDreamLimit && <p role="alert" className="mb-0 mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">{tg("summary.openDreamLimit", { max: openDreamLimit })}</p>}
      {declined && <p role="alert" className="mb-0 mt-4 rounded-2xl bg-white p-4 text-base leading-7">{declined}</p>}
      {error && (
        <div role="alert" className="mt-4 rounded-2xl border border-[#8A2A0B]/40 bg-white p-4 text-sm">
          {error === "mail" ? t("mailError") : share ? tg("summary.errorShare") : tg("summary.error")}
          {error === "create" && draft && <button type="button" onClick={() => { setDraft(false); create(false); }} className={`${QUIET} ml-2`}>{tg("summary.retryWithoutAi")}</button>}
        </div>
      )}

      {sentTo ? (
        <div role="status" className="mt-5 rounded-2xl bg-white p-5">
          <p className="m-0 text-lg font-bold">{t("sentTitle")}</p>
          <p className="mb-0 mt-1 text-base leading-7 text-[#33504a]">{t("sentBody", { email: sentTo })}</p>
          <button type="button" onClick={() => setSentTo(null)} className={QUIET}>{t("wrongAddress")}</button>
        </div>
      ) : (
        <form className="mt-5" onSubmit={(e) => { e.preventDefault(); if (isLoggedIn) create(draft); else mailLink(); }}>
          {isLoggedIn ? (
            askName && (
              <label className="mb-4 block text-base font-bold">
                {tg("summary.yourNameHeading")}
                <span className="block text-sm font-normal text-[#33504a]">{tg("summary.yourNameHint")}</span>
                <input type="text" autoComplete="given-name" value={founderName} maxLength={MAX_FOUNDER_NAME_LENGTH} onChange={(e) => setFounderName(e.target.value)} placeholder={tg("summary.yourNamePlaceholder")} className={`${FIELD} mt-2 font-normal`} />
              </label>
            )
          ) : (
            <label className="mb-4 block text-lg font-bold">
              {t("emailLabel")}
              <span className="block text-base font-normal leading-7 text-[#33504a]">{t("emailHelp")}</span>
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${FIELD} mt-2 font-normal`} />
            </label>
          )}
          {share && microTaskChoice}
          <button type="submit" disabled={creating || atDraftLimit || !answers.dream?.trim()} className={PRIMARY}>
            {creating ? t("working") : isLoggedIn ? t(`end.${intent}.button`) : t("sendLink")}
          </button>
          <p className="mb-0 mt-3 flex items-start gap-2 text-sm text-[#33504a]">
            {share ? <Users size={16} className="mt-0.5 shrink-0" aria-hidden /> : <Lock size={16} className="mt-0.5 shrink-0" aria-hidden />}
            <span>{share ? t("seenByAll") : t("seenByYou")}</span>
          </p>
        </form>
      )}

      {!sentTo && (
        <div className="mt-3 flex flex-wrap gap-x-6">
          {target && share && <button type="button" onClick={() => setIntent("lead")} className={QUIET}>{t("keepPrivate")}</button>}
          {!target && <button type="button" onClick={quietBack} className={QUIET}>{t("otherChoice")}</button>}
        </div>
      )}

      {intent !== "later" && !sentTo && (
        <details className="mt-4 border-t border-[#17302a]/15 pt-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">{t("more")}</summary>
          <div className="mt-2 space-y-5 pb-1 text-base">
            <label className="block font-bold">
              {tg("conditions.nameLabel")} <span className="font-normal text-[#33504a]">{tg("conditions.nameOptional")}</span>
              <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className={`${FIELD} mt-1 font-normal`} />
            </label>
            {intent === "lead" && withAi && (!isLoggedIn || aiAvailable) && (
              <label className="flex cursor-pointer gap-3">
                <input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[#115C43]" />
                <span><b>{tg("summary.withAi")}</b><span className="block text-sm text-[#33504a]">{tg("summary.withAiBody")}</span></span>
              </label>
            )}
            {intent === "lead" && microTaskChoice}
            {/* Förebild (#481): only for a project of your own. */}
            {intent === "lead" && allModels.length > 0 && (
              <label className="block">
                <b>{tg("summary.modelHeading")}</b>
                <span className="block text-sm text-[#33504a]">{tg("summary.modelHint")}</span>
                <select value={modelSlug ?? ""} onChange={(e) => setModelSlug(e.target.value || undefined)} className={`${FIELD} mt-2`}>
                  <option value="">{tg("summary.modelNone")}</option>
                  {allModels.map((m) => <option key={m.slug} value={m.slug}>{m.title}</option>)}
                </select>
              </label>
            )}
            {currentSearch?.status !== "done" && searchText.length >= 3 && (
              <div>
                <p role={currentSearch?.status === "error" ? "alert" : undefined} className="m-0 text-sm text-[#33504a]">{currentSearch?.status === "error" ? tg("summary.similarError") : tg("summary.similarAsk")}</p>
                <button type="button" onClick={searchSimilar} disabled={currentSearch?.status === "searching"} className={QUIET}>{currentSearch?.status === "searching" ? tg("summary.similarSearching") : tg("summary.similarSearch")}</button>
              </div>
            )}
            {currentSearch?.status === "done" && similar.length === 0 && <p role="status" className="m-0 text-sm">{tg("summary.similarNone")}</p>}
            {similar.length > 0 && (
              <div>
                <b>{tg("summary.similarHeading")}</b>
                <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
                  {similar.map((s) => (
                    <li key={s.slug} className="rounded-xl bg-white p-3">
                      {/* New tab, so the conversation here isn't lost. */}
                      <a href={`/${locale}/projects/${s.slug}`} target="_blank" rel="noopener" className="font-semibold text-[#115C43] underline underline-offset-4">{s.title}</a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </details>
      )}
    </div>
  );

  if (gaveAway) {
    return (
      <div className="mx-auto max-w-[840px] px-4 pb-16 pt-10">
        <div role="status" className="rounded-[28px] bg-white p-7 text-center text-[#17302a] shadow-[0_12px_40px_rgba(20,60,90,.12)] sm:p-12">
          <Gift size={44} className="mx-auto text-[#B23C00]" aria-hidden />
          <Heading ref={toTop} tabIndex={-1} className={`${newHomeDisplayFont.className} m-0 mt-4 text-3xl font-bold outline-none sm:text-4xl`}>{t("give.doneTitle")}</Heading>
          <p className="mx-auto mb-0 mt-3 max-w-[46ch] text-lg leading-8 text-[#33504a]">{t("give.doneBody")}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <Link href="/projects?behov=open" className={PRIMARY}>{t("give.seeDreams")}</Link>
            <button type="button" onClick={startOver} className={QUIET}>{t("give.another")}</button>
          </div>
        </div>
      </div>
    );
  }

  const NOTE = "rounded-2xl bg-white/90 px-4 py-3 text-left text-sm text-[#17302a]";
  return (
    <div className="mx-auto max-w-[840px] px-4 pb-16 pt-4">
      {choice ? (
        <div role="group" aria-labelledby="guide-choice" className={`${NOTE} mb-4`}>
          <p id="guide-choice" className="m-0">{tg("choice", { saved: toldIn(choice.saved), incoming: toldIn(choice.incoming) })}</p>
          <div className="mt-2 flex flex-wrap gap-x-5">
            <button type="button" onClick={keepBegun} className={QUIET}>{tg("choiceKeep")}</button>
            <button type="button" onClick={chooseNew} className={QUIET}>{tg("choiceNew")}</button>
          </div>
        </div>
      ) : lost ? (
        <div role="group" aria-labelledby="guide-lost" className={`${NOTE} mb-4`}>
          <p id="guide-lost" className="m-0">{tg("lost")}{lost.older && <> {tg("lostOlder", { saved: toldIn(lost.older) })}</>}</p>
          <div className="mt-2 flex flex-wrap gap-x-5">
            <button type="button" onClick={() => window.location.reload()} className={QUIET}>{tg("lostRetry")}</button>
            {lost.older && <button type="button" onClick={() => { forgetHandoffInUrl("guide"); resume(lost.older!); setLost(null); }} className={QUIET}>{tg("choiceKeep")}</button>}
            <button type="button" onClick={() => { forgetHandoffInUrl("guide"); setLost(null); }} className={QUIET}>{tg("lostNew")}</button>
          </div>
        </div>
      ) : resumed && (
        <div role="status" className={`${NOTE} mb-4 flex flex-wrap items-center justify-between gap-x-4`}>
          <span>{t("resumed")}</span>
          <button type="button" onClick={startOver} className={QUIET}>{tg("startOver")}</button>
        </div>
      )}
      {saveFailed && <p role="alert" className={`${NOTE} mb-4`}>{tg("saveFailed")}</p>}
      {/* Nothing goes on until the person has chosen which dream (Codex, 0ffcf116). */}
      <div inert={!!(choice || lost)} aria-hidden={choice || lost ? true : undefined} className={choice || lost ? "opacity-40" : undefined}>
        <DreamTalk
          embedded={embedded}
          msgs={msgs}
          setMsgs={setMsgs}
          draft={typed}
          setDraft={setTyped}
          phase={phase}
          setPhase={setPhase}
          known={answers}
          setKnown={setAnswers}
          coach={isLoggedIn && aiAvailable && withAi}
          paused={!!choice || !ready || !!lost}
          target={target}
          onIntent={setIntent}
          notice={aboutThis && <p className={`${NOTE} mb-0 mt-5`}>{aboutThis}</p>}
          // Not for a challenge or a call: the form would lose which one it was.
          below={!target && (
            <p className="mb-0 mt-8 text-sm text-[#33504a]">{tg("formQuestion")} <Link href="/projects/new?manual=1" className={QUIET}>{tg("formInstead")}</Link></p>
          )}
          final={intent === "given" ? give : finish(intent)}
        />
      </div>
    </div>
  );
}
