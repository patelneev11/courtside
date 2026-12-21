import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { coachClasses } from "@/db/schema";
import { requireCoach } from "@/lib/dal";
import { centsToDollars, isUuid } from "@/lib/forms";
import { deleteClass } from "../../../actions";
import { ClassForm } from "../../class-form";

export default async function EditClassPage({ params }: PageProps<"/coach/schedule/classes/[id]">) {
  const { id } = await params;
  const { profile } = await requireCoach();
  if (!isUuid(id)) notFound();

  const c = await db.query.coachClasses.findFirst({
    where: and(eq(coachClasses.id, id), eq(coachClasses.coachId, profile.userId)),
  });
  if (!c) notFound();

  return (
    <section className="card">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">Edit class</h1>
          <p className="text-sm text-muted">
            Players join with code <span className="font-mono font-semibold text-ink">{c.joinCode}</span>
          </p>
        </div>
        <form action={deleteClass}>
          <input type="hidden" name="id" value={c.id} />
          <button type="submit" className="btn-quiet">Delete class</button>
        </form>
      </div>
      <ClassForm
        initial={{
          id: c.id,
          name: c.name,
          description: c.description,
          location: c.location,
          daysOfWeek: c.daysOfWeek,
          startTime: c.startTime,
          durationMinutes: c.durationMinutes,
          startsOn: c.startsOn,
          endsOn: c.endsOn,
          playerCap: c.playerCap,
          pricePerSessionCents: c.pricePerSessionCents,
          pricePerSession: centsToDollars(c.pricePerSessionCents),
        }}
      />
    </section>
  );
}
