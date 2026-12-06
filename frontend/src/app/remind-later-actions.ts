"use server";

import { auth } from "@/auth";
import { isRemindChoice, isTodoKey, remindAt, remindNotificationLater, remindTodoLater } from "@/lib/remindLater";

// Påminn senare (#485). Only ever your own notification or your own row in
// Att göra: the person comes from the session, and a notification is matched
// on its owner too.
export type RemindTarget = { notificationId: string } | { todoKey: string };

export async function remindLater(target: RemindTarget, choice: string): Promise<{ ok: true; until: string } | { error: "forbidden" | "invalid" | "not_found" }> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { error: "forbidden" };
  if (!isRemindChoice(choice)) return { error: "invalid" };
  const until = remindAt(choice, new Date());
  const t = (target ?? {}) as Record<string, unknown>;
  if (typeof t.notificationId === "string" && t.notificationId) {
    if (!(await remindNotificationLater(userId, t.notificationId, until))) return { error: "not_found" };
  } else if (isTodoKey(t.todoKey)) {
    await remindTodoLater(userId, t.todoKey, until);
  } else {
    return { error: "invalid" };
  }
  return { ok: true, until: until.toISOString() };
}
