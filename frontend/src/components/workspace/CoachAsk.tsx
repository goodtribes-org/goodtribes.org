"use client";

import AgentFace from "@/components/ai/AgentFace";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";
import { COACH_CORNER_EVENT, isCoachDockAvailable, openCoachDock } from "@/components/CoachDock";
import { useCloseAside } from "./WorkspaceAside";
import { useOnePlace } from "./WorkspaceMode";

/** "Fråga coachen …" at the bottom of the support column (#929): the question
 *  opens the coach's panel as the person's own message. Nothing when there's
 *  no coach. While it shows, the corner's Coachen button is hidden. */
export default function CoachAsk() {
  const t = useTranslations("CoachAsk");
  const closeAside = useCloseAside();
  const onePlace = useOnePlace();
  const [available, setAvailable] = useState(false);
  const [text, setText] = useState("");
  useEffect(() => {
    const update = () => setAvailable(isCoachDockAvailable());
    update();
    window.addEventListener(COACH_CORNER_EVENT, update);
    return () => window.removeEventListener(COACH_CORNER_EVENT, update);
  }, []);
  if (!available || onePlace) return null;
  return (
    <form
      data-coach-ask
      className="mt-auto pt-2"
      onSubmit={(e) => {
        e.preventDefault();
        // The sheet on narrow screens lies above the coach's panel.
        closeAside();
        openCoachDock(text.trim() || undefined);
        setText("");
      }}
    >
      <div className="flex items-center gap-2 rounded-full bg-white py-1.5 pl-1.5 pr-1.5 shadow-[0_4px_18px_-4px_rgba(27,31,29,.28)] focus-within:ring-2 focus-within:ring-action">
        <AgentFace role="coach" size={44} />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          aria-label={t("label")}
          placeholder={t("placeholder")}
          className="h-11 min-w-0 flex-1 bg-transparent text-base text-dark-slate placeholder:text-secondary-ink focus:outline-none"
        />
        <button type="submit" aria-label={text.trim() ? t("send") : t("open")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-action text-white hover:bg-action-hover">
          <Send aria-hidden className="h-[19px] w-[19px]" />
        </button>
      </div>
    </form>
  );
}
