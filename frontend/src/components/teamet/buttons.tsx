"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { openDirectMessage } from "@/app/[locale]/messages/actions";
import { useRouter } from "@/i18n/navigation";
import { LIGHT, MAIN } from "@/components/resan/styles";

/** A private talk with someone in the team. Nothing is sent by opening it. */
export function WriteTo({ userId, name }: { userId: string; name: string }) {
  const t = useTranslations("OnePlace.people");
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const go = async () => {
    setState("busy");
    try {
      const { roomId } = await openDirectMessage(userId);
      router.push(`/messages/${roomId}`);
    } catch {
      setState("failed");
    }
  };
  return (
    <div>
      <button type="button" onClick={go} disabled={state === "busy"} className={LIGHT}>{t("write", { name })}</button>
      {state === "failed" && <p role="alert" className="m-0 mt-2 text-[16px]">{t("failed")}</p>}
    </div>
  );
}

/** The route needs the person's own session, so the browser asks it. */
export function MakeReport({ slug }: { slug: string }) {
  const t = useTranslations("OnePlace.people");
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const go = async () => {
    setState("busy");
    const res = await fetch("/api/maturity/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectSlug: slug }) }).catch(() => null);
    setState(res?.ok ? "idle" : "failed");
    if (res?.ok) router.refresh();
  };
  return (
    <div className="mt-4">
      <button type="button" onClick={go} disabled={state === "busy"} className={MAIN}>{t(state === "busy" ? "reportBusy" : "reportMake")}</button>
      {state === "failed" && <p role="alert" className="m-0 mt-2 text-[16px]">{t("failed")}</p>}
    </div>
  );
}
