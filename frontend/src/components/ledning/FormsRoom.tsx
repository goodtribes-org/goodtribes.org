import { getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import NewFormForm from "@/app/[locale]/projects/[slug]/(workspace)/formular/NewFormForm";
import { Part, ROOM, RoomTop } from "@/components/ekonomi/parts";
import { DISPLAY } from "@/components/resan/styles";
import { Link } from "@/i18n/navigation";

// Formulär in one place (#1073): the project's forms and how many answered.
export default async function FormsRoom({ slug, forms }: { slug: string; forms: { id: string; title: string; closed: boolean; answers: number }[] }) {
  const [t, tOld] = await Promise.all([getTranslations("OnePlace.forms"), getTranslations("ProjectForms")]);
  return (
    <div data-setting-room className={ROOM}>
      <RoomTop title={t("title")} lead={t("lead")} />
      {forms.length === 0 ? <p className="m-0 mt-6 max-w-[62ch] border-t border-dark-slate/15 pt-4 text-[17px] leading-relaxed">{t("none")}</p> : (
        <Part title={t("mine")}>
          <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
            {forms.map((f) => (
              <li key={f.id}><Link href={`/projects/${slug}/formular/${f.id}`} className="flex items-center gap-4 rounded-lg px-1 py-4 hover:bg-dark-slate/[.03] sm:px-2"><span className="min-w-0 flex-1"><span className={`${DISPLAY} block text-[21px] leading-tight [overflow-wrap:anywhere]`}>{f.title}</span><span className="mt-1 block text-[16px]">{tOld("responses", { count: f.answers })} · {t(f.closed ? "closed" : "open")}</span></span><ChevronRight aria-hidden className="h-6 w-6 shrink-0 text-[var(--c)]" /></Link></li>
            ))}
          </ul>
        </Part>
      )}
      <Part title={t("new")}><div data-settings data-plain className="mt-3 max-w-[720px]"><NewFormForm slug={slug} label={t("newLabel")} /></div></Part>
    </div>
  );
}
