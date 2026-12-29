import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { auth } from "@/auth";
import { findClient } from "@/lib/assistantOAuth";
import { isFeatureEnabled } from "@/lib/featureFlags";
import { isValidChallenge, scopeFromRequest } from "@/lib/assistantOAuthRules";
import ConsentForm from "./ConsentForm";

// /oauth/authorize (#590): a member approves their own assistant. A bad
// client or redirect address is shown here, never redirected to.
export const metadata = { robots: { index: false } };

type Search = Record<string, string | undefined>;

export default async function AuthorizePage({ params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams: Promise<Search> }) {
  const [{ locale }, q] = await Promise.all([params, searchParams]);
  const t = await getTranslations({ locale, namespace: "AssistantConnect" });
  const client = await findClient(q.client_id);
  const redirectUri = q.redirect_uri ?? "";
  const valid =
    !!client && client.redirectUris.includes(redirectUri) && q.response_type === "code" &&
    q.code_challenge_method === "S256" && isValidChallenge(q.code_challenge);
  if (!valid) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="text-xl font-bold text-dark-slate">{t("invalidTitle")}</h1>
        <p className="mt-2 text-[14px] text-dark-slate/70">{t("invalidHelp")}</p>
      </div>
    );
  }
  const session = await auth();
  if (!session?.user?.id) {
    const here = `/${locale}/oauth/authorize?${new URLSearchParams(q as Record<string, string>).toString()}`;
    redirect(`/${locale}/login?callbackUrl=${encodeURIComponent(here)}`);
  }
  const canHelp = await isFeatureEnabled("ai-hjalp", session.user.id);
  const asked = scopeFromRequest(q.scope);
  // Asked for one task only: never offer more in its place.
  if (asked === "HELP" && !canHelp) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="text-xl font-bold text-dark-slate">{t("helpOffTitle")}</h1>
        <p className="mt-2 text-[14px] text-dark-slate/70">{t("helpOff")}</p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <ConsentForm
        clientName={client.name}
        userName={session.user.name ?? session.user.email ?? ""}
        clientId={client.id}
        redirectUri={redirectUri}
        codeChallenge={q.code_challenge!}
        state={q.state ?? null}
        scope={asked}
        canHelp={canHelp}
        host={new URL(redirectUri).host}
      />
    </div>
  );
}
