import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import ConfirmDescription from "./ConfirmDescription";

// The top of the Idé page for a lead (Niklas, 2026-12-11): what you want to
// achieve and your next step, before anything about other people. The next
// step is the first one in the page's own step list that isn't done.
export default async function NextStepBox({
  locale,
  slug,
  summary,
  openQuestions,
  aiAvailable,
  next,
  confirmDescription = false,
}: {
  locale: string;
  slug: string;
  summary: string | null;
  /** Drömguiden's questions nobody has answered yet (#984). */
  openQuestions: number;
  aiAvailable: boolean;
  next: { key: string; label: string } | null;
  // The description exists but no lead has said it holds yet (#706). The
  // step can count as done on its own (summary + description), so this asks
  // until someone ticks it themselves.
  confirmDescription?: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "NextStepBox" });
  const goal = summary?.trim() ?? "";
  return (
    <section className="rounded-2xl border border-seagrass/30 bg-seagrass/5 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-seagrass">{t("goalHeading")}</h2>
          {goal ? (
            <p className="mt-1 text-dark-slate">{goal.length > 280 ? `${goal.slice(0, 277)}…` : goal}</p>
          ) : (
            <p className="mt-1 text-sm text-dark-slate/70">
              {t("noGoal")}{" "}
              <Link href={`/projects/${slug}/ide?step=dream_defined`} className="font-medium text-seagrass hover:underline">{t("writeGoal")}</Link>
            </p>
          )}
        </div>
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-seagrass">{t("nextHeading")}</h2>
          {confirmDescription ? (
            <ConfirmDescription slug={slug} />
          ) : next ? (
            <Link href={`/projects/${slug}/ide?step=${next.key}`} className="mt-1 inline-flex items-center gap-1 font-semibold text-dark-slate hover:text-seagrass">
              {next.label} <span aria-hidden>→</span>
            </Link>
          ) : (
            <p className="mt-1 text-dark-slate">{t("allDone")}</p>
          )}
          <p className="mt-1 text-sm text-dark-slate/65">{aiAvailable ? t("ownWay") : t("ownWayManual")}</p>
        </div>
      </div>
      {openQuestions > 0 && (
        <p className="mb-0 mt-4 border-t border-seagrass/20 pt-3 text-sm">
          <Link href={`/projects/${slug}/borja`} className="font-medium text-seagrass hover:underline">{t("openQuestions", { count: openQuestions })}</Link>
        </p>
      )}
    </section>
  );
}
