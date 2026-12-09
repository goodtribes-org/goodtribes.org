import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { canManageChallenges } from "@/lib/challenges";
import { listOrgWebhooks, MAX_WEBHOOKS_PER_ORG, ORG_WEBHOOK_EVENTS } from "@/lib/orgWebhooks";
import WebhookManager from "./WebhookManager";

// Webhooks för organisationer (#609): the organisation's leads connect their
// own systems to what happens with the organisation's challenges.
export default async function OrgWebhooksPage({ params }: { params: Promise<{ locale: Locale; slug: string }> }) {
  const { locale, slug } = await params;
  const org = await prisma.organisation.findUnique({ where: { slug }, select: { id: true, name: true, verified: true } });
  if (!org || !(await canManageChallenges(org, (await auth())?.user?.id))) notFound();
  const t = await getTranslations({ locale, namespace: "OrgWebhooks" });
  const hooks = await listOrgWebhooks(org.id);

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-xs font-semibold uppercase tracking-wide text-seagrass">{org.name}</p>
      <h1 className="mt-1 text-2xl font-bold text-dark-slate">{t("heading")}</h1>
      <p className="mb-6 mt-2 text-sm text-dark-slate/70">{t("intro")}</p>
      <WebhookManager
        slug={slug}
        max={MAX_WEBHOOKS_PER_ORG}
        events={[...ORG_WEBHOOK_EVENTS]}
        hooks={hooks.map((h) => ({
          id: h.id,
          url: h.url,
          events: h.events,
          disabled: !!h.disabledAt,
          failuresInRow: h.failuresInRow,
          deliveries: h.deliveries.map((d) => ({ id: d.id, event: d.event, ok: d.ok, httpStatus: d.httpStatus, error: d.error, at: d.createdAt.toISOString() })),
        }))}
      />
      <section className="mt-10 rounded-xl border border-dark-slate/10 bg-white p-5 text-sm text-dark-slate/80">
        <h2 className="mb-2 font-semibold text-dark-slate">{t("verifyHeading")}</h2>
        <p className="mb-3">{t("verifyIntro")}</p>
        <pre className="overflow-x-auto rounded-lg bg-dark-slate/5 p-3 text-xs">{`const signed = \`\${req.headers["x-goodtribes-timestamp"]}.\${rawBody}\`;
const expected = "sha256=" + crypto.createHmac("sha256", SECRET).update(signed).digest("hex");
// jämför expected med req.headers["x-goodtribes-signature"] (timingSafeEqual)`}</pre>
      </section>
    </div>
  );
}
