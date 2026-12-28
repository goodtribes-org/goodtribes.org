"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { ArrowRight, Compass, HandHeart, MessageCircleHeart } from "lucide-react";
import { Link } from "@/i18n/navigation";
import AgentFace from "@/components/ai/AgentFace";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { keepWelcome, saveWelcome } from "./actions";
import WelcomePhoto from "./WelcomePhoto";

const display = newHomeDisplayFont.className;
const FIELD = "w-full rounded-2xl border border-[#7a938b] bg-white px-5 py-4 text-lg outline-none placeholder:text-[#5d716b] focus:border-[#115C43] focus:ring-2 focus:ring-[#115C43]/25";
const RING = "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#115C43]";
const GO = `inline-flex min-h-12 items-center gap-2 rounded-full bg-[#115C43] px-7 py-3 text-lg font-bold text-white hover:bg-[#0c4733] disabled:opacity-40 ${RING}`;
const QUIET = "min-h-11 px-2 text-base font-semibold text-[#115C43] underline underline-offset-4 disabled:opacity-40";
const WAYS = [
  { key: "dream", href: "/projects/new", icon: MessageCircleHeart, bg: "bg-[#FFE5CC]" },
  { key: "help", href: "/micro-tasks", icon: HandHeart, bg: "bg-[#DDF0CF]" },
  { key: "look", href: "/projects", icon: Compass, bg: "bg-[#D3E6F5]" },
] as const;

function Coach({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex max-w-[94%] items-end gap-2.5">
      <AgentFace role="coach" size={40} />
      <p className="m-0 min-w-0 break-words rounded-3xl rounded-bl-md bg-[#DCEBF7] px-5 py-3 text-lg leading-7"><span className="sr-only">{name}: </span>{children}</p>
    </div>
  );
}
const You = ({ children }: { children: ReactNode }) => <p className="m-0 ml-auto w-fit max-w-[85%] break-words rounded-3xl rounded-br-md bg-[#D5ECDD] px-5 py-3 text-lg leading-7">{children}</p>;

/** The first conversation (#1046). The questions are fixed; no model is asked.
 *  `back`: where someone was going. They only say their name. */
export default function WelcomeTalk({ start, back, current }: {
  start: "name" | "nameDream" | "nameInvite" | "nameContinue";
  back: string | null;
  current: { name: string; bio: string; image: string | null };
}) {
  const t = useTranslations("WelcomePage");
  const { update } = useSession();
  const [step, setStep] = useState<"name" | "you" | "way">("name");
  const [name, setName] = useState(current.name);
  const [bio, setBio] = useState(current.bio);
  const [image, setImage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [answer, setAnswer] = useState("");
  const [failed, setFailed] = useState(false);
  const [saving, save] = useTransition();
  const now = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (step === "name") return;
    now.current?.focus({ preventScroll: true });
    now.current?.scrollIntoView({ block: "nearest" });
  }, [step]);

  const said = name.trim();

  function keep(fields: Record<string, string>, then: () => void) {
    setFailed(false);
    save(async () => {
      const fd = new FormData();
      for (const [k, v] of Object.entries(fields)) fd.set(k, v);
      try {
        await keepWelcome(fd);
      } catch {
        return setFailed(true);
      }
      then();
      // The name and the picture in the top menu.
      void update();
    });
  }
  function sayName(e: FormEvent) {
    if (back) return; // the form's own action saves and goes on
    e.preventDefault();
    if (said.length > 1) keep({ name: said }, () => setStep("you"));
  }
  function sayYou(e: FormEvent) {
    e.preventDefault();
    const words = bio.trim();
    if (!words && !image) return notNow();
    keep({ name: said, bio: words, image }, () => { setAnswer(words || t("photoAdded")); setStep("way"); });
  }
  function notNow() { setAnswer(t("notNow")); setStep("way"); }

  const error = failed && <p role="alert" className="m-0 mt-4 text-base font-semibold text-[#B00404]">{t("failed")}</p>;

  if (step === "name") {
    return (
      <section className="mx-auto max-w-2xl pt-4 text-center text-[#17302a] sm:pt-10">
        <img src="/agents/coachen-figur.webp" alt="" width={699} height={468} className="mx-auto h-auto w-32 sm:w-36" />
        <h1 className={`${display} m-0 mt-4 text-balance text-4xl font-bold sm:text-5xl`}>{t(`${start}.title`)}</h1>
        <p className="mx-auto mb-0 mt-3 max-w-md text-lg leading-7 text-[#33504a]">{t(`${start}.intro`)}</p>
        <form action={saveWelcome} onSubmit={sayName} className="mt-7">
          {back && <input type="hidden" name="callbackUrl" value={back} />}
          <label htmlFor="welcome-name" className="sr-only">{t("nameLabel")}</label>
          <input id="welcome-name" name="name" required minLength={2} maxLength={80} autoFocus autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("nameLabel")} className={`${FIELD} text-center text-xl`} />
          {error}
          <button className={`${GO} mt-5`} disabled={saving || said.length < 2}>{t(`${start}.go`)} <ArrowRight className="h-5 w-5" aria-hidden /></button>
        </form>
        <p className="mx-auto mb-0 mt-6 max-w-md text-base text-[#33504a]">{t("nameHint")}</p>
      </section>
    );
  }

  return (
    <section aria-label={t("pageTitle")} className="mx-auto max-w-2xl text-[#17302a]">
      <h1 className="sr-only">{t("pageTitle")}</h1>
      <div className="rounded-[28px] bg-white p-5 shadow-[0_12px_40px_rgba(20,60,90,.12)] sm:p-9">
        <div role="log" className="flex flex-col gap-5">
          <Coach name={t("coach")}>{t("askName")}</Coach>
          <You>{said}</You>
          <Coach name={t("coach")}>{t("askYou", { name: said.split(/\s+/)[0] })}</Coach>
          {step === "way" && <><You>{answer}</You><Coach name={t("coach")}>{t("askWay")}</Coach></>}
        </div>
        <div ref={now} tabIndex={-1} className="mt-6 outline-none">
          {step === "you" ? (
            <form onSubmit={sayYou}>
              <div className="flex flex-col gap-4 sm:flex-row">
                <WelcomePhoto current={current.image} onUpload={setImage} onBusy={setUploading} />
                <div className="min-w-0 flex-1">
                  <textarea aria-label={t("bioLabel")} aria-describedby="welcome-bio-hint" value={bio} onChange={(e) => setBio(e.target.value)} rows={4} maxLength={500} placeholder={t("bioPlaceholder")} className={`${FIELD} block resize-none`} />
                  <p id="welcome-bio-hint" className="m-0 mt-1.5 px-1 text-sm text-[#4b625c]">{t("bioHint")}</p>
                </div>
              </div>
              {error}
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
                <button className={GO} disabled={saving || uploading}>{t("save")}</button>
                <button type="button" onClick={notNow} disabled={saving} className={QUIET}>{t("notNow")}</button>
              </div>
            </form>
          ) : (
            <>
              <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-3">
                {WAYS.map((w) => (
                  <li key={w.key}>
                    <Link href={w.href} className={`flex h-full items-center gap-4 rounded-[20px] p-5 hover:brightness-95 sm:flex-col sm:items-start ${w.bg} ${RING}`}>
                      <w.icon className="h-8 w-8 shrink-0" aria-hidden />
                      <span><span className={`${display} block text-[22px] font-extrabold leading-tight`}>{t(`ways.${w.key}.title`)}</span><span className="mt-1 block text-base">{t(`ways.${w.key}.body`)}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="m-0 mt-6 text-base text-[#33504a]">{t("moreLater")} <Link href="/profile/setup" className="font-semibold text-[#115C43] underline underline-offset-4">{t("fullProfile")}</Link></p>
            </>
          )}
        </div>
      </div>
      <p className="m-0 mt-4 text-center text-sm text-[#33504a]">{t("notHuman")}</p>
    </section>
  );
}
