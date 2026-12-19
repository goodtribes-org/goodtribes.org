import { getLocale, getTranslations } from "next-intl/server";
import { skillName } from "@/lib/skillNames";
import { Link } from "@/i18n/navigation";
import type { NeedDuration, NeedForm } from "@/lib/projectNeedRules";

export type PublicNeed = {
  skill: { id: string; name: string; slug: string };
  form?: NeedForm | null;
  duration?: NeedDuration | null;
  note?: string | null;
};

// The skills a project is looking for, with the form, time and line a lead
// set in Teamet (#708). A skill without them shows as before: a chip.
export default async function ProjectNeedList({ needs }: { needs: PublicNeed[] }) {
  const t = await getTranslations("ProjectNeeds");
  const locale = await getLocale();
  const plain = needs.filter((n) => !n.form && !n.duration && !n.note);
  const described = needs.filter((n) => n.form || n.duration || n.note);
  const chip = "rounded-full bg-dry-sage px-3 py-1 text-xs text-dark-slate transition-colors hover:bg-muted-teal/30";
  return (
    <div className="mt-2 flex flex-col gap-2">
      {described.length > 0 && (
        <ul className="flex flex-col gap-2">
          {described.map((n) => (
            <li key={n.skill.id} className="text-sm">
              <Link href={`/skill/${n.skill.slug}`} className={chip}>{skillName(n.skill.name, locale)}</Link>
              <span className="ml-2 text-xs text-dark-slate/70">
                {[n.form && t(`form_${n.form}`), n.duration && t(`duration_${n.duration}`)].filter(Boolean).join(" · ")}
              </span>
              {n.note && <p className="mt-1 text-xs text-dark-slate/60">{n.note}</p>}
            </li>
          ))}
        </ul>
      )}
      {plain.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {plain.map((n) => <Link key={n.skill.id} href={`/skill/${n.skill.slug}`} className={chip}>{skillName(n.skill.name, locale)}</Link>)}
        </div>
      )}
    </div>
  );
}
