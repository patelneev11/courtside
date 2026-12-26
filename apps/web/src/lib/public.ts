import "server-only";
import { cache } from "react";
import { asc, eq } from "drizzle-orm";
import { todayIn } from "@courtside/shared";
import { db } from "@/db";
import { coachClasses, coachProfiles } from "@/db/schema";

/**
 * What anyone on the internet may see about a coach. Columns are listed one by one so that nothing
 * private (email, plan, payouts, coordinates, class join codes) reaches a public page.
 */
export const getPublicCoach = cache(async (id: string) => {
  const coach = await db.query.coachProfiles.findFirst({
    where: eq(coachProfiles.userId, id),
    columns: {
      displayName: true,
      city: true,
      timezone: true,
      bio: true,
      playingBackground: true,
      hourlyRateCents: true,
      certifications: true,
    },
  });
  if (!coach) return null;

  const classes = await db.query.coachClasses.findMany({
    where: eq(coachClasses.coachId, id),
    orderBy: asc(coachClasses.name),
    columns: {
      id: true,
      name: true,
      description: true,
      location: true,
      daysOfWeek: true,
      startTime: true,
      endsOn: true,
      pricePerSessionCents: true,
    },
  });
  const today = todayIn(coach.timezone);
  return { ...coach, classes: classes.filter((c) => c.endsOn === null || c.endsOn >= today) };
});
