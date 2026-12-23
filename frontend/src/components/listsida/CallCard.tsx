import { useLocale, useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { daysLeft } from "@/lib/challenges";
import { headlineAmount, type CallCardData } from "@/lib/fundingCalls/public";
import { CARD, tone } from "./styles";

const display = newHomeDisplayFont.className;
const green = tone("live");
const URGENT_DAYS = 14;

// A funding call on /utlysningar. The money leads, as the time does on a task.
export default function CallCard({ call }: { call: CallCardData }) {
  const t = useTranslations("FundingCalls");
  const locale = useLocale();
  const amount = headlineAmount(call.amountMinSek, call.amountMaxSek, locale);
  const days = call.rolling || !call.deadline ? null : daysLeft(call.deadline);
  const who = call.applicantTypes.slice(0, 2).map((a) => t(`applicant.${a}`)).join(", ").toLowerCase();
  return (
    <Link href={`/utlysningar/${call.slug}`} className={`${CARD} ${green.ring}`}>
      <span className={`${display} flex h-[118px] flex-col justify-end px-4 pb-3 text-seagrass ${green.tint}`}>
        {amount ? (
          <>
            <span className="text-base font-bold leading-none">{amount.atMost ? t("atMost") : t("atLeast")}</span>
            <span className="mt-1.5 flex items-end gap-2">
              <span className={`whitespace-nowrap font-extrabold leading-[.85] tracking-tight ${amount.value.length > 4 ? "text-[42px]" : "text-[60px]"}`}>{amount.value}</span>
              <span className="text-xl font-bold leading-none">{amount.millions ? t("millions") : t("currency")}</span>
            </span>
          </>
        ) : (
          <span className="text-xl font-bold leading-tight">{t("noAmount")}</span>
        )}
      </span>
      <span className="flex flex-1 flex-col p-4 pb-5">
        <span className={`${display} line-clamp-4 hyphens-auto break-words text-[21px] font-bold leading-tight group-hover:text-seagrass`}>{call.title}</span>
        {call.summary && <span className="mt-1.5 line-clamp-3 text-base leading-snug text-[#4A514D]">{call.summary}</span>}
        <span className="mt-auto pt-4 text-[15px] font-semibold leading-snug">{call.fundingSource.name}</span>
        {who && <span className="mt-0.5 text-[15px] leading-snug text-[#4A514D]">{call.applicantTypes.length > 2 ? t("forWhomMore", { who }) : t("forWhom", { who })}</span>}
        <span className={`mt-3 flex min-h-8 items-center justify-between gap-2 text-[15px] font-semibold ${green.link}`}>
          <span className={days !== null && days <= URGENT_DAYS ? "rounded-full bg-coral px-3 py-1 text-[#1B1F1D]" : ""}>{days === null ? t("rollingLong") : t("daysLeft", { days })}</span>
          <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden />
        </span>
      </span>
    </Link>
  );
}
