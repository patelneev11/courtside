import "server-only";
import { and, asc, desc, eq, gte, lt } from "drizzle-orm";
import { distanceMiles } from "@courtside/shared";
import { db } from "@/db";
import { bookings, coachClasses, coachProfiles, playerProfiles } from "@/db/schema";

export type NearbyCoach = typeof coachProfiles.$inferSelect & { miles: number | null };

/** Coaches inside the player's radius, nearest first (Tour Pro coaches first: priority placement). */
export async function nearbyCoaches(playerId: string, limit = 50): Promise<NearbyCoach[]> {
  const player = await db.query.playerProfiles.findFirst({ where: eq(playerProfiles.userId, playerId) });
  const coaches = await db.query.coachProfiles.findMany();
  const here = player?.lat != null && player.lng != null ? { lat: player.lat, lng: player.lng } : null;
  return coaches
    .filter((c) => c.userId !== playerId)
    .map((c) => ({
      ...c,
      miles: here && c.lat != null && c.lng != null ? distanceMiles(here, { lat: c.lat, lng: c.lng }) : null,
    }))
    .filter((c) => c.miles === null || c.miles <= (player?.radiusMiles ?? Infinity))
    .sort(
      (a, b) =>
        Number(b.tier === "tourPro") - Number(a.tier === "tourPro") ||
        (a.miles ?? Infinity) - (b.miles ?? Infinity) ||
        a.displayName.localeCompare(b.displayName),
    )
    .slice(0, limit);
}

export interface UpcomingBooking {
  id: string;
  kind: "lesson" | "class";
  title: string;
  coachId: string;
  coachName: string;
  classId: string | null;
  joinCode: string | null;
  location: string | null;
  startsAt: Date;
  durationMinutes: number;
  timezone: string;
}

/** Paid lessons and class sessions that haven't ended yet. */
export async function upcomingBookings(playerId: string, limit = 20): Promise<UpcomingBooking[]> {
  return listBookings(playerId, limit, "upcoming");
}

/** Most recent past paid bookings, newest first, for "Book Again". */
export async function pastBookings(playerId: string, limit = 10): Promise<UpcomingBooking[]> {
  return listBookings(playerId, limit, "past");
}

async function listBookings(playerId: string, limit: number, when: "upcoming" | "past"): Promise<UpcomingBooking[]> {
  const now = new Date();
  const rows = await db
    .select({ b: bookings, coach: coachProfiles, cls: coachClasses })
    .from(bookings)
    .innerJoin(coachProfiles, eq(coachProfiles.userId, bookings.coachId))
    .leftJoin(coachClasses, eq(coachClasses.id, bookings.classId))
    .where(
      and(
        eq(bookings.playerId, playerId),
        eq(bookings.status, "paid"),
        when === "upcoming" ? gte(bookings.startsAt, now) : lt(bookings.startsAt, now),
      ),
    )
    .orderBy(when === "upcoming" ? asc(bookings.startsAt) : desc(bookings.startsAt))
    .limit(limit);
  return rows.map(({ b, coach, cls }) => ({
    id: b.id,
    kind: b.kind,
    title: b.kind === "lesson" ? `Lesson with ${coach.displayName}` : (cls?.name ?? "Class session"),
    coachId: coach.userId,
    coachName: coach.displayName,
    classId: b.classId,
    joinCode: cls?.joinCode ?? null,
    location: cls?.location ?? null,
    startsAt: b.startsAt,
    durationMinutes: b.durationMinutes,
    timezone: coach.timezone,
  }));
}
