"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import SpotlightTour from "@/components/SpotlightTour";
import { dismissTour } from "@/lib/tourActions";

// The words are in messages (VolunteerTour.<key>), in both languages.
const STEPS = [
  { target: "nav-discover", key: "menu" },
  { target: "nav-messages", key: "messages" },
  { target: "nav-account", key: "account" },
] as const;

export default function VolunteerTourGate({ show }: { show: boolean }) {
  const t = useTranslations("VolunteerTour");
  const [dismissed, setDismissed] = useState(false);
  if (!show || dismissed) return null;

  return (
    <SpotlightTour
      steps={STEPS.map((s) => ({ target: s.target, title: t(`${s.key}.title`), body: t(`${s.key}.body`) }))}
      onDismiss={() => {
        setDismissed(true);
        dismissTour();
      }}
    />
  );
}
