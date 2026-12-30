"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { ArrowUp, Lock } from "lucide-react";
import { countVisitEvent } from "@/components/PageVisitBeacon";
import { MAX_ANSWER_LENGTH } from "@/lib/dreamGuide";
import { saveGuideHandoff, HANDOFF_PARAM } from "@/lib/guideHandoff";

// The start page's dream box (#984, Niklas's sketch 2026-12-25: large, so
// nobody feels held back): the dream, then straight into the conversation
// with the text kept under the key it already keeps across the login round
// trip (gt:dream-guide, never the URL), as the first thing said.
// Shaped like a chat's writing box since 2026-12-30 (Niklas): low until you
// write, grows with the text, one arrow to go on.
// After Codex's review (33251781): both ways into the guide take the text,
// a refused save keeps it on the page, the guide's own limit shows here,
// and starting with a dream counts once (#707's "dream-box-started").
const INPUT_ID = "home-dream";
const COUNTER_FROM = MAX_ANSWER_LENGTH - 200;

const SAVE_FAILED = "gt:home-dream-save-failed";
// One way out of the page at a time: a second press (the arrow twice, or the
// arrow and then the link) neither counts nor navigates again (Codex,
// 60b5a475). Reset when the box is shown again.
let leaving = false;

/** Saves the box's text for the guide and goes there. False when the browser refused. */
function handOverAndGo(push: (href: string) => void): boolean {
  if (leaving) return true;
  const dream = (document.getElementById(INPUT_ID) as HTMLTextAreaElement | null)?.value.trim() ?? "";
  // An empty box hands nothing over, so the guide can bring back what the
  // person wrote last time (lib/guideProgress) instead of an empty start.
  if (!dream) {
    leaving = true;
    push("/projects/new");
    return true;
  }
  const handoff = saveGuideHandoff({ answers: { dream }, withAi: true, fromHome: true, partial: true });
  if (!handoff) {
    window.dispatchEvent(new Event(SAVE_FAILED));
    return false;
  }
  leaving = true;
  countVisitEvent("dream-box-started");
  // The id (never the text) lets the guide take this copy and no other.
  push(`/projects/new?${HANDOFF_PARAM}=${handoff}`);
  return true;
}

export default function HomeDreamBox() {
  const t = useTranslations("NewHomePage.scene");
  const router = useRouter();
  const field = useRef<HTMLTextAreaElement>(null);
  const [dream, setDream] = useState("");
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    leaving = false;
    const failed = () => setSaveFailed(true);
    window.addEventListener(SAVE_FAILED, failed);
    return () => window.removeEventListener(SAVE_FAILED, failed);
  }, []);

  function go(e: React.FormEvent) {
    e.preventDefault();
    handOverAndGo(router.push);
  }

  return (
    <div className="flex flex-col gap-2">
      <form
        onSubmit={go}
        onClick={(e) => { if (e.target === e.currentTarget) field.current?.focus(); }}
        className="cursor-text rounded-[22px] border border-[#C9D3CD] bg-white p-3 shadow-[0_4px_20px_rgba(27,31,29,0.08)] transition-[border-color,box-shadow] hover:border-[#A9B5AE] focus-within:border-[#6B756F] focus-within:shadow-[0_6px_28px_rgba(27,31,29,0.16)] hover:focus-within:border-[#6B756F]"
      >
        <label className="sr-only" htmlFor={INPUT_ID}>{t("dreamPlaceholder")}</label>
        <textarea
          id={INPUT_ID}
          ref={field}
          rows={2}
          value={dream}
          maxLength={MAX_ANSWER_LENGTH}
          aria-describedby="home-dream-note"
          onChange={(e) => {
            setDream(e.target.value);
            setSaveFailed(false);
          }}
          // Enter goes on, Shift+Enter gives a new line. A phone's keyboard has
          // no Shift+Enter, so there Enter stays a new line.
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || window.matchMedia("(pointer: coarse)").matches) return;
            e.preventDefault();
            if (dream.trim()) handOverAndGo(router.push);
          }}
          placeholder={t("dreamPlaceholder")}
          className="field-sizing-content block scroll-mt-32 max-h-72 min-h-16 w-full resize-none bg-transparent px-2 pt-1 text-lg leading-7 text-[#1B1F1D] outline-none placeholder:text-[#5B6460]"
        />
        <div className="mt-2 flex items-center justify-between gap-3 pl-2">
          <p id="home-dream-note" className="text-sm leading-5 text-[#4A514D]">
            <Lock className="mr-1.5 inline h-3.5 w-3.5 -translate-y-px" aria-hidden />{t("dreamNote")}
            {dream.length >= COUNTER_FROM && <> {t("dreamLength", { count: dream.length, max: MAX_ANSWER_LENGTH })}</>}
          </p>
          <button type="submit" title={t("dreamSubmit")} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-action text-white transition-colors hover:bg-action/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D]">
            <span className="sr-only">{t("dreamSubmit")}</span><ArrowUp className="h-5 w-5" strokeWidth={2.25} aria-hidden />
          </button>
        </div>
      </form>
      {saveFailed && (
        <p role="alert" className="mx-5 rounded-lg bg-white/90 px-3 py-2 text-sm text-[#8A2A0B]">
          {t("dreamSaveFailed")}
        </p>
      )}
    </div>
  );
}

/** "Starta ett projekt": the same way in, with whatever is in the box. */
export function HomeStartProjectLink({ label, className }: { label: string; className?: string }) {
  const router = useRouter();
  return (
    <Link
      href="/projects/new"
      className={className}
      onClick={(e) => {
        e.preventDefault();
        // A refused save stays here with the box's message, like the arrow.
        handOverAndGo(router.push);
      }}
    >
      {label}
    </Link>
  );
}
