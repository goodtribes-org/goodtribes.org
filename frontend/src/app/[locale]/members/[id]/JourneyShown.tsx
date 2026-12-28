import { getLocale, getTranslations } from "next-intl/server";
import JourneyBadge from "@/components/JourneyBadge";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { VALUES } from "@/components/ny-startsida/values";
import { Link } from "@/i18n/navigation";
import { getShownJourney } from "@/lib/myJourney";

// The parts of Min resa the person chose to show, in their own words.
export default async function JourneyShown({ userId, isSelf }: { userId: string; isSelf: boolean }) {
  const [t, locale, entries] = await Promise.all([getTranslations("MyJourney"), getLocale(), getShownJourney(userId)]);
  const drives = entries.flatMap((e) => ("question" in e ? [e] : []));
  const steps = entries.flatMap((e) => ("kind" in e ? [e] : []));
  const heading = `${newHomeDisplayFont.className} m-0 text-[26px] font-bold`;
  const mine = <Link href="/my-goodtribes?tab=journey" className="inline-flex min-h-11 items-center text-[15px] font-semibold text-[#115C43] underline underline-offset-4">{t("choose")}</Link>;
  if (!entries.length) return isSelf ? <p className="mb-8 text-base">{t("nothingShown")} {mine}</p> : null;
  return (
    <div className="mb-10 space-y-8">
      {drives.length > 0 && (
        <section>
          <h2 className={heading}>{t("drives")}</h2>
          <div className="mt-4 space-y-4">
            {drives.map((e) => (
              <figure key={e.key} style={{ background: VALUES[e.v].tint }} className="m-0 rounded-[24px] p-5 sm:p-7">
                <figcaption className="flex items-start gap-3 text-base font-bold leading-snug"><JourneyBadge v={e.v} size={32} /><span className="pt-1">{t(`questions.${e.question}.ask`)}</span></figcaption>
                <blockquote className={`${newHomeDisplayFont.className} m-0 mt-4 whitespace-pre-line font-bold [overflow-wrap:anywhere] ${(e.words?.length ?? 0) > 160 ? "text-[18px] leading-7" : "text-[24px] leading-[1.25] sm:text-[28px]"}`}>”{e.words}”</blockquote>
              </figure>
            ))}
          </div>
        </section>
      )}
      {steps.length > 0 && (
        <section>
          <h2 className={heading}>{t("beenPartOf")}</h2>
          <ul className="m-0 mt-5 list-none space-y-6 p-0">
            {steps.map((e) => (
              <li key={e.key} className="flex gap-4">
                <JourneyBadge v={e.v} />
                <div className="min-w-0">
                  <p className="m-0 text-sm font-semibold text-[#4B5F57]">{new Date(e.at).toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric", timeZone: "Europe/Stockholm" })}</p>
                  <h3 className="m-0 text-[17px] font-bold leading-snug [overflow-wrap:anywhere]"><Link href={`/projects/${e.project.slug}`} className="hover:underline">{t(`event.${e.kind}`, { title: e.title })}</Link></h3>
                  {e.words && <p className="m-0 mt-1.5 whitespace-pre-line text-[17px] leading-relaxed [overflow-wrap:anywhere]">”{e.words}”</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {isSelf && mine}
    </div>
  );
}
