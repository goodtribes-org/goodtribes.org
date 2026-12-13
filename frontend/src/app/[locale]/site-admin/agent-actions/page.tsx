import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { requireAdminSession } from "@/lib/authz";
import { listAgentActions } from "@/lib/agentUndo";
import { UNDO_WINDOW_DAYS } from "@/lib/agentUndoRules";
import UndoButton from "./UndoButton";

export const dynamic = "force-dynamic";

// /site-admin/agent-actions (agentmandat steg 3, #705): what agent keys did
// in the last 30 days, and "Ångra" for what they published, for 7 days.
export default async function AgentActionsAdminPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  await requireAdminSession();
  const [rows, t] = await Promise.all([listAgentActions(), getTranslations({ locale, namespace: "AgentActionsAdminPage" })]);
  const fmt = (d: Date) => d.toLocaleString(locale === "sv" ? "sv-SE" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Stockholm" });
  const toolLabel = (tool: string) => (t.has(`tool.${tool.replace(":", "_")}`) ? t(`tool.${tool.replace(":", "_")}`) : tool);

  return (
    <div className="max-w-4xl mx-auto py-10 px-4">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-dark-slate">{t("heading")}</h1>
        <p className="text-sm text-dark-slate/60 mt-1">{t("intro", { days: UNDO_WINDOW_DAYS })}</p>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-dark-slate/60">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-muted-teal/40 bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-dark-slate/50">
              <tr>
                <th className="px-4 py-2 font-medium">{t("colWhen")}</th>
                <th className="px-4 py-2 font-medium">{t("colWho")}</th>
                <th className="px-4 py-2 font-medium">{t("colWhat")}</th>
                <th className="px-4 py-2 font-medium">{t("colTarget")}</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-muted-teal/20">
                  <td className="px-4 py-2 whitespace-nowrap text-dark-slate/70">{fmt(r.createdAt)}</td>
                  <td className="px-4 py-2 text-dark-slate">{r.agent}</td>
                  <td className="px-4 py-2 text-dark-slate/80">{toolLabel(r.tool)}</td>
                  <td className="px-4 py-2">
                    {r.target ? (
                      r.target.href ? <Link href={r.target.href} className="text-seagrass hover:underline">{r.target.label}</Link> : r.target.label
                    ) : (
                      <span className="text-dark-slate/40">–</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {r.undo === "can_undo" && r.undoLabel ? (
                      <UndoButton id={r.id} label={r.undoLabel} />
                    ) : r.undo === "undone" ? (
                      <span className="text-xs text-dark-slate/50">{t("undone")}</span>
                    ) : r.undo === "expired" ? (
                      <span className="text-xs text-dark-slate/40">{t("expired")}</span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
