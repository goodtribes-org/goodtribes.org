import { getTranslations } from "next-intl/server";
import { groupByQuestion, type AnswerRow } from "@/lib/interviewFormRules";
import type { FormQuestion } from "@/lib/projectFormRules";
import RemoveInterviewAnswer from "./RemoveInterviewAnswer";

// The interview form's answers (#616), grouped by question, the ones that
// test an assumption first. Only for the project's real members and site
// admins (the page checks canSeeInterviewNotes). Nothing is scored or summed:
// the team reads what people said; the synthesis does the rest.
export default async function InterviewAnswers({
  locale,
  questions,
  rows,
  canRemoveAll,
  removableIds,
}: {
  locale: string;
  questions: FormQuestion[];
  rows: AnswerRow[];
  canRemoveAll: boolean;
  removableIds: string[];
}) {
  if (rows.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "InterviewAnswers" });
  const date = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short" });
  const counts = { LINK: 0, EMAIL: 0, DIRECT: 0 };
  for (const r of rows) counts[r.source]++;
  const canRemove = new Set(removableIds);

  return (
    <section id="svar" data-plain className="mt-8 scroll-mt-24">
      <h2 className="text-lg font-semibold text-dark-slate">{t("heading", { count: rows.length })}</h2>
      <p className="mt-1 text-sm text-dark-slate/60">{t("intro", { link: counts.LINK, email: counts.EMAIL, direct: counts.DIRECT })}</p>
      <div data-rows className="mt-4 flex flex-col gap-4">
        {groupByQuestion(questions, rows).map((g) => (
          <div key={g.question.id} className="rounded-2xl border border-dark-slate/10 bg-white p-5">
            {g.question.tests && <p className="text-xs font-semibold text-seagrass">{t("tests", { what: g.question.tests })}</p>}
            <p className="mt-1 font-semibold text-dark-slate">{g.question.label}</p>
            {g.verdictCounts.length > 0 && (
              <p className="mt-1 text-xs text-dark-slate/55">
                {g.verdictCounts.map((c) => t(`verdictCount_${c.verdict}`, { count: c.count })).join(" · ")}
              </p>
            )}
            {g.answers.length === 0 ? (
              <p className="mt-2 text-sm text-dark-slate/45">{t("noAnswers")}</p>
            ) : (
              <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
                {g.answers.map((a) => (
                  <li key={a.rowId} className="rounded-lg bg-dark-slate/[0.03] px-3 py-2 text-sm">
                    {a.text && <p className="whitespace-pre-line text-dark-slate">”{a.text}”</p>}
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-dark-slate/50">
                      <span className="rounded-full bg-dry-sage/40 px-2 py-0.5 font-semibold text-dark-slate/70">{t(`source_${a.source}`)}</span>
                      {a.verdict && <span className="font-semibold text-seagrass">{t(`verdict_${a.verdict}`)}</span>}
                      <span>{a.label ?? t("anonymous")}</span>
                      <span>· {date(a.createdAt)}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      {(canRemoveAll || canRemove.size > 0) && (
        <details className="mt-4 text-sm text-dark-slate/60">
          <summary className="cursor-pointer">{t("manage")}</summary>
          <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
            {rows
              .filter((r) => canRemoveAll || canRemove.has(r.id))
              .map((r) => (
                <li key={r.id} className="flex items-center gap-3">
                  <span>
                    {t(`source_${r.source}`)} · {r.label ?? t("anonymous")} · {date(r.createdAt)}
                  </span>
                  <RemoveInterviewAnswer id={r.id} />
                </li>
              ))}
          </ul>
        </details>
      )}
    </section>
  );
}
