import { getTranslations } from "next-intl/server";
import { Clock, Star } from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { FirstHelp } from "@/lib/firstHelp";
import { DISPLAY } from "./pageStyle";

const SOLID = "inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--c)] px-6 text-[16px] font-bold text-white hover:opacity-90";
const LINK = "inline-flex min-h-11 items-center text-[15px] font-bold text-[var(--c)] underline underline-offset-4";

// The first thing someone new in the team meets (#1000), on a phone above the
// picture: one task to look at. They take it, or not, on the card itself.
export default async function FirstHelpBox({ slug, help, name }: { slug: string; help: FirstHelp; name: string | null }) {
  const [t, tFirst] = await Promise.all([getTranslations("FirstHelp"), getTranslations("FirstTasks")]);
  const board = `/projects/${slug}/tasks`;
  const free = `${board}?visa=lediga`;
  const story = `/projects/${slug}#berattelsen`;
  return (
    <section aria-labelledby="first-help" className="order-first rounded-[20px] bg-[var(--t)] p-4 text-[#1D2B26] sm:p-5 lg:order-none">
      <p className="m-0 text-[15px] font-bold">{name ? t("welcome", { name }) : t("welcomeNoName")}</p>
      <h2 id="first-help" className={`${DISPLAY} m-0 mt-1 text-[24px] font-bold leading-tight`}>{t(help.state === "mine" ? "mineHeading" : help.state === "none" ? "noneHeading" : "heading")}</h2>
      {(help.state === "offer" || help.state === "mine") && (
        <div className="mt-3 rounded-2xl bg-white p-4">
          <p className="m-0 break-words text-[17px] font-bold leading-snug">{help.card.title}</p>
          {help.state === "offer" && (
            <p className="m-0 mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[15px]">
              {help.card.time && <span className="inline-flex items-center gap-1.5"><Clock aria-hidden className="h-4 w-4" />{tFirst(`time_${help.card.time}`)}</span>}
              <span className="inline-flex items-center gap-1 font-bold text-[#7A4B00]"><Star aria-hidden className="h-4 w-4 text-[#E39A00]" fill="currentColor" />{help.card.worth} TT</span>
            </p>
          )}
        </div>
      )}
      {help.state === "none" && <p className="m-0 mt-1 text-[16px]">{t("noneBody")}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
        {help.state === "offer" && <Link href={`${board}?card=${help.card.id}`} className={SOLID}>{t("show")}</Link>}
        {help.state === "mine" && <Link href={`${board}?card=${help.card.id}`} className={SOLID}>{t("toTask")}</Link>}
        {help.state === "offer" && help.more && <Link href={free} className={LINK}>{t("more")}</Link>}
        {help.state === "others" && <Link href={free} className={SOLID}>{t("free")}</Link>}
        {help.state === "none" && <Link href={story} className={SOLID}>{t("read")}</Link>}
      </div>
    </section>
  );
}
