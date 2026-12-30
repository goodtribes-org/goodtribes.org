import { getTranslations } from "next-intl/server";
import { ImagePlus, Pencil, Sprout } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { handwritingFontThin } from "@/lib/fonts";
import { DISPLAY } from "../pageStyle";
import { Tape } from "./Print";

export type TopPerson = { id: string; name: string; image: string | null; showProfile: boolean };
// A longer summary than this shows its first lines, so the buttons stay in sight.
const LONG = 260;
const EDIT = "inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-dashed border-dark-slate/50 bg-white px-4 text-[15px] font-semibold text-dark-slate hover:bg-[var(--t)]";

// The top of the project's first page (#1073): the picture to the left, the
// name and what it is to the right, on a morning sky that fades into the page.
export default async function FirstPageTop({ slug, project, words, badge, lead, children }: {
  slug: string;
  project: { title: string; lang: string | undefined; summary: string | null; imageUrl: string | null; slogan: string | null };
  words: { text: string; by: string | null } | null;
  badge: "leader" | "new" | null;
  lead: boolean;
  children: React.ReactNode;
}) {
  const t = await getTranslations("OnePlace.first");
  const long = project.title.length;
  const picture = !!project.imageUrl || !!words;
  return (
    <header className="relative">
      <span aria-hidden className="absolute inset-0 bg-[url(/img/home/berget-1920.webp)] bg-cover bg-[position:60%_70%] [mask-image:linear-gradient(#000_30%,transparent)]" />
      <span aria-hidden className="absolute inset-0 bg-[linear-gradient(270deg,#fff_30%,rgba(255,255,255,.75)_52%,rgba(255,255,255,0)_78%)] max-md:bg-[linear-gradient(rgba(255,255,255,0),#fff_50%)]" />
      <div className={`relative grid items-center gap-8 px-5 pb-7 pt-8 sm:px-10 md:gap-10 md:pb-9 md:pt-10 ${picture || lead ? "md:grid-cols-2" : ""}`}>
        {(picture || lead) && (
          <div className="min-w-0 pt-2">
            {project.imageUrl ? (
              <figure className="relative m-0 -rotate-[1.5deg] rounded-[3px] bg-white p-2 shadow-[0_8px_26px_rgba(27,31,29,.26)]">
                <Tape at={0} />
                <img src={project.imageUrl} alt="" className="max-h-[480px] w-full object-cover [aspect-ratio:auto_4/3]" />
                {project.slogan && <figcaption className={`${handwritingFontThin.className} break-words px-2 pb-1 pt-2 text-center text-[22px] leading-tight text-dark-slate`}>{project.slogan}</figcaption>}
              </figure>
            ) : words && (
              <div className={`relative -rotate-[1.5deg] bg-[#FFFDF6] px-7 py-9 text-dark-slate shadow-[0_10px_30px_rgba(27,31,29,.26)] sm:px-9 ${handwritingFontThin.className}`}>
                <Tape at={1} />
                <p className="line-clamp-[8] break-words text-[24px] leading-[1.35] sm:text-[27px]">{words.text}</p>
                {words.by && <p className="mt-3 text-[22px]">{words.by}</p>}
              </div>
            )}
            {lead && !project.imageUrl && <Link href={`/projects/${slug}/edit#bild`} className={`${EDIT} ${words ? "mt-5" : ""}`}><ImagePlus className="h-4 w-4" aria-hidden />{t("addPicture")}</Link>}
          </div>
        )}
        <div className="min-w-0">
          {badge && <p className="inline-flex items-center gap-2 rounded-full bg-[#FFE7D1] px-3.5 py-1.5 text-[15px] font-semibold leading-snug text-[#7A2F00]"><Sprout className="h-4 w-4 shrink-0" aria-hidden />{t(`badge_${badge}`)}</p>}
          <h1 lang={project.lang} className={`${DISPLAY} ${badge ? "mt-4" : ""} hyphens-auto text-balance break-words font-semibold leading-[1.04] tracking-[-.01em] text-dark-slate ${long > 44 ? "text-[28px] lg:text-[32px]" : long > 20 ? "text-[32px] lg:text-[37px]" : "text-[34px] lg:text-[43px]"}`}>{project.title}</h1>
          {project.summary && project.summary.length <= LONG && <p lang={project.lang} className="mt-3 break-words text-[18px] leading-[1.5] text-dark-slate">{project.summary}</p>}
          {project.summary && project.summary.length > LONG && (
            <details className="group mt-3 text-[18px] leading-[1.5] text-dark-slate">
              <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                <span lang={project.lang} className="line-clamp-5 break-words group-open:line-clamp-none">{project.summary}</span>
                <span className="inline-flex min-h-11 items-center text-base font-semibold underline underline-offset-4 group-open:hidden">{t("summaryMore")}</span>
              </summary>
            </details>
          )}
          <div id="ga-med" className="mt-6 scroll-mt-28">{children}</div>
          {lead && <Link href={`/projects/${slug}/edit`} className={`${EDIT} mt-3`}><Pencil className="h-4 w-4" aria-hidden />{t("edit")}</Link>}
        </div>
      </div>
    </header>
  );
}
