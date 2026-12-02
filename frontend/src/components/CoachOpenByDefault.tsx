"use client";

import { useEffect } from "react";
import { requestCoachOpenByDefault } from "./CoachDock";

// Arbetsytan (#385): the coach panel starts open for members until they close
// it once (the choice is remembered in CoachDock). Renders nothing.
export default function CoachOpenByDefault() {
  useEffect(() => {
    requestCoachOpenByDefault();
  }, []);
  return null;
}
