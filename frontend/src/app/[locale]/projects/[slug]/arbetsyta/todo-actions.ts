"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { addPersonalTodo, type AddTodoResult } from "@/lib/personalTodos";

// Min lista (#421). Every action works on the signed-in person's own rows
// only (the where clause carries userId), so nobody can see, tick or delete
// someone else's things whatever id the client sends.

async function me() {
  const session = await auth();
  return session?.user?.id ?? null;
}

export async function addTodo(slug: string, text: string): Promise<AddTodoResult | { ok: false; error: "not_logged_in" | "not_found" }> {
  const userId = await me();
  if (!userId) return { ok: false, error: "not_logged_in" };
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) return { ok: false, error: "not_found" };
  const res = await addPersonalTodo(userId, project.id, text);
  if (res.ok) revalidatePath(`/projects/${slug}/arbetsyta`);
  return res;
}

export async function setTodoDone(id: string, done: boolean): Promise<{ ok: boolean }> {
  const userId = await me();
  if (!userId) return { ok: false };
  const res = await prisma.personalTodo.updateMany({ where: { id, userId }, data: { doneAt: done ? new Date() : null } });
  return { ok: res.count === 1 };
}

export async function deleteTodo(id: string): Promise<{ ok: boolean }> {
  const userId = await me();
  if (!userId) return { ok: false };
  const res = await prisma.personalTodo.deleteMany({ where: { id, userId } });
  return { ok: res.count === 1 };
}
