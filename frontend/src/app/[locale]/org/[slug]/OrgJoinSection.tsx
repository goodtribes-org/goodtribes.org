"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { respondToOrgJoinRequest } from "./actions";
import MessageButton from "@/components/MessageButton";

interface OrgJoinRequest {
  id: string;
  user: { id: string; name: string | null; image: string | null };
}

export function OrgJoinRequestsPanel({
  requests,
  slug,
}: {
  requests: OrgJoinRequest[];
  slug: string;
}) {
  const t = useTranslations("OrgJoinSection");
  const [isPending, startTransition] = useTransition();

  if (requests.length === 0) return null;

  return (
    <section className="border border-yellow-200 bg-yellow-50 rounded-[20px] p-6 mt-5">
      <h2 className="text-xl font-semibold mb-3 text-yellow-800">
        {t("pendingRequestsHeading", { count: requests.length })}
      </h2>
      <div className="space-y-3">
        {requests.map((req) => (
          <div key={req.id} className="flex flex-wrap items-center gap-3">
            {req.user.image && (
              <img src={req.user.image} alt="" className="w-8 h-8 rounded-full flex-shrink-0" />
            )}
            <p className="text-base font-medium flex-1 min-w-0 truncate">
              {req.user.name ?? t("unknownName")}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <MessageButton toUserId={req.user.id} toUserName={req.user.name ?? t("unknownPersonFallback")} />
              <button
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    await respondToOrgJoinRequest(req.id, "approved", slug);
                  })
                }
                className="min-h-11 text-base font-semibold bg-seagrass text-white px-5 rounded-full hover:opacity-90 disabled:opacity-60"
              >
                {t("approveButton")}
              </button>
              <button
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    await respondToOrgJoinRequest(req.id, "rejected", slug);
                  })
                }
                className="min-h-11 text-base font-semibold border border-muted-teal text-dark-slate px-5 rounded-full hover:border-coral hover:text-coral disabled:opacity-60"
              >
                {t("declineButton")}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
