"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { deleteInterviewAnswer } from "../ide/interview-form-actions";

export default function RemoveInterviewAnswer({ id }: { id: string }) {
  const t = useTranslations("InterviewAnswers");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!confirm(t("removeConfirm"))) return;
        start(async () => {
          await deleteInterviewAnswer(id);
          router.refresh();
        });
      }}
      className="text-xs font-medium text-[#92400E] hover:underline disabled:opacity-50"
    >
      {t("remove")}
    </button>
  );
}
