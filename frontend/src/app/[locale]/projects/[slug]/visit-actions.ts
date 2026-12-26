"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isRealMember } from "@/lib/authz";
import { recordVisit } from "@/lib/timelineEvents";

/** The person is in the project now (#996). Only for its members, and only ever about themself. */
export async function markVisit(slug: string, read = false): Promise<void> {
  const session = await auth();
  if (!session?.user?.id || typeof slug !== "string") return;
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project || !(await isRealMember(project.id, session.user.id))) return;
  await recordVisit(project.id, session.user.id, read === true);
}
