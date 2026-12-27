"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { respondToJoinRequest } from "../../join-actions";
import { removeMember, changeMemberRole } from "../../member-actions";
import type { ProjectRole } from "@/lib/authz";
import MessageButton from "@/components/MessageButton";
import AddOrInviteMember from "../../AddOrInviteMember";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";

type Member = {
  userId: string;
  name: string | null;
  image: string | null;
  email: string;
  role: string;
  joinedAt: string;
};

type JoinRequest = {
  id: string;
  message: string | null;
  user: { id: string; name: string | null; image: string | null };
  createdAt: string;
};

function Avatar({ name, image }: { name: string | null; image: string | null }) {
  const initials = (name ?? "?").charAt(0).toUpperCase();
  return (
    <div className="w-8 h-8 rounded-full bg-dry-sage flex items-center justify-center text-sm font-semibold text-dark-slate shrink-0 overflow-hidden relative">
      {image ? (
        <Image src={image} alt={name ?? ""} fill className="object-cover" unoptimized />
      ) : (
        initials
      )}
    </div>
  );
}

export default function MembersManager({
  project,
  members: initialMembers,
  joinRequests: initialRequests,
  currentUserId,
  viewerRole,
  viewerIsSiteAdmin,
}: {
  project: { id: string; slug: string; title: string };
  members: Member[];
  joinRequests: JoinRequest[];
  currentUserId: string;
  viewerRole: ProjectRole | null;
  viewerIsSiteAdmin: boolean;
}) {
  const t = useTranslations("MembersManager");
  const viewerIsFounder = viewerRole === "FOUNDER";
  const canAddDirectly = viewerIsSiteAdmin || viewerIsFounder || viewerRole === "ADMIN";
  const [members, setMembers] = useState(initialMembers);
  const [requests, setRequests] = useState(initialRequests);
  const [isPending, startTransition] = useTransition();

  function handleRespond(requestId: string, decision: "approved" | "rejected") {
    startTransition(async () => {
      await respondToJoinRequest(requestId, decision, project.slug);
      setRequests((prev) => prev.filter((r) => r.id !== requestId));
      if (decision === "approved") {
        // page will revalidate; optimistically remove from requests
      }
    });
  }

  function handleRemove(userId: string) {
    startTransition(async () => {
      await removeMember(project.id, userId, project.slug);
      setMembers((prev) => prev.filter((m) => m.userId !== userId));
    });
  }

  function handleRoleChange(userId: string, role: ProjectRole) {
    startTransition(async () => {
      await changeMemberRole(project.id, userId, role, project.slug);
      setMembers((prev) => prev.map((m) => m.userId === userId ? { ...m, role } : m));
    });
  }

  function handlePromoteToFounder(userId: string, name: string | null) {
    if (!confirm(t("confirmPromoteToFounder", { name: name ?? t("genericMember") }))) return;
    handleRoleChange(userId, "FOUNDER");
  }

  return (
    <div className="max-w-3xl space-y-8">
      <WorkspacePageHeader title={t("pageTitle")} help={t("helpText")} />

      {/* Add an existing user directly, no invite/approval needed — or,
          for an email with no matching account, send an invite link
          instead so external (not-yet-registered) people can join too. */}
      {canAddDirectly && (
        <section>
          <h2 className="text-sm font-semibold text-dark-slate mb-3">{t("addMemberHeading")}</h2>
          <AddOrInviteMember
            projectId={project.id}
            slug={project.slug}
            onAdded={(u) => setMembers((prev) => [...prev, { userId: u.id, name: u.name, image: u.image, email: u.email, role: "MEMBER", joinedAt: new Date().toISOString() }])}
          />
        </section>
      )}

      {/* Pending join requests */}
      {requests.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-dark-slate mb-3 flex items-center gap-2">
            {t("requestsHeading")}
            <span className="bg-coral text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
              {requests.length}
            </span>
          </h2>
          <div className="border border-amber-200 bg-amber-50 rounded-xl divide-y divide-amber-100">
            {requests.map((req) => (
              <div key={req.id} className="flex items-start gap-3 p-4">
                <Avatar name={req.user.name} image={req.user.image} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-dark-slate">{req.user.name ?? t("unknownName")}</p>
                  {req.message && (
                    <p className="text-xs text-dark-slate/60 mt-0.5 line-clamp-2">{req.message}</p>
                  )}
                  <p className="text-[11px] text-dark-slate/40 mt-1">
                    {new Date(req.createdAt).toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm", day: "numeric", month: "long", year: "numeric" })}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <MessageButton toUserId={req.user.id} toUserName={req.user.name ?? t("thisPersonFallback")} />
                  <button
                    disabled={isPending}
                    onClick={() => handleRespond(req.id, "approved")}
                    className="text-xs font-semibold bg-seagrass text-white px-3 py-1.5 rounded-lg hover:bg-seagrass/90 disabled:opacity-50 transition-colors"
                  >
                    {t("approveButton")}
                  </button>
                  <button
                    disabled={isPending}
                    onClick={() => handleRespond(req.id, "rejected")}
                    className="text-xs font-semibold border border-gray-200 text-dark-slate/60 px-3 py-1.5 rounded-lg hover:border-coral hover:text-coral disabled:opacity-50 transition-colors"
                  >
                    {t("rejectButton")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {requests.length === 0 && (
        <p className="text-sm text-dark-slate/40 italic">{t("noRequestsEmpty")}</p>
      )}

      {/* Current members */}
      <section>
        <h2 className="text-sm font-semibold text-dark-slate mb-3">
          {t("currentMembersHeading", { count: members.length })}
        </h2>
        <div className="bg-white border border-muted-teal/30 rounded-xl divide-y divide-muted-teal/15">
          {members.map((m) => {
            const isOwner = m.role === "FOUNDER";
            const isSelf = m.userId === currentUserId;
            return (
              <div key={m.userId} className="flex flex-wrap items-center gap-3 sm:flex-nowrap px-4 py-3">
                <Avatar name={m.name} image={m.image} />
                <div className="min-w-0 flex-1 basis-[calc(100%-3.5rem)] sm:basis-0">
                  <p className="text-sm font-medium text-dark-slate truncate">
                    {m.name ?? "—"}
                    {isSelf && <span className="ml-1.5 text-[10px] text-dark-slate/40">{t("selfIndicator")}</span>}
                  </p>
                  <p className="text-xs text-dark-slate/40 truncate">{m.email}</p>
                </div>
                {isOwner ? (
                  <span className="text-xs font-semibold text-seagrass/80 px-2 py-1 bg-seagrass/10 rounded-md">
                    {t("roleFounder")}
                  </span>
                ) : (
                  <>
                    <select
                      value={m.role === "ADMIN" || m.role === "FOLLOWER" ? m.role : "MEMBER"}
                      disabled={isPending}
                      onChange={(e) => handleRoleChange(m.userId, e.target.value as ProjectRole)}
                      className="text-xs border border-gray-200 rounded-md px-2 py-1 bg-white text-dark-slate/70 focus:outline-none focus:border-seagrass disabled:opacity-50"
                    >
                      <option value="ADMIN">{t("roleAdmin")}</option>
                      <option value="MEMBER">{t("roleMemberOption")}</option>
                      <option value="FOLLOWER">{t("roleFollower")}</option>
                    </select>
                    {(viewerIsFounder || viewerIsSiteAdmin) && !isSelf && (
                      <button
                        disabled={isPending}
                        onClick={() => handlePromoteToFounder(m.userId, m.name)}
                        className="text-xs font-medium text-seagrass/80 hover:text-seagrass whitespace-nowrap disabled:opacity-50"
                        title={t("makeFounderButton")}
                      >
                        {t("makeFounderButton")}
                      </button>
                    )}
                  </>
                )}
                {!isSelf && <MessageButton toUserId={m.userId} toUserName={m.name ?? t("thisPersonFallback")} />}
                {!isOwner && !isSelf && (
                  <button
                    disabled={isPending}
                    onClick={() => handleRemove(m.userId)}
                    className="text-xs text-dark-slate/30 hover:text-coral transition-colors disabled:opacity-50 ml-1"
                    title={t("removeMemberTitle")}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
