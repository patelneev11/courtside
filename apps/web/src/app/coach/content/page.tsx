import { COACH_TIERS } from "@courtside/shared";
import { requireCoach } from "@/lib/dal";
import { Empty, PageHeader } from "@/components/ui";

export default async function ContentPage() {
  const { profile } = await requireCoach();
  const { name, tutorialVideos, tutorialMaxSeconds } = COACH_TIERS[profile.tier];
  return (
    <>
      <PageHeader title="Content" />
      <Empty>Uploading and managing video tutorials and drill templates isn’t available yet.</Empty>
      <p className="mt-3 text-sm text-muted">
        {name} plan:{" "}
        {tutorialVideos === null || tutorialMaxSeconds === null
          ? "unlimited tutorial uploads and drill sharing."
          : `${tutorialVideos} tutorial videos, up to ${tutorialMaxSeconds / 60} minutes each.`}
      </p>
    </>
  );
}
