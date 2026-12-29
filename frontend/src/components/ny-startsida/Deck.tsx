"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Shuffle } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "./fonts";
import { Photo, useAlbum } from "./Photos";
import type { Snap } from "./album";
import type { StartTask } from "./startPageData";

const display = newHomeDisplayFont.className;

/** First tasks as a pack of cards: how much time do you have? Draw one. */
export default function Deck({ tasks, album }: { tasks: StartTask[]; album: Snap[] }) {
  const t = useTranslations("NewHomePage");
  const times = [...new Set(tasks.map((x) => x.time))];
  const [time, setTime] = useState(times[0]);
  const [drawn, setDrawn] = useState(0);
  const { dialog, open } = useAlbum(album);
  const label = (x: StartTask["time"]) => `${t(`valueSections.time.${x}.number`)} ${t(`valueSections.time.${x}.unit`)}`;
  const hand = tasks.filter((x) => x.time === time);
  const card = hand[drawn % hand.length];
  const snap = (id: Snap["id"]) => album.find((s) => s.id === id)!;
  return (
    <div id="uppgifter" className="@container flex scroll-mt-24 flex-col justify-center">
      <style>{`@keyframes gt-draw{from{opacity:0;transform:translate(26px,-18px) rotate(7deg)}to{opacity:1;transform:none}}.gt-draw{animation:gt-draw .45s cubic-bezier(.2,.8,.2,1)}@media(prefers-reduced-motion:reduce){.gt-draw{animation:none}}`}</style>
      {times.length > 1 && (
        <fieldset>
          <legend className={`${display} text-[26px] font-extrabold leading-tight sm:text-[32px]`}>{t("deck.howLong")}</legend>
          <div className="mt-4 flex flex-wrap gap-3">
            {times.map((x) => (
              <button key={x} type="button" aria-pressed={x === time} onClick={() => { setTime(x); setDrawn(0); }} className={`rounded-full border-[3px] border-seagrass px-5 py-2 text-lg font-bold focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D] sm:px-6 sm:py-2.5 ${x === time ? "bg-seagrass text-white" : "bg-white text-seagrass hover:bg-[#E6F2E4]"}`}>{label(x)}</button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="mt-8 flex flex-col @2xl:flex-row @2xl:items-center">
        <div className="relative z-10 @2xl:w-[60%]">
          {hand.length > 1 && (
            <>
              <span aria-hidden className="absolute inset-0 rotate-[5deg] rounded-[22px] bg-[#7DB77A]" />
              <span aria-hidden className="absolute inset-0 rotate-[2.5deg] rounded-[22px] bg-[#B9DAB5]" />
            </>
          )}
          <div aria-live="polite">
            <div key={card.id} className="gt-draw relative flex flex-col rounded-[22px] bg-white p-6 shadow-[0_4px_20px_rgba(27,31,29,.14)] sm:min-h-[430px] sm:p-8">
              <p className={`${display} flex items-baseline gap-2 text-seagrass`}><span className="text-[60px] font-extrabold leading-[.85] tracking-tight sm:text-[88px]">{t(`valueSections.time.${card.time}.number`)}</span><span className="text-2xl font-bold">{t(`valueSections.time.${card.time}.unit`)}</span></p>
              <p lang={card.project.lang} className={`${display} mt-5 hyphens-auto break-words text-[24px] font-bold leading-[1.15] sm:text-[29px]`}>{card.title}</p>
              {card.why && <p lang={card.project.lang} className="mt-3 text-[17px] leading-snug text-[#3D4540]">{card.why}</p>}
              <p className="mt-4 flex items-center gap-3 text-base leading-tight">
                {card.project.image && <img src={card.project.image} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-full object-cover" />}
                <span className="min-w-0">{t("deck.helps")}<strong lang={card.project.lang} className="block break-words text-[17px]">{card.project.title}</strong><span className="block text-[#4A514D]">{card.place ?? t("deck.remote")}</span></span>
              </p>
              <p className="mt-4 rounded-xl bg-[#E6F2E4] px-4 py-3 text-base font-semibold leading-snug text-seagrass">{t("deck.youGet", { count: card.tokens })}</p>
              <div className="mt-auto flex flex-wrap gap-3 pt-6">
                <Link href={`/projects/${card.project.slug}?take=${card.id}#forsta-uppgifter`} className="inline-flex rounded-full bg-action px-6 py-3 text-base font-bold text-white hover:bg-action-hover focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D]">{t("deck.see")}</Link>
                {hand.length > 1 && <button type="button" onClick={() => setDrawn(drawn + 1)} className="inline-flex items-center gap-2 rounded-full bg-[#F0F2EE] px-5 py-3 text-base font-bold hover:bg-[#DDE2DA] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#1B1F1D]"><Shuffle className="h-5 w-5" aria-hidden /> {t("deck.draw")}</button>}
              </div>
            </div>
          </div>
        </div>
        <div className="hidden @2xl:block @2xl:w-[40%]">
          <Photo snap={snap("coffee")} onOpen={() => open("coffee")} className="relative ml-[9%] w-[88%] -rotate-3" />
          <Photo snap={snap("sprout")} onOpen={() => open("sprout")} className="relative -ml-[6%] mt-[7%] w-[106%] rotate-3" />
        </div>
      </div>
      {dialog}
    </div>
  );
}
