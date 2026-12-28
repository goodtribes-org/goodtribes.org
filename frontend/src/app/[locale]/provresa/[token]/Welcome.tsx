"use client";

import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { keepToken, tellServer } from "@/components/provresa/client";
import { Bubble, GREEN, LINK, QUIET } from "@/components/provresa/look";
import { Link, useRouter } from "@/i18n/navigation";
import type { JourneyState } from "@/lib/testJourneyRules";

type Props = { token: string; journey: { state: JourneyState; host: string; until: string; gone: string } | null };
type View = "hello" | "more" | "consent" | "no" | "back" | "thanks" | "wiped";
const H1 = `${newHomeDisplayFont.className} m-0 text-balance text-[32px] font-bold leading-[1.1] outline-none sm:text-[42px]`;

export default function Welcome({ token, journey }: Props) {
  const t = useTranslations("TestJourney");
  const router = useRouter();
  const s = journey?.state;
  const [view, setView] = useState<View>(s?.wiped ? "wiped" : s?.done ? "thanks" : s?.started ? "back" : "hello");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sure, setSure] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);
  const card = (children: React.ReactNode) => <section className="rounded-[28px] bg-white p-6 shadow-[0_12px_40px_rgba(20,60,90,.14)] sm:p-9">{children}</section>;
  const heading = (text: string) => <h1 ref={top} tabIndex={-1} className={H1}>{text}</h1>;
  if (!journey) return card(<>{heading(t("closedTitle"))}<p className="m-0 mt-4 text-[17px] leading-7">{t("closed")}</p><Link href="/" className={`${GREEN} mt-6`}>{t("toSite")}</Link></>);

  const go = (v: View) => { setView(v); setFailed(false); setTimeout(() => { top.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, 30); };
  const run = async (body: Record<string, unknown>, then: () => void) => {
    setBusy(true);
    setFailed(false);
    const r = await tellServer(token, body);
    setBusy(false);
    if ("error" in r) setFailed(true);
    else then();
  };
  const begin = (watch: boolean) => run({ op: "start", watch }, () => { keepToken(token); router.push("/"); });
  const wrong = failed && <p role="alert" className="m-0 mt-4 text-[16px] font-bold text-[#A33B00]">{t("failed")}</p>;
  const list = (title: string, items: string[], bg: string) => <div className={`rounded-2xl p-5 ${bg}`}><h2 className="m-0 text-[17px] font-bold">{title}</h2><ul className="m-0 mt-2 list-disc space-y-1.5 pl-5 text-[16px] leading-6">{items.map((x) => <li key={x}>{x}</li>)}</ul></div>;

  if (view === "hello") return card(<>{heading(t("title"))}
    <div className="mt-6 space-y-3"><Bubble>{t("hello1", { host: journey.host })}</Bubble><Bubble plain>{t("hello2")}</Bubble></div>
    <Choices busy={busy} items={[[t("yes"), t("yesSub"), () => go("consent")], [t("more"), t("moreSub"), () => go("more")], [t("no"), t("noSub", { day: journey.until }), () => go("no")]]} /></>);
  if (view === "more") return card(<>{heading(t("moreTitle"))}
    <ol className="m-0 mt-5 list-none space-y-4 p-0 text-[17px] leading-7">{(["more0", "more1", "more2"] as const).map((k, i) => <li key={k} className="flex gap-4"><span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#D3EBDD] font-bold">{i + 1}</span>{t(k)}</li>)}</ol>
    <p className={`m-0 mt-5 text-[16px] leading-7 ${QUIET}`}>{t("moreEnd")}</p><button type="button" onClick={() => go("consent")} className={`${GREEN} mt-6`}>{t("moreGo")}</button></>);
  if (view === "consent") return card(<>{heading(t("consentTitle"))}
    <div className="mt-5 grid gap-3 sm:grid-cols-2">{list(t("seeTitle"), [t("see0"), t("see1"), t("see2")], "bg-[#EAF5EF]")}{list(t("seeNotTitle"), [t("seeNot0"), t("seeNot1"), t("seeNot2")], "bg-[#F3F1EA]")}</div>
    <p className={`m-0 mt-4 text-[16px] leading-7 ${QUIET}`}>{t("consent", { day: journey.gone })}</p>
    <Choices busy={busy} items={[[t("ok"), t("okSub"), () => void begin(true)], [t("okLess"), t("okLessSub"), () => void begin(false)], [t("notOk"), t("notOkSub"), () => go("no")]]} />{wrong}</>);
  if (view === "no") return card(<>{heading(t("noTitle"))}<div className="mt-5"><Bubble>{t("noText")}</Bubble></div><div className="mt-5 flex flex-wrap items-center gap-x-6"><Link href="/" className={GREEN}>{t("toSite")}</Link><button type="button" onClick={() => go("hello")} className={LINK}>{t("changed")}</button></div></>);
  if (view === "back") return card(<>{heading(t("backTitle"))}<div className="mt-5"><Bubble>{t("backText")}</Bubble></div><button type="button" onClick={() => { keepToken(token); router.push("/"); }} className={`${GREEN} mt-5`}>{t("goOn")}</button></>);
  if (view === "wiped") return card(<>{heading(t("wipedTitle"))}<div className="mt-5"><Bubble>{t("wiped")}</Bubble></div><Link href="/" className={`${GREEN} mt-5`}>{t("toSite")}</Link></>);
  return card(<>{heading(t("thanksTitle"))}<div className="mt-5"><Bubble>{t("thanks", { host: journey.host })}</Bubble></div>
    <div className="mt-6 rounded-2xl bg-[#F3F6F4] p-5"><h2 className="m-0 text-[17px] font-bold">{t("keepTitle")}</h2><p className="m-0 mt-1 text-[16px] leading-7">{t("keep")}</p></div>
    <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2"><Link href="/" className={GREEN}>{t("toSite")}</Link>{sure ? <button type="button" disabled={busy} onClick={() => void run({ op: "wipe" }, () => { keepToken(null); go("wiped"); })} className={`${LINK} !text-[#A33B00]`}><Trash2 aria-hidden size={17} />{t("wipeSure")}</button> : <button type="button" onClick={() => setSure(true)} className={LINK}><Trash2 aria-hidden size={17} />{t("wipe")}</button>}</div>{wrong}</>);
}

function Choices({ items, busy }: { items: [string, string, () => void][]; busy: boolean }) {
  return <div className="mt-6 overflow-hidden rounded-[22px] border-2 border-[#115C43]">{items.map(([a, b, f], i) => <button key={a} type="button" disabled={busy} onClick={f} className="flex w-full items-center gap-4 border-b border-[#C9D9D1] px-5 py-3.5 text-left last:border-0 hover:bg-[#EAF5EF] focus-visible:bg-[#EAF5EF] disabled:opacity-60"><span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#D3EBDD] font-bold">{i + 1}</span><span><b className="block text-[17px]">{a}</b><span className={`text-[15px] ${QUIET}`}>{b}</span></span></button>)}</div>;
}
