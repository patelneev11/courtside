import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { coachProfiles } from "@/db/schema";
import { requireUser } from "@/lib/dal";
import { ProfileForm } from "../profile-form";

export default async function OnboardingPage() {
  const user = await requireUser("/coach");
  const existing = await db.query.coachProfiles.findFirst({ where: eq(coachProfiles.userId, user.id) });
  if (existing) redirect("/coach");

  return (
    <section className="card">
      <h1 className="mb-1 text-xl font-semibold">Set up your coach profile</h1>
      <p className="mb-6 text-muted">Players see this before they book you.</p>
      <ProfileForm profile={null} submitLabel="Create profile" />
    </section>
  );
}
