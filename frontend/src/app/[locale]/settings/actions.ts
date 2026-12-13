"use server";

import { auth, signOut } from "@/auth";
import { prisma } from "@/lib/prisma"
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteAccountFor } from "@/lib/accountDeletion";


export async function updateNotifSettings(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const digestOptIn = formData.get("digestOptIn") === "on";

  await prisma.user.update({
    where: { id: session.user.id },
    data: { digestOptIn },
  });

  revalidatePath("/settings");
}

// Veckobrevet med uppgifter (#709): its own yes, separate from the digest
// toggle above, so changing one never changes the other.
export async function updateWeeklyTasks(optIn: boolean) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  await prisma.user.update({ where: { id: session.user.id }, data: { weeklyTasksOptIn: optIn } });
  revalidatePath("/settings");
}

// Steg 16 (#569): owned projects are passed on first and the person's data
// is wiped; the row stays as "Raderat konto" (lib/accountDeletion.ts).
export async function deleteAccount() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  await deleteAccountFor(session.user.id);
  await signOut({ redirectTo: "/" });
}
