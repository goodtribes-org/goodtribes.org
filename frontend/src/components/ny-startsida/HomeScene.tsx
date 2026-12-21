import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Leaf, Smile, Heart, Lightbulb, Timer, ArrowRight } from "lucide-react";
import type { FirstTaskListItem } from "@/lib/firstTasks";
import { newHomeDisplayFont } from "./fonts";
import HomeDreamBox, { HomeStartProjectLink } from "./HomeDreamBox";
import HeaderHeightVar from "./HeaderHeightVar";

// The start page's top (Niklas's sketch, 2026-12-20): a picture the full
// width of the window and up behind the site header, the promise and the
// dream box on the left, today's first task under it, and the four values in
// a dark band over the bottom of the picture. The picture is Niklas's own
// ("Drömmens väg", 2026-12-21): the path with the phases' signposts up to
// the team with the Impact flag. Widened to the left with a mirror of its
// own sky and hills, so the path and the signposts sit right of the text.
const PICTURE = { webp: "/img/home/drommens-vag.webp", jpg: "/img/home/drommens-vag.jpg" };

const VALUES = [
  { key: "live", icon: Leaf, color: "#8EE07A" },
  { key: "feel", icon: Smile, color: "#7CC4F5" },
  { key: "do", icon: Heart, color: "#FF8A80" },
  { key: "dream", icon: Lightbulb, color: "#FFD25E" },
] as const;

export default async function HomeScene({ locale, task }: { locale: Locale; task: FirstTaskListItem | null }) {
  const t = await getTranslations({ locale, namespace: "NewHomePage.scene" });
  const tTask = await getTranslations({ locale, namespace: "FirstTasks" });

  return (
    <section
      // Up behind the site header (its height, set on <html> by the layout's
      // header) so the picture goes all the way up, as in the sketch.
      className="relative -mt-[var(--home-header-h,75px)] flex min-h-[min(100svh,980px)] flex-col overflow-hidden"
    >
      <HeaderHeightVar />
      {/* The site header lies over the picture on the start page only. */}
      <style>{`header[data-site-header] { background: transparent; border-color: transparent; }`}</style>
      <picture>
        <source srcSet={PICTURE.webp} type="image/webp" />
        {/* Decorative: the page says everything in words. */}
        <img src={PICTURE.jpg} alt="" aria-hidden="true" fetchPriority="high" className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-[78%_100%] [@media(min-aspect-ratio:16/10)]:object-[42%_100%]" />
      </picture>
      {/* Keeps the text readable: an even veil on a phone, where the picture lies
          behind everything, a fade from the left on wider screens. */}
      <div aria-hidden className="absolute inset-0 bg-white/65 lg:bg-transparent lg:bg-gradient-to-r lg:from-white/85 lg:via-white/40 lg:to-transparent" />

      <div className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col px-5 pb-8 pt-[calc(var(--home-header-h,75px)+32px)] sm:px-6 lg:pt-[calc(var(--home-header-h,75px)+56px)]">
        <div className="flex max-w-[640px] flex-col gap-6">
          <h1 className={`${newHomeDisplayFont.className} text-[42px] font-extrabold leading-[0.95] tracking-tight text-[#1B1F1D] sm:text-[64px] lg:text-[80px]`}>
            {t("heading")} <span className="block text-action">{t("headingHighlight")}</span>
          </h1>
          <p className="-mt-2 text-xl font-medium text-[#1F2622] sm:text-2xl">{t("subline")}</p>

          <HomeDreamBox />

          {task && (
            <div className="flex flex-col gap-3 rounded-3xl bg-white/90 p-5 shadow-[0_12px_32px_-16px_rgba(27,31,29,.35)] backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="min-w-0">
                {task.time && (
                  <p className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF6EF] px-3 py-1 text-sm font-semibold text-[#1B1F1D]">
                    <Timer className="h-4 w-4" aria-hidden /> {tTask(`time_${task.time}`)}
                  </p>
                )}
                <h2 className={`${newHomeDisplayFont.className} mt-3 text-2xl font-extrabold text-[#1B1F1D]`}>{t("taskHeading")}</h2>
                <p lang={task.project.lang} className="mt-1 text-base font-semibold text-[#1B1F1D]">{task.title}</p>
                <p className="text-sm text-[#4A514D]">
                  {t.rich("taskIn", { project: () => <span lang={task.project.lang}>{task.project.title}</span> })}
                </p>
              </div>
              <Link
                href={`/projects/${task.project.slug}?take=${task.id}#forsta-uppgifter`}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-action px-6 py-3 font-bold text-white hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D]"
              >
                {t("taskCta")} <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          )}
          <div className="-mt-2 flex flex-wrap gap-2">
            {/* No first task anywhere: the projects looking for people instead
                of an empty list (the old start page's helpInstead). */}
            <Link href={task ? "/micro-tasks" : "/projects"} className="rounded-full bg-white/80 px-3 py-1 text-sm font-semibold text-[#1F5E3B] hover:underline">{task ? t("moreTasks") : t("helpInstead")}</Link>
            <HomeStartProjectLink label={t("startProject")} className="rounded-full bg-white/80 px-3 py-1 text-sm font-semibold text-[#1F5E3B] hover:underline" />
          </div>
        </div>
      </div>

      <section aria-label={t("valuesLabel")} className="relative bg-[#16241B]/65 text-white backdrop-blur-sm">
        <ul className="mx-auto grid max-w-7xl gap-5 px-5 py-6 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:divide-x lg:divide-white/25">
          {VALUES.map((v) => (
            <li key={v.key} className="flex gap-3 lg:px-5 first:lg:pl-0">
              <v.icon className="h-10 w-10 shrink-0" style={{ color: v.color }} aria-hidden />
              <div>
                <p className={`${newHomeDisplayFont.className} text-xl font-extrabold`}>{t(`values.${v.key}.title`)}</p>
                <p className="text-sm leading-snug text-white/85">{t(`values.${v.key}.body`)}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
