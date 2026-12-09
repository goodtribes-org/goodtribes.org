"use client";

import { useEffect } from "react";
import { reloadIfStale } from "@/lib/staleVersion";

/** Reloads the page once when old code meets a newer deploy (#577). */
export default function StaleVersionReload() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      reloadIfStale(event.error ?? event.message);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      reloadIfStale(event.reason);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
