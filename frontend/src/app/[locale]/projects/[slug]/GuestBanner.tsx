import { getTranslations } from "next-intl/server";

// Shown on a draft to someone who is there only as a guest (#617): what they
// can do here, and that the team decides the rest.
export default async function GuestBanner() {
  const t = await getTranslations("ProjectGuest");
  return (
    <div
      className="relative -mt-8 mb-8 border-b border-seagrass/30 bg-seagrass/5"
      style={{ marginLeft: "calc(50% - 50vw)", width: "100vw" }}
    >
      <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
        <p className="text-sm font-semibold text-dark-slate">{t("bannerHeading")}</p>
        <p className="text-xs text-dark-slate/70">{t("bannerBody")}</p>
      </div>
    </div>
  );
}
