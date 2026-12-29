import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { listConnections } from "@/lib/assistantOAuth";
import { listAiHelp } from "@/lib/aiHelp";
import { Link } from "@/i18n/navigation";
import { originFrom } from "@/lib/assistantOAuthRules";
import { ConnectionList, CopyAddress, type ConnectionRow } from "./ConnectionsPanel";

// Mitt GoodTribes → Kopplingar (#590): connect your own assistant (Claude,
// ChatGPT) to your projects, see and revoke what's connected.
export default async function ConnectionsTab({ userId, locale }: { userId: string; locale: string }) {
  const [t, h, help, conns] = await Promise.all([getTranslations({ locale, namespace: "AssistantConnect" }), headers(), listAiHelp(userId), listConnections(userId)]);
  const url = `${originFrom(h.get("x-forwarded-host") ?? h.get("host"), h.get("x-forwarded-proto"))}/mcp`;
  const fmt = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short" });
  const rows: ConnectionRow[] = conns.map((c) => ({ id: c.id, client: c.client.name, scope: c.scope, created: fmt(c.createdAt), lastUsed: c.lastUsedAt ? fmt(c.lastUsedAt) : null, actions: c._count.actions }));
  const card = "rounded-2xl border border-[#E4E4DF] bg-white p-5";
  return (
    <div className="space-y-5">
      {help && (
        <section className={card}>
          <h2 className="text-lg font-bold text-dark-slate">{t("helpHeading")}</h2>
          <p className="mt-1 max-w-2xl text-[14px] text-dark-slate/80">{t("helpIntro")}</p>
          {help.length === 0 ? <p className="mt-3 text-[14px] text-dark-slate/80">{t("helpNone")}</p> : (
            <ul className="mt-3 divide-y divide-[#EFEFEA]">
              {help.map((r) => (
                <li key={r.id}>
                  <Link href={r.url} className="flex min-h-12 flex-wrap items-center gap-x-3 py-2.5 text-[15px] hover:underline">
                    <span className="min-w-0 flex-1 break-words"><strong className="text-dark-slate">{r.card}</strong><span className="block text-[13px] text-dark-slate/80">{r.project}</span></span>
                    <span className="text-[14px] font-semibold text-[#3E6B61]">{t(`help_${r.what}`)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <section className={card}>
        <h2 className="text-lg font-bold text-dark-slate">{t("tabHeading")}</h2>
        <p className="mt-1 max-w-2xl text-[14px] text-dark-slate/70">{t("tabIntro")}</p>
        <CopyAddress url={url} />
        <details className="mt-3 text-[13px] text-dark-slate/70">
          <summary className="cursor-pointer font-semibold text-dark-slate">{t("howTo")}</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>{t("howToClaude")}</li>
            <li>{t("howToChatGpt")}</li>
            <li>{t("howToLogin")}</li>
          </ol>
        </details>
      </section>
      <section className={card}>
        <h3 className="font-bold text-dark-slate">{t("yourConnections")}</h3>
        <ConnectionList rows={rows} canHelp={!!help} />
      </section>
      <section className={`${card} bg-[#F7F7F4]`}>
        <h3 className="font-bold text-dark-slate">{t("goodToKnow")}</h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] text-dark-slate/75">
          <li>{t("know1")}</li>
          <li>{t("know2")}</li>
          <li>{t("know3")}</li>
          <li>{t("know4")}</li>
          <li>{t("know5")}</li>
        </ul>
      </section>
    </div>
  );
}
