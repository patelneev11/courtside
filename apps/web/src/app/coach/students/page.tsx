import { requireCoach } from "@/lib/dal";
import { Empty, PageHeader } from "@/components/ui";

export default async function StudentsPage() {
  await requireCoach();
  return (
    <>
      <PageHeader title="Students & Feedback" />
      <Empty>Your student roster, chat threads and 1-1 video review queue aren’t available yet.</Empty>
    </>
  );
}
