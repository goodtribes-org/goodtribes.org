import { auth } from "@/auth";
import { getUnreadCounts } from "@/lib/rooms";
import { NextResponse } from "next/server";

// Read by the header and by Samtal, so their unread numbers follow along
// without a reload.
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ unreadRoomIds: [], counts: {} });

  const counts = await getUnreadCounts(session.user.id);
  return NextResponse.json({ unreadRoomIds: Object.keys(counts), counts });
}
