import { getTranslations } from "next-intl/server";
import { proposeLegalTypeChange } from "@/app/[locale]/projects/[slug]/(workspace)/legal-type/actions";
import { LINKED, Part, ROOM, RoomTop } from "@/components/ekonomi/parts";
import { DISPLAY, MAIN } from "@/components/resan/styles";
import { Link } from "@/i18n/navigation";
import type { LegalTypeValue } from "@/lib/legalType";

// Juridisk form in one place (#1073): what it is now in plain words, and how
// to change it. Anyone who can see the project may read it.
export default async function LegalRoom({ slug, projectId, now, company, request, choices, ownAbLater }: { slug: string; projectId: string; now: LegalTypeValue; company: string | null; request: { requestedType: string; status: string; pollId: string | null } | null; /** null: not in the project. */ choices: LegalTypeValue[] | null; ownAbLater: boolean }) {
  const t = await getTranslations("OnePlace.legal");
  const asked = request?.requestedType as LegalTypeValue | undefined;
  return (
    <div data-setting-room className={ROOM}>
      <RoomTop title={t("title")} lead={t("lead")} />
      <Part title={t("now")}>
        <div className="mt-3 border-l-[5px] border-[var(--c)] py-0.5 pl-4">
          <p className={`${DISPLAY} m-0 text-[21px] leading-tight`}>{t(now)}</p>
          <p className="m-0 mt-1 max-w-[62ch] text-[17px] leading-relaxed">{t(`${now}_what`)}{company && ` ${t("under", { name: company })}`}</p>
        </div>
      </Part>
      <Part title={t("change")} lead={t("changeText")}>
        {request && asked ? (
          <div className="mt-4 border-t border-dark-slate/15 pt-4 text-[17px]">
            <p className="m-0 font-semibold">{t("asked", { type: t(asked) })}</p>
            <p className="m-0 mt-1">{t(request.status === "approved_by_members" ? "approved_by_members" : "pending")}</p>
            {request.pollId && <p className="m-0 mt-2"><Link href={`/projects/${slug}/polls/${request.pollId}`} className={LINKED}>{t("seePoll")}</Link></p>}
          </div>
        ) : choices ? (
          <form action={proposeLegalTypeChange.bind(null, projectId, slug)} className="mt-4 max-w-[720px]">
            <fieldset className="m-0 border-0 p-0">
              <legend className="p-0 text-[17px] font-semibold">{t("pick")}</legend>
              <div className="mt-2 divide-y divide-dark-slate/15 border-y border-dark-slate/15">
                {choices.map((c) => (
                  <label key={c} className="flex cursor-pointer items-start gap-3 py-4">
                    <input type="radio" name="requestedType" value={c} required className="mt-1 h-5 w-5 shrink-0 accent-[var(--c)]" />
                    <span className="text-[17px]"><b className="block font-semibold">{t(c)}</b><span className="block text-[16px] leading-relaxed">{t(`${c}_what`)}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
            {ownAbLater && <p className="m-0 mt-3 max-w-[62ch] text-[16px]">{t("ownAb")}</p>}
            <button type="submit" className={`${MAIN} mt-5`}>{t("start")}</button>
          </form>
        ) : <p className="m-0 mt-4 text-[17px]">{t("membersOnly")}</p>}
      </Part>
    </div>
  );
}
