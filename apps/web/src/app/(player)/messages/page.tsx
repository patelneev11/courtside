import { requirePlayer } from "@/lib/dal";
import { getThreads } from "@/lib/sample/people";
import { Empty, PageHeader, Panel } from "@/components/ui";
import { ThreadList } from "./thread-list";

export default async function MessagesPage() {
  const { profile } = await requirePlayer();
  const threads = await getThreads(profile.userId);
  return (
    <>
      <PageHeader eyebrow="Messages" title="Your coaches" />
      <Panel sample className="max-w-2xl">
        {threads.length === 0 ? <Empty>Book a lesson or class to message a coach.</Empty> : <ThreadList threads={threads} />}
      </Panel>
    </>
  );
}
