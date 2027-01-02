import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "next-intl";
import { ArrowRight } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { daysLeft, type CHALLENGE_CARD_SELECT } from "@/lib/challenges";
import { resolveChallengeContent } from "@/lib/contentTranslation";
import { htmlToText } from "@/lib/htmlToText";
import { toProxyUrl } from "@/lib/storageUrl";
import { CARD, PILL, PILL_DARK, tone } from "./styles";

const display = newHomeDisplayFont.className;
const green = tone("live");
type Challenge = Prisma.ChallengeGetPayload<{ select: typeof CHALLENGE_CARD_SELECT }>;

// A challenge on /challenges and its organisation's page: the question is the picture.
export function ChallengeListCard({ challenge: c, closed }: { challenge: Challenge; closed?: boolean }) {
  const t = useTranslations("Challenges");
  const text = resolveChallengeContent({ ...c, description: null }, c.translations, useLocale() as Locale);
  const count = c._count.projects;
  const title = <span lang={text.title.lang} className={`${display} line-clamp-6 hyphens-auto break-words text-[25px] font-extrabold leading-[1.1] tracking-tight`}>{text.title.value}</span>;
  return (
    <Link href={`/challenges/${c.slug}`} className={`${CARD} ${green.ring}`}>
      {c.imageUrl
        ? <img src={toProxyUrl(c.imageUrl)} alt="" loading="lazy" className={`h-[190px] w-full object-cover ${closed ? "grayscale" : ""}`} />
        : <span className={`flex min-h-[190px] flex-col justify-end p-4 ${closed ? "bg-[#EDF0EC]" : green.tint}`}>{title}</span>}
      <span className="flex flex-1 flex-col p-4 pb-5">
        {c.imageUrl && <span className="mb-2">{title}</span>}
        <span className="text-base font-semibold">{c.organisation.name}</span>
        {c.supportText && !closed && <span className="mt-0.5 text-base leading-snug text-[#4A514D]">{t("hasSupport")}</span>}
        <span className={`mt-auto flex items-center justify-between gap-2 pt-4 text-[15px] font-semibold ${closed ? "text-[#4A514D]" : green.link}`}>
          {!c.publishedAt ? t("draft") : closed ? t("cardClosed", { count }) : t("cardOpen", { days: daysLeft(c.closesAt), count })}
          <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden />
        </span>
      </span>
    </Link>
  );
}

// The open challenge that closes first, across the whole width, so the page
// holds up with a single one too.
export function FeaturedChallenge({ challenge: c }: { challenge: Challenge & { description: string | null } }) {
  const t = useTranslations("Challenges");
  const text = resolveChallengeContent(c, c.translations, useLocale() as Locale);
  const days = daysLeft(c.closesAt);
  const count = c._count.projects;
  // The first paragraph is enough here; the rest is on the challenge's page.
  const intro = htmlToText(text.description.value ?? "").split("\n")[0];
  const stats = [{ n: days, unit: t("daysUnit", { days }) }, { n: count, unit: t("dreamsUnit", { count }) }];
  return (
    <article className={`overflow-hidden rounded-[24px] ${green.tint}`}>
      {c.imageUrl && <img src={toProxyUrl(c.imageUrl)} alt="" className="h-[220px] w-full object-cover sm:h-[320px]" />}
      <div className="flex flex-col gap-8 p-7 sm:p-10 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-[720px]">
          <p className="text-base font-semibold">{t("asks", { organisation: c.organisation.name })}</p>
          <h3 lang={text.title.lang} className={`${display} mt-1 text-balance hyphens-auto break-words font-extrabold leading-[1.05] tracking-tight ${text.title.value.length > 60 ? "text-[32px] sm:text-[42px]" : "text-[38px] sm:text-[56px]"}`}>{text.title.value}</h3>
          {intro && <p lang={text.description.lang} className="mt-4 line-clamp-4 max-w-[56ch] text-lg leading-relaxed">{intro}</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`/projects/new?challenge=${encodeURIComponent(c.slug)}`} className={`${PILL} ${PILL_DARK}`}>{t("answer")}</Link>
            <Link href={`/challenges/${c.slug}`} className={`${PILL} bg-white text-[#1B1F1D] hover:bg-[#EDF0EC] focus-visible:outline-[#1B1F1D]`}>{t("readMore")}</Link>
          </div>
        </div>
        <ul className="flex shrink-0 gap-10">
          {stats.map((s) => (
            <li key={s.unit}>
              <span className={`${display} block text-[64px] font-extrabold leading-none text-seagrass`}>{s.n}</span>
              <span className="text-base font-semibold">{s.unit}</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}
