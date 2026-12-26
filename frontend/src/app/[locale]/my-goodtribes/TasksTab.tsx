import { getMyDay } from "@/lib/myDay";
import MyDay from "./MyDay";

// Min dag (#988), still ?tab=tasks so every old link and #kort-<id> lands here.
export default async function TasksTab({ userId, email }: { userId: string; email?: string | null }) {
  return <MyDay {...await getMyDay(userId, email)} />;
}
