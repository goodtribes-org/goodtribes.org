import { useTranslations } from "next-intl";
import { ArrowRight, Gift } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { givenDreamHref } from "@/lib/givenDreamRules";
import type { sameDream } from "@/lib/givenDreams";
import { BOX, DISPLAY } from "./pageStyle";

// Projects started from the same dream given away meet on the dream's page
// (Niklas's sketch 2026-12-25). Only projects everyone may see are named.
export default function SameDream({ dream }: { dream: NonNullable<Awaited<ReturnType<typeof sameDream>>> }) {
  const t = useTranslations("GivenDream");
  const href = givenDreamHref(dream.id);
  const more = dream.projects.length > 0;
  return (
    <section className={BOX} aria-labelledby="samma-drom">
      <h2 id="samma-drom" className={`${DISPLAY} text-2xl font-bold`}>{t(more ? "same.heading" : "same.only")}</h2>
      <p lang={dream.locale} className="mt-2 flex items-start gap-2 text-lg leading-7"><Gift className="mt-1 h-5 w-5 shrink-0 text-[#B23C00]" aria-hidden /><span className="line-clamp-4">{dream.text}</span></p>
      {more && (
        <ul className="mt-4 divide-y divide-dark-slate/10 border-y border-dark-slate/10">
          {dream.projects.map((p) => (
            <li key={p.slug}>
              <Link href={`/projects/${p.slug}`} className="group flex items-center justify-between gap-4 py-4">
                <span className="min-w-0"><span className="block text-lg font-bold leading-7 group-hover:underline">{p.title}</span>{p.summary && p.summary !== dream.text && <span className="line-clamp-2 text-base leading-7 text-dark-slate/80">{p.summary}</span>}</span>
                <ArrowRight className="h-5 w-5 shrink-0" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href={more ? `${href}#tankar` : href} className="mt-3 inline-flex min-h-11 items-center text-base font-semibold underline underline-offset-4">{t(more ? "same.talk" : "same.see")}</Link>
    </section>
  );
}
