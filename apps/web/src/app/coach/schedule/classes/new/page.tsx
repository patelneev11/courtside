import { requireCoach } from "@/lib/dal";
import { ClassForm } from "../../class-form";

export default async function NewClassPage() {
  await requireCoach();
  return (
    <section className="card">
      <h1 className="mb-6 text-xl font-semibold">New class</h1>
      <ClassForm initial={null} />
    </section>
  );
}
