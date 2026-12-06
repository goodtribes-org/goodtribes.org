import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { visibleNotificationWhere } from "@/lib/remindLater";


export async function POST() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ ok: false }, { status: 401 });

  await prisma.notification.updateMany({
    // Not the ones pushed to later: they come back unread.
    where: { ...visibleNotificationWhere(session.user.id), read: false },
    data: { read: true },
  });
  return NextResponse.json({ ok: true });
}
