import { useLocale, useTranslations } from "next-intl";
import type { ProjectPhase } from "@prisma/client";
import { Hand } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { htmlToText } from "@/lib/htmlToText";
import { toDisplayPhase } from "@/lib/projectPhase";
import { SDG_COLORS, sdgIconPath } from "@/lib/sdg";
import { skillName } from "@/lib/skillNames";
import { toProxyUrl } from "@/lib/storageUrl";

export type ListCardProject = {
  slug: string;
  title: string;
  summary: string | null;
  description: string | null;
  lang?: string;
  phase: ProjectPhase;
  archivedAt: Date | string | null;
  imageUrl: string | null;
  sdgGoals: number[];
  neededSkills: { skill: { name: string } }[];
  people: number;
};

const MAX_SKILLS = 3;

// A description can be stored as HTML with headings; the card wants its text.
function plain(text: string | null): string {
  return text ? htmlToText(text.replace(/<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]>/gi, "")).replace(/\n/g, " ") : "";
}

// `index` only varies which part of the meadow a project without a picture gets.
export default function ListCard({ project: p, index }: { project: ListCardProject; index: number }) {
  const t = useTranslations("ProjectsPage");
  const tCard = useTranslations("ProjectCard");
  const tPhase = useTranslations("ProjectPhase");
  const locale = useLocale();
  const goal = p.sdgGoals[0];
  const colour = (goal && SDG_COLORS[goal]) || "#12486c";
  const skills = p.neededSkills.map((s) => skillName(s.skill.name, locale));
  const text = plain(p.summary) || plain(p.description);
  const phase = p.archivedAt ? tCard("phaseArchived") : tPhase(toDisplayPhase(p.phase));

  return (
    <Link href={`/projects/${p.slug}`} className="group flex h-full flex-col overflow-hidden rounded-[20px] border border-[#DEE1DD] bg-white transition-[border-color,box-shadow] hover:border-[#B9BFB9] hover:shadow-[0_14px_30px_-18px_rgba(27,31,29,.4)] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-navy">
      <span className="relative block aspect-[2/1] w-full overflow-hidden sm:aspect-[3/2]" style={{ background: `color-mix(in oklab, ${colour} 22%, white)` }}>
        {p.imageUrl ? (
          <img src={toProxyUrl(p.imageUrl)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
        ) : (
          <>
            {/* No picture yet: the meadow from the footer, in the goal's colour. */}
            <span className="absolute inset-0 bg-repeat-x" style={{ backgroundImage: "url(/img/arbetsyta/landskap.webp)", backgroundSize: "auto 100%", backgroundPosition: `${(index * 37) % 100}% 100%` }} />
            <span className="absolute inset-0 opacity-75 mix-blend-color" style={{ background: `linear-gradient(${colour} 45%, transparent 80%)` }} />
            {goal && <img src={sdgIconPath(goal)} alt="" loading="lazy" className="absolute left-1/2 top-[40%] w-16 -translate-x-1/2 -translate-y-1/2 rounded-xl shadow-[0_8px_24px_-8px_rgba(0,0,0,.45)]" />}
          </>
        )}
        {skills.length > 0 && (
          // The skills are named in words below.
          <span aria-hidden className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-coral px-3 py-1.5 text-sm font-bold text-[#1B1F1D]"><Hand className="h-4 w-4" /> {tCard("seekingHelp")}</span>
        )}
      </span>
      <span className="flex flex-1 flex-col p-4 pb-5">
        <span lang={p.lang} className={`${newHomeDisplayFont.className} hyphens-auto break-words text-[21px] font-bold leading-tight group-hover:text-navy`}>{p.title}</span>
        <span lang={text ? p.lang : undefined} className="mt-1.5 line-clamp-3 text-base leading-snug text-[#4A514D]">{text || tCard("noDescriptionYet")}</span>
        {skills.length > 0 && (
          <span className="mt-2.5 text-[15px] font-semibold leading-snug text-[#B23C00]">
            {tCard("seekingHelpTitle", { skills: skills.length > MAX_SKILLS ? `${skills.slice(0, MAX_SKILLS).join(", ")} +${skills.length - MAX_SKILLS}` : skills.join(", ") })}
          </span>
        )}
        <span className="mt-auto pt-3 text-[15px] font-semibold text-navy">{p.people > 1 ? t("cocreators", { phase, count: p.people }) : phase}</span>
      </span>
    </Link>
  );
}
