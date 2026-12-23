"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// A picture someone gave the address of, or `fallback` when it can't be shown
// (an address to a web page instead of an image, or one that is gone).
export default function PictureOr({ src, className, frame, fallback }: { src: string; className: string; frame?: string; fallback: ReactNode }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // It can fail before the page is interactive, and then onError never comes.
  useEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth === 0) setFailed(true);
  }, []);
  if (failed) return fallback;
  const img = <img ref={ref} src={src} alt="" onError={() => setFailed(true)} className={className} />;
  return frame ? <div className={frame}>{img}</div> : img;
}
