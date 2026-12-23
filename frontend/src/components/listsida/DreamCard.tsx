import { useLocale, useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import type { OpenDreamCardData } from "@/lib/openDreams";
import { sdgIconPath, sdgLabelsFor } from "@/lib/sdg";
import { toProxyUrl } from "@/lib/storageUrl";
import { CARD, tone } from "./styles";

// More goals than this says nothing about the dream (some have all 17).
const MAX_GOALS = 5;

// A long word has to fit on one line: the browser can't always hyphenate Swedish.
export function titleSize(title: string): string {
  const longest = Math.max(...title.split(/[\s-]+/).map((w) => w.length));
  if (longest > 17) return "text-[21px]";
  return longest > 13 || title.length > 40 ? "text-[25px]" : "text-[31px]";
}

// An open dream on /ideas. Few have a picture, so the dream itself is the
// picture: its words, large.
export default function DreamCard({ dream }: { dream: OpenDreamCardData }) {
  const t = useTranslations("OpenDream");
  const locale = useLocale();
  const title = <span className={`${newHomeDisplayFont.className} line-clamp-5 hyphens-auto break-words font-extrabold leading-[1.08] tracking-tight ${titleSize(dream.title)}`}>{dream.title}</span>;
  const interested = dream._count.ownershipInterests;
  return (
    <Link href={`/projects/${dream.slug}`} className={`${CARD} ${tone("dream").ring}`}>
      {dream.imageUrl ? (
        <img src={toProxyUrl(dream.imageUrl)} alt="" loading="lazy" className="h-[190px] w-full object-cover" />
      ) : (
        <span className={`flex min-h-[190px] flex-col justify-end p-4 ${tone("dream").tint}`}>{title}</span>
      )}
      <span className="flex flex-1 flex-col p-4 pb-5">
        {dream.imageUrl && <span className="mb-2">{title}</span>}
        {dream.summary && <span className="line-clamp-4 text-base leading-snug text-[#4A514D]">{dream.summary}</span>}
        {dream.sdgGoals.length > 0 && dream.sdgGoals.length <= MAX_GOALS && (
          <span className="mt-3 flex gap-1.5">
            {dream.sdgGoals.slice(0, 3).map((n) => <img key={n} src={sdgIconPath(n)} alt={sdgLabelsFor(locale)[n] ?? ""} loading="lazy" className="h-8 w-8 rounded" />)}
          </span>
        )}
        <span className={`mt-auto flex items-center justify-between gap-2 pt-4 text-[15px] font-semibold ${tone("dream").link}`}>
          {!dream.abandonedAt ? t("badge") : interested > 0 ? t("interested", { count: interested }) : t("seeksDriver")}
          <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden />
        </span>
      </span>
    </Link>
  );
}
