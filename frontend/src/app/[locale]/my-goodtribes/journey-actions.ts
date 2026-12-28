"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { soundsLikeCrisis } from "@/lib/dreamTalkRules";
import { saveWords, setShown, setWish } from "@/lib/myJourney";

const done = () => {
  revalidatePath("/[locale]/my-goodtribes", "page");
  revalidatePath("/[locale]/members/[id]", "page");
};

/** "crisis": saved for the person alone, and the page says where there is someone to talk to. */
export async function saveJourneyWords(key: string, text: string, shown?: boolean): Promise<"saved" | "crisis" | "error"> {
  const userId = (await auth())?.user?.id;
  if (!userId) return "error";
  const crisis = soundsLikeCrisis(String(text));
  if (!(await saveWords(userId, String(key), text, crisis ? false : shown === undefined ? undefined : !!shown))) return "error";
  done();
  return crisis ? "crisis" : "saved";
}

export async function showJourneyPart(key: string, shown: boolean): Promise<boolean> {
  const userId = (await auth())?.user?.id;
  if (!userId || !(await setShown(userId, String(key), !!shown))) return false;
  done();
  return true;
}

export async function chooseJourneyWish(wish: string): Promise<boolean> {
  const userId = (await auth())?.user?.id;
  return !!userId && (await setWish(userId, wish));
}
