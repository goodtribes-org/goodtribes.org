export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { listOrganisationOffers, representsOrganisation } from "@/lib/resourceOffers";
import ResourceChain from "@/components/ResourceChain";
import ConfirmStepButton from "./ConfirmStepButton";

// L6 (#882): what the organisation offered to projects and what came of it,
// for its owners and admins (checked on every visit). It never opens the
// project: the name links to the public page only while the project is
// public, and only the organisation's own offers are listed.

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale; slug: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "OrgResources" });
  return { title: t("heading"), robots: { index: false } };
}

export default async function OrgResourcesPage({ params }: { params: Promise<{ locale: Locale; slug: string }> }) {
  const { locale, slug } = await params;
  const org = await prisma.organisation.findUnique({ where: { slug }, select: { id: true, name: true } });
  if (!org || !(await representsOrganisation(org.id, (await auth())?.user?.id))) notFound();
  const t = await getTranslations({ locale, namespace: "OrgResources" });
  const offers = await listOrganisationOffers(org.id);
  const date = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/org/${slug}`} className="text-xs font-semibold uppercase tracking-wide text-seagrass hover:underline">{org.name}</Link>
      <h1 className="mt-1 text-2xl font-bold text-dark-slate">{t("heading")}</h1>
      <p className="mb-6 mt-2 text-sm text-dark-slate/70">{t("intro")}</p>

      {offers.length === 0 ? (
        <p className="rounded-2xl border border-[#E4E4DF] bg-white p-4 text-sm text-dark-slate/65">{t("empty")}</p>
      ) : (
        <ul className="m-0 list-none space-y-4 p-0">
          {offers.map((o) => (
            <li key={o.id} className="rounded-2xl border border-[#E4E4DF] bg-white p-4">
              <h2 className="m-0 text-base font-bold text-dark-slate">{o.needTitle ?? t("privateNeed")}</h2>
              <p className="m-0 mt-0.5 text-sm text-dark-slate/65">
                {o.project ? (
                  <>{t("toProject")} <Link href={`/projects/${o.project.slug}`} className="font-semibold text-dark-slate hover:underline">{o.project.title}</Link></>
                ) : (
                  t("toPrivateProject")
                )}{" "}
                · {t("offeredOn", { date: date(o.offeredAt) })}
              </p>
              <div className="mt-3"><ResourceChain chain={o.chain} /></div>
              {o.steps.length > 0 ? (
                <>
                  <h3 className="mb-1 mt-3 text-xs font-bold uppercase tracking-[0.06em] text-dark-slate/80">{t("stepsHeading")}</h3>
                  <ul className="m-0 list-none space-y-1.5 p-0 text-sm">
                    {o.steps.map((s, i) => {
                      // Numbered in the order recorded, so two alike steps (12 received
                      // on the same day) are told apart, on screen and read aloud.
                      const what = `${t("delivery", { n: i + 1 })} · ${t(s.kind === "RECEIVED" ? "stepReceived" : "stepDistributed")}: ${s.quantity === null ? t("quantityUnknown") : s.quantity}`;
                      return (
                      <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FBFAF7] px-3 py-2">
                        <span className="min-w-0 text-dark-slate/80">
                          {date(s.at)} · {what}
                          {s.note && <> · {s.note}</>}
                        </span>
                        <ConfirmStepButton orgSlug={slug} deliveryId={s.id} confirmed={!!s.confirmedAt} step={`${what}, ${date(s.at)}`} />
                      </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <p className="m-0 mt-3 text-sm text-dark-slate/60">{t("noSteps")}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
