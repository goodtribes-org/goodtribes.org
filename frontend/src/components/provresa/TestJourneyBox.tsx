"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { EVENT } from "@/lib/testJourneyRules";
import { savedToken } from "./client";

// On every page, but nothing at all for anyone who isn't on a test journey.
const Company = dynamic(() => import("./Company"), { ssr: false });

export default function TestJourneyBox() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    const look = () => setToken(savedToken());
    look();
    window.addEventListener(EVENT, look);
    window.addEventListener("storage", look);
    return () => { window.removeEventListener(EVENT, look); window.removeEventListener("storage", look); };
  }, []);
  return token ? <Company key={token} token={token} /> : null;
}
