import { getMyJourney } from "@/lib/myJourney";
import ProjectSky from "../projects/[slug]/ProjectSky";
import MyJourney from "./MyJourney";

// Min resa (Niklas's sketch 2026-12-25): seen by the person alone.
export default async function JourneyTab({ userId }: { userId: string }) {
  const data = await getMyJourney(userId);
  return (
    <>
      <ProjectSky picture={null} />
      <MyJourney {...data} memberHref={`/members/${userId}`} />
    </>
  );
}
