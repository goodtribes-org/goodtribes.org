import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { visibleNotificationWhere } from "@/lib/remindLater";


export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json([]);

  const notifications = await prisma.notification.findMany({
    // Påminn senare (#485): one pushed to later is hidden until then, and
    // comes back on top.
    where: visibleNotificationWhere(session.user.id),
    orderBy: { shownAt: "desc" },
    take: 30,
  });
  return NextResponse.json(notifications);
}
