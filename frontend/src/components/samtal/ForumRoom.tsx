"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useWideAsideSlot } from "@/components/workspace/WorkspaceAside";
import { pageAsideMounted } from "@/components/workspace/columns";

// The project's forum as one room (#1073): the topics in the middle, and the
// one opened in the right column. Without room for that column the topic
// takes the middle, with a way back to the others.
export default function ForumRoom({ list, topic }: { list: ReactNode; topic: ReactNode | null }) {
  const slot = useWideAsideSlot();
  const beside = !!topic && !!slot;
  useEffect(() => (beside ? pageAsideMounted() : undefined), [beside]);
  // One shape in every case, so the list keeps its place, its focus and what is being written.
  return <>{(!topic || beside) && list}{topic && (beside ? createPortal(topic, slot) : topic)}</>;
}
