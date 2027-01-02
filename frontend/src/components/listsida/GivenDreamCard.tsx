import { useTranslations } from "next-intl";
import { ArrowRight, Gift } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import type { GivenDreamCardData } from "@/lib/givenDreams";
import { givenDreamHref } from "@/lib/givenDreamRules";
import { CARD, tone } from "./styles";

// A long word has to fit on one line: the browser can't always hyphenate Swedish.
function titleSize(title: string): string {
  const longest = Math.max(...title.split(/[\s-]+/).map((w) => w.length));
  if (longest > 17) return "text-[21px]";
  return longest > 13 || title.length > 40 ? "text-[25px]" : "text-[31px]";
}

// A dream given away without a name, among the open dreams: the whole of it is said large.
export default function GivenDreamCard({ dream }: { dream: GivenDreamCardData }) {
  const t = useTranslations("GivenDream");
  const { thoughts, projects } = dream._count;
  return (
    <Link href={givenDreamHref(dream.id)} className={`${CARD} ${tone("dream").ring}`}>
      <span className={`flex min-h-[250px] flex-1 flex-col p-4 ${tone("dream").tint}`}>
        <span className="flex items-center gap-2 text-[15px] font-semibold"><Gift className="h-5 w-5 shrink-0" aria-hidden />{t("badge")}</span>
        <span lang={dream.locale} className={`${newHomeDisplayFont.className} mt-auto pt-5 font-extrabold leading-[1.12] tracking-tight ${titleSize(dream.text)}`}><span className="line-clamp-6 hyphens-auto break-words">{dream.text}</span></span>
      </span>
      <span className="flex flex-col p-4 pb-5">
        <span className="text-base leading-snug text-[#4A514D]">{t("thoughts", { count: thoughts })}</span>
        <span className={`flex items-center justify-between gap-2 pt-4 text-[15px] font-semibold ${tone("dream").link}`}>
          {projects ? t("projects", { count: projects }) : t("seeksDriver")}
          <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden />
        </span>
      </span>
    </Link>
  );
}
