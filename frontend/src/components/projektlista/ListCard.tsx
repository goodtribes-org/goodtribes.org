import { useLocale, useTranslations } from "next-intl";
import type { ProjectPhase } from "@prisma/client";
import { ArrowRight, Check, Flag, Hand, Heart, MessageCircle, Sprout, UserRound } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { CARD, tone } from "@/components/listsida/styles";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import type { CardNeed } from "@/lib/dreamList";
import { htmlToText } from "@/lib/htmlToText";
import { DISPLAY_PHASES, phaseIndex, toDisplayPhase } from "@/lib/projectPhase";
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
  /** On Upptäck and Förverkliga: what it needs now (lib/dreamList.ts). */
  need?: CardNeed;
};

const MAX_SKILLS = 3;

// A description can be stored as HTML with headings; the card wants its text.
function plain(text: string | null): string {
  return text ? htmlToText(text.replace(/<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]>/gi, "")).replace(/\n/g, " ") : "";
}

const NEED_LOOK = {
  tasks: { icon: Check, tint: "bg-[#DDF0CF] text-[#0A5C0A]" },
  driver: { icon: Flag, tint: "bg-[#FFE9D6] text-[#9A3300]" },
  skills: { icon: UserRound, tint: "bg-[#D3E6F5] text-navy" },
  results: { icon: Heart, tint: "bg-[#FFDFD8] text-[#A31D08]" },
  open: { icon: MessageCircle, tint: "text-[#3A413D]" },
  start: { icon: Sprout, tint: "text-[#3A413D]" },
  none: { icon: Sprout, tint: "text-[#3A413D]" },
} as const;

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
  const named = skills.length > MAX_SKILLS ? `${skills.slice(0, MAX_SKILLS).join(", ")} +${skills.length - MAX_SKILLS}` : skills.join(", ");
  const phase = p.archivedAt ? tCard("phaseArchived") : tPhase(toDisplayPhase(p.phase));

  const card = (
    <Link href={`/projects/${p.slug}`} className={p.need ? "group flex flex-1 flex-col focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-[3px] focus-visible:outline-seagrass" : `${CARD} ${tone("feel").ring}`}>
      <span className="relative block aspect-[2/1] w-full overflow-hidden sm:aspect-[3/2]" style={{ background: `color-mix(in oklab, ${colour} 22%, white)` }}>
        {p.imageUrl ? (
          <img src={toProxyUrl(p.imageUrl)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
        ) : (
          <>
            {/* No picture yet: the meadow from the footer, in the goal's colour. */}
            <span className="absolute inset-0 bg-repeat-x" style={{ backgroundImage: "url(/img/arbetsyta/kullar.webp)", backgroundSize: "auto 100%", backgroundPosition: `${(index * 37) % 100}% 100%` }} />
            <span className="absolute inset-0 opacity-75 mix-blend-color" style={{ background: `linear-gradient(${colour} 45%, transparent 80%)` }} />
            {goal && <img src={sdgIconPath(goal)} alt="" loading="lazy" className="absolute left-1/2 top-[40%] w-16 -translate-x-1/2 -translate-y-1/2 rounded-xl shadow-[0_8px_24px_-8px_rgba(0,0,0,.45)]" />}
          </>
        )}
        {!p.need && skills.length > 0 && (
          // The skills are named in words below.
          <span aria-hidden className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#E25600] px-3 py-1.5 text-sm font-bold text-white"><Hand className="h-4 w-4" /> {tCard("seekingHelp")}</span>
        )}
      </span>
      <span className="flex flex-1 flex-col p-4 pb-5">
        <span lang={p.lang} className={`${newHomeDisplayFont.className} hyphens-auto break-words text-[21px] font-bold leading-tight ${p.need ? "group-hover:text-seagrass" : "group-hover:text-navy"}`}>{p.title}</span>
        <span lang={text ? p.lang : undefined} className="mt-1.5 line-clamp-3 text-base leading-snug text-[#4A514D]">{text || tCard("noDescriptionYet")}</span>
        {!p.need && skills.length > 0 && (
          <span className="mt-2.5 text-[15px] font-semibold leading-snug text-[#B23C00]">
            {tCard("seekingHelpTitle", { skills: named })}
          </span>
        )}
        {p.need ? (
          <span className="mt-auto flex items-center gap-1 pt-3.5 text-[15px] font-semibold text-[#4A514D]">
            {!p.archivedAt && DISPLAY_PHASES.map((d, i) => <span key={d.value} aria-hidden className={`h-1.5 w-4 rounded-full ${i <= phaseIndex(p.phase) ? "bg-seagrass" : "bg-[#DDE1DC]"}`} />)}
            <span className={p.archivedAt ? "" : "ml-1.5"}>{phase}</span>
          </span>
        ) : (
          <span className="mt-auto pt-3 text-[15px] font-semibold text-navy">{p.people > 1 ? t("cocreators", { phase, count: p.people }) : phase}</span>
        )}
      </span>
    </Link>
  );
  // What it needs is a way of its own, straight to that part of the project's page.
  return p.need ? <div className={CARD.replace("group ", "")}>{card}<NeedLine slug={p.slug} need={p.need} skills={named} /></div> : card;
}

// Where on the project's page the line leads.
const NEED_PART: Partial<Record<CardNeed["kind"], string>> = { tasks: "#forsta-uppgifter", driver: "#hjalp", skills: "#hjalp" };

function NeedLine({ slug, need, skills }: { slug: string; need: CardNeed; skills: string }) {
  const t = useTranslations("DreamNeed");
  const { icon: Icon, tint } = NEED_LOOK[need.kind];
  const time = need.shortest;
  const part = NEED_PART[need.kind];
  const line = (
    <>
      <Icon className="mt-px h-5 w-5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{need.kind === "tasks" ? (time && time !== "RECURRING" ? t("tasksFrom", { count: need.tasks, time: t(`from.${time}`) }) : t("tasks", { count: need.tasks })) : need.kind === "skills" ? t("skills", { skills }) : t(need.kind)}</span>
    </>
  );
  const look = `flex min-h-12 items-start gap-2.5 border-t border-[#E6E9E5] px-4 py-3 text-[15px] font-semibold leading-snug ${tint}`;
  if (!part) return <span className={look}>{line}</span>;
  return (
    <Link href={`/projects/${slug}${part}`} className={`${look} hover:underline hover:underline-offset-4 focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-[3px] focus-visible:outline-navy`}>
      {line}<ArrowRight className="mt-px h-5 w-5 shrink-0" aria-hidden />
    </Link>
  );
}
