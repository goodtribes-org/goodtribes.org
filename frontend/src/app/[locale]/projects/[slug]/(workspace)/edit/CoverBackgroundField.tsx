"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toProxyUrl } from "@/lib/storageUrl";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_BYTES = 5 * 1024 * 1024;

// The project's background picture (#278): a second, wide picture — the
// place where it happens — shown sharp in the band behind the project card.
// Saved with the rest of the form (hidden coverImageUrl, empty = removed).
export default function CoverBackgroundField({ initialUrl, hasProjectImage }: { initialUrl: string | null; hasProjectImage: boolean }) {
  const t = useTranslations("EditProjectForm");
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl ?? "");
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    if (!IMAGE_TYPES.has(file.type)) return setError(t("backgroundWrongType"));
    if (file.size > MAX_BYTES) return setError(t("backgroundTooLarge"));
    setPreview(URL.createObjectURL(file));
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("visibility", "public");
      const res = await fetch("/api/upload", { method: "POST", body });
      const data = (await res.json().catch(() => ({}))) as { url?: string; key?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? t("backgroundFailed"));
      setUrl(data.url ?? (data.key ? `/api/files/${data.key}` : ""));
    } catch (e) {
      setPreview(null);
      setError(e instanceof Error ? e.message : t("backgroundFailed"));
    } finally {
      setUploading(false);
    }
  }

  const src = preview ?? (url ? toProxyUrl(url) : null);
  const button = "rounded-full border border-muted-teal/50 bg-white px-3 py-1.5 text-sm font-medium text-dark-slate hover:bg-dry-sage/20 disabled:opacity-50";

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-dark-slate">
        {t("backgroundLabel")} <span className="font-normal text-dark-slate/50">{t("optionalSuffix")}</span>
      </label>
      <p className="mb-2 text-xs text-dark-slate/60">{t(hasProjectImage ? "backgroundHint" : "backgroundHintNoImage")}</p>
      {src ? (
        <img src={src} alt="" className={`aspect-[4/1] w-full rounded-xl object-cover ${uploading ? "opacity-60" : ""}`} />
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex aspect-[4/1] w-full items-center justify-center rounded-xl border-2 border-dashed border-muted-teal/50 text-sm font-medium text-dark-slate/60 hover:border-seagrass hover:text-seagrass"
        >
          + {t("backgroundAdd")}
        </button>
      )}
      {src && (
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={uploading} onClick={() => input.current?.click()} className={button}>
            {uploading ? t("backgroundUploading") : t("backgroundChange")}
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={() => {
              setUrl("");
              setPreview(null);
            }}
            className={button}
          >
            {t("backgroundRemove")}
          </button>
        </div>
      )}
      {error && <p className="mt-1 text-sm text-watermelon">{error}</p>}
      {url !== (initialUrl ?? "") && !uploading && <p className="mt-1 text-xs text-dark-slate/50">{t("backgroundSaveNote")}</p>}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
          e.target.value = "";
        }}
      />
      <input type="hidden" name="coverImageUrl" value={url} />
    </div>
  );
}
