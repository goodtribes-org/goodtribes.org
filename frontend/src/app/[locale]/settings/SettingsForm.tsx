"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { updateNotifSettings, updateWeeklyTasks, deleteAccount } from "./actions";

export default function SettingsForm({
  email,
  digestOptIn,
  weeklyTasksOptIn,
}: {
  email: string;
  digestOptIn: boolean;
  weeklyTasksOptIn: boolean;
}) {
  const t = useTranslations("SettingsForm");
  const [isPending, startTransition] = useTransition();

  function handleDigestChange(e: React.ChangeEvent<HTMLInputElement>) {
    const form = e.currentTarget.form;
    if (form) {
      startTransition(async () => {
        const fd = new FormData(form);
        await updateNotifSettings(fd);
      });
    }
  }

  function handleDelete() {
    if (!confirm(t("deleteConfirm"))) return;
    startTransition(async () => {
      await deleteAccount();
    });
  }

  return (
    <>
      {/* Email preferences */}
      <section>
        <h2 className="text-base font-semibold text-dark-slate mb-4">
          {t("emailHeading")}
        </h2>
        <div className="border border-muted-teal/40 rounded-lg divide-y divide-muted-teal/20">
          <form className="p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-dark-slate">{t("digestTitle")}</p>
              <p className="text-xs text-dark-slate/50 mt-0.5">
                {t("digestText")}
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
              <input
                type="checkbox"
                name="digestOptIn"
                defaultChecked={digestOptIn}
                className="sr-only peer"
                onChange={handleDigestChange}
              />
              <div className="w-10 h-5 bg-muted-teal/40 rounded-full peer peer-checked:bg-seagrass transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:bg-white after:rounded-full after:transition-all peer-checked:after:translate-x-5" />
            </label>
          </form>
          <div className="p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-dark-slate">{t("weeklyTasksTitle")}</p>
              <p className="text-xs text-dark-slate/50 mt-0.5">{t("weeklyTasksText")}</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
              <input
                type="checkbox"
                defaultChecked={weeklyTasksOptIn}
                aria-label={t("weeklyTasksTitle")}
                className="sr-only peer"
                onChange={(e) => {
                  const on = e.currentTarget.checked;
                  startTransition(async () => {
                    await updateWeeklyTasks(on);
                  });
                }}
              />
              <div className="w-10 h-5 bg-muted-teal/40 rounded-full peer peer-checked:bg-seagrass transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:bg-white after:rounded-full after:transition-all peer-checked:after:translate-x-5" />
            </label>
          </div>
        </div>
        <p className="text-xs text-dark-slate/40 mt-2">
          {t.rich("loggedInAs", { email, strong: (c) => <span className="font-medium">{c}</span> })}
          {isPending && <span className="ml-2 text-seagrass">{t("saving")}</span>}
        </p>
      </section>

      {/* Danger zone */}
      <section>
        <h2 className="text-base font-semibold text-dark-slate mb-4">
          {t("deleteHeading")}
        </h2>
        <div className="border border-red-200 rounded-lg p-5">
          <p className="text-sm font-medium text-dark-slate mb-1">{t("deleteTitle")}</p>
          <p className="text-xs text-dark-slate/50 mb-4">
            {t("deleteText")}
          </p>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isPending}
            className="px-4 py-2 border border-red-300 text-red-700 text-sm font-medium rounded-lg hover:bg-red-50 transition-colors disabled:opacity-60"
          >
            {t("deleteButton")}
          </button>
        </div>
      </section>
    </>
  );
}
