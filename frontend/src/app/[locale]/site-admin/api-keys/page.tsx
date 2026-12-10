import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { requireAdminSession } from "@/lib/authz";
import { listApiKeys } from "@/lib/apiKeys";
import { AGENT_ROLES, AGENT_ROLE_KEYS } from "@/lib/aiAgents";
import { isAgentRole } from "@/lib/agentKeyRules";
import CreateKeyForm from "./CreateKeyForm";
import { revokeApiKeyAction } from "./actions";

// /site-admin/api-keys (#588): a site admin's own keys for the admin API
// (/api/admin/ops, #584) and agent keys for /mcp (#635). Only a hash is
// stored; a key is shown once.
export default async function ApiKeysAdminPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const userId = await requireAdminSession();
  const [keys, t] = await Promise.all([listApiKeys(userId), getTranslations({ locale, namespace: "ApiKeysAdminPage" })]);
  const fmt = (d: Date | null) => (d ? d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB") : t("never"));
  const stateLabel = { active: t("stateActive"), revoked: t("stateRevoked"), expired: t("stateExpired") } as const;
  const lang = locale === "sv" ? "sv" : "en";
  const roles = AGENT_ROLE_KEYS.map((r) => ({ key: r, label: AGENT_ROLES[r].name[lang] }));
  const kindOf = (k: { agentRole: string | null }) => (isAgentRole(k.agentRole) ? t("kindAgent", { role: AGENT_ROLES[k.agentRole].name[lang] }) : t("kindAdmin"));

  return (
    <div className="max-w-4xl mx-auto py-10 px-4">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-dark-slate">{t("heading")}</h1>
        <p className="text-sm text-dark-slate/60 mt-1">{t("intro")}</p>
      </div>

      <h2 className="mb-3 font-semibold text-dark-slate">{t("createHeading")}</h2>
      <CreateKeyForm roles={roles} />

      <h2 className="mb-3 mt-10 font-semibold text-dark-slate">{t("listHeading")}</h2>
      {keys.length === 0 ? (
        <p className="text-sm text-dark-slate/60">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-muted-teal/40 bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-dark-slate/50">
              <tr>
                <th className="px-4 py-2 font-medium">{t("colName")}</th>
                <th className="px-4 py-2 font-medium">{t("colKind")}</th>
                <th className="px-4 py-2 font-medium">{t("colKey")}</th>
                <th className="px-4 py-2 font-medium">{t("colCreated")}</th>
                <th className="px-4 py-2 font-medium">{t("colLastUsed")}</th>
                <th className="px-4 py-2 font-medium">{t("colExpires")}</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id} className="border-t border-muted-teal/20">
                  <td className="px-4 py-2 text-dark-slate">{k.name}</td>
                  <td className="px-4 py-2 text-dark-slate/70">{kindOf(k)}</td>
                  <td className="px-4 py-2 font-mono text-dark-slate/70">{k.prefix}…</td>
                  <td className="px-4 py-2 text-dark-slate/70">{fmt(k.createdAt)}</td>
                  <td className="px-4 py-2 text-dark-slate/70">{fmt(k.lastUsedAt)}</td>
                  <td className="px-4 py-2 text-dark-slate/70">{fmt(k.expiresAt)}</td>
                  <td className="px-4 py-2 text-right">
                    {k.state === "active" ? (
                      <form action={revokeApiKeyAction.bind(null, k.id)}>
                        <button type="submit" className="text-sm font-medium text-red-700 hover:underline">
                          {t("revoke")}
                        </button>
                      </form>
                    ) : (
                      <span className="text-xs text-dark-slate/50">{stateLabel[k.state]}</span>
                    )}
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
