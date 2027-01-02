import { useTranslations } from "next-intl";
import { ArrowRight, BadgeCheck } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { toProxyUrl } from "@/lib/storageUrl";
import PictureOr from "./PictureOr";
import { CARD, tone } from "./styles";

const display = newHomeDisplayFont.className;
const green = tone("live");
const MAX_SKILLS = 3;

export type OrgCardData = {
  slug: string;
  name: string;
  verified: boolean;
  imageUrl: string | null;
  text: string;
  lang: string;
  category: string | null;
  projects: number;
  question: { title: string; lang: string } | null;
  skills: string[];
};

// An organisation on /org: a wide card, so the list holds up with only a few.
// `index` only varies which part of the meadow one without a picture gets.
export default function OrgCard({ org: o, index }: { org: OrgCardData; index: number }) {
  const t = useTranslations("OrgPage");
  const skills = o.skills.length > MAX_SKILLS ? `${o.skills.slice(0, MAX_SKILLS).join(", ")} +${o.skills.length - MAX_SKILLS}` : o.skills.join(", ");
  const meadow = (
    <span aria-hidden className="absolute inset-0 flex items-center justify-center bg-repeat-x pb-10" style={{ backgroundImage: "url(/img/arbetsyta/kullar.webp)", backgroundSize: "auto 100%", backgroundPosition: `${(index * 41 + 12) % 100}% 100%` }}>
      <span className={`${display} flex h-24 w-24 items-center justify-center rounded-full bg-white text-[52px] font-extrabold text-seagrass shadow-[0_12px_28px_-12px_rgba(18,72,108,.6)]`}>{o.name.trim().charAt(0).toUpperCase()}</span>
    </span>
  );
  return (
    <Link href={`/org/${o.slug}`} className={`${CARD} sm:!flex-row ${green.ring}`}>
      <span className={`relative min-h-[190px] shrink-0 sm:min-h-[250px] sm:w-[42%] ${green.tint}`}>
        {o.imageUrl ? <PictureOr src={toProxyUrl(o.imageUrl)} className="absolute inset-0 h-full w-full object-cover" fallback={meadow} /> : meadow}
      </span>
      <span className="flex min-w-0 flex-1 flex-col p-5">
        <span className={`${display} hyphens-auto break-words font-extrabold leading-tight group-hover:text-seagrass ${o.name.split(/\s/).some((w) => w.length > 18) ? "text-[20px]" : "text-[25px]"}`}>
          {o.name}
          {o.verified && <BadgeCheck role="img" aria-label={t("verifiedTooltip")} className="ml-1.5 inline h-6 w-6 text-seagrass" />}
        </span>
        <span lang={o.text ? o.lang : undefined} className="mt-1.5 line-clamp-3 text-base leading-snug text-[#4A514D]">{o.text || t("noStoryYet")}</span>
        {o.question && <span lang={o.question.lang} className={`mt-4 line-clamp-3 rounded-xl px-3 py-2 text-base font-semibold leading-snug ${green.tint}`}>{t("asks", { question: o.question.title })}</span>}
        {skills && <span className={`mt-3 rounded-xl px-3 py-2 text-base font-semibold leading-snug ${tone("dream").tint}`}>{t("seeks", { skills })}</span>}
        <span className={`mt-auto flex items-center justify-between gap-2 pt-4 text-[15px] font-semibold ${green.link}`}>
          {t("projectCount", { count: o.projects })}{o.category && `, ${o.category.toLowerCase()}`}
          <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden />
        </span>
      </span>
    </Link>
  );
}
