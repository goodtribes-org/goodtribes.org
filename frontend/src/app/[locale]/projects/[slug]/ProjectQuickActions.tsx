"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import { leaveProject, toggleFollowProject } from "./member-actions";
import ShareButton from "@/components/ShareButton";
import { QUIET } from "./pageStyle";

// The light steps on the project's top: follow it and share it, and for a
// member the way to leave.
export default function ProjectQuickActions({ projectId, slug, userId, isRealMember, canLeave, initialIsFollowing, shareUrl, shareTitle, shareText }: {
  projectId: string;
  slug: string;
  userId: string | null;
  isRealMember: boolean;
  canLeave: boolean;
  initialIsFollowing: boolean;
  shareUrl: string;
  shareTitle: string;
  shareText?: string;
}) {
  const t = useTranslations("ProjectPage");
  const tOld = useTranslations("ProjectDetailPage");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [following, setFollowing] = useState(initialIsFollowing);
  // Taking a first task follows the project on the server (#277); pick that up
  // when the page refreshes.
  useEffect(() => setFollowing(initialIsFollowing), [initialIsFollowing]);

  function follow() {
    // Logged out: to the login page and back with ?do=follow, and it happens then.
    if (!userId) return window.location.assign(`/login?callbackUrl=${encodeURIComponent(`/projects/${slug}?do=follow`)}`);
    setFollowing((v) => !v);
    startTransition(async () => {
      const result = await toggleFollowProject(projectId, slug);
      if ("error" in result) setFollowing((v) => !v);
    });
  }

  function leave() {
    if (!confirm(tOld("leaveProjectConfirm"))) return;
    startTransition(async () => {
      await leaveProject(projectId, slug);
      router.refresh();
    });
  }

  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !userId) return;
    resumed.current = true;
    const url = new URL(window.location.href);
    const action = url.searchParams.get("do");
    if (!action) return;
    url.searchParams.delete("do");
    // With null (not history.state) Next picks the new address up, so the
    // server action below doesn't bring ?do= back.
    window.history.replaceState(null, "", url);
    if (action === "follow" && !following && !isRealMember) follow();
    // Runs once, on the first render after login.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  return (
    <div>
      <div className={`grid gap-2 ${isRealMember ? "" : "grid-cols-2"}`}>
        {!isRealMember && (
          <button type="button" onClick={follow} disabled={isPending} aria-pressed={following} title={tOld("followHint")} className={QUIET}>
            <Heart aria-hidden className="h-4 w-4" fill={following ? "currentColor" : "none"} />{t(following ? "following" : "follow")}
          </button>
        )}
        <ShareButton url={shareUrl} title={shareTitle} text={shareText} variant="block" />
      </div>
      {isRealMember && canLeave && (
        <button type="button" onClick={leave} disabled={isPending} className="mt-1 min-h-11 text-[15px] text-dark-slate/80 underline underline-offset-4 disabled:opacity-60">{tOld("leaveProjectButton")}</button>
      )}
    </div>
  );
}
