import { requirePlayer } from "@/lib/dal";
import { formatDate } from "@/lib/format";
import { getSwingClip } from "@/lib/sample/analytics";
import { PageHeader, Panel, SubNav } from "@/components/ui";
import { ANALYTICS_SECTIONS } from "../nav";
import { SwingHud } from "./hud";

export default async function SwingPage() {
  const { profile } = await requirePlayer();
  const clip = await getSwingClip(profile.userId);
  return (
    <>
      <PageHeader eyebrow="Analytics" title="Swing review" />
      <SubNav items={ANALYTICS_SECTIONS} current="/analytics/swing" />
      <Panel title={clip.title} sample className="max-w-4xl">
        <p className="mb-3 text-xs text-muted">{formatDate(clip.date)} · drag the scrubber; it snaps to unit turn, contact and follow-through.</p>
        <SwingHud clip={clip} />
      </Panel>
    </>
  );
}
