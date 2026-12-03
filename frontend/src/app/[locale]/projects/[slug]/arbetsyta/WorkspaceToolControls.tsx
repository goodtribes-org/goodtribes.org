"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { setWorkspaceTool } from "./actions";

const SUBTLE = "#6B726E";

// "+ Lägg till ett verktyg" (#390): the tools the workspace doesn't show yet,
// one click adds a tile. Only rendered for the team; the server checks too.
export function AddToolMenu({ slug, tools }: { slug: string; tools: { key: string; label: string }[] }) {
  const t = useTranslations("ProjectWorkspace");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);

  if (tools.length === 0) return null;
  const add = (key: string) =>
    start(async () => {
      setError(false);
      const res = await setWorkspaceTool(slug, key, true);
      if (!res.ok) return setError(true);
      setOpen(false);
      router.refresh();
    });

  return (
    <div className="border-b pb-2" style={{ borderColor: "#DDD9D0" }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full rounded-lg px-3 py-2 text-left text-[15px] font-bold hover:bg-white"
        style={{ color: "#E8531F" }}
      >
        {t("addToolButton")}
      </button>
      {open && (
        <ul className="m-0 mt-1 list-none space-y-1 p-0">
          {tools.map((tool) => (
            <li key={tool.key}>
              <button
                type="button"
                disabled={pending}
                onClick={() => add(tool.key)}
                className="w-full rounded-lg bg-white px-3 py-2 text-left text-sm font-semibold text-dark-slate shadow-sm hover:shadow disabled:opacity-60"
              >
                + {tool.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="m-0 mt-1 px-3 text-xs text-watermelon">{t("toolSaveFailed")}</p>}
    </div>
  );
}

// "Ta bort" next to an added tile's title. The base tiles never get one.
export function RemoveToolButton({ slug, toolKey, label }: { slug: string; toolKey: string; label: string }) {
  const t = useTranslations("ProjectWorkspace");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await setWorkspaceTool(slug, toolKey, false);
          if (res.ok) router.refresh();
        })
      }
      aria-label={t("removeToolAria", { tool: label })}
      className="text-xs hover:underline disabled:opacity-60"
      style={{ color: SUBTLE }}
    >
      {t("removeTool")}
    </button>
  );
}
