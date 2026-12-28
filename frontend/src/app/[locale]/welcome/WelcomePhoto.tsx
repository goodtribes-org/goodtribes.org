"use client";

import { useTranslations } from "next-intl";
import { Camera } from "lucide-react";
import FileUpload from "@/components/FileUpload";
import { toProxyUrl } from "@/lib/storageUrl";

// The welcome conversation's picture: the shared uploader, as one round button.
export default function WelcomePhoto({ current, onUpload, onBusy }: { current: string | null; onUpload: (url: string) => void; onBusy: (busy: boolean) => void }) {
  const t = useTranslations("WelcomePage");
  return (
    <FileUpload
      visibility="public"
      accept="image/*"
      currentImageUrl={current ? toProxyUrl(current) : undefined}
      onUpload={(u) => onUpload(toProxyUrl(u))}
      onBusy={onBusy}
      trigger={({ image, uploading, open }) => (
        <button type="button" onClick={open} disabled={uploading} className={`relative mx-auto grid h-32 w-32 shrink-0 place-content-center justify-items-center gap-1 overflow-hidden rounded-full bg-[#F3F8F5] text-base font-semibold focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#115C43] ${image ? "" : "border-2 border-dashed border-[#7a938b]"}`}>
          {image
            ? <>
                <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 bg-[#17302a]/75 pb-3 pt-1.5 text-sm text-white">{uploading ? t("photoUploading") : t("photoChange")}</span>
              </>
            : <><Camera className="h-7 w-7" aria-hidden /> {t("photo")}</>}
        </button>
      )}
    />
  );
}
