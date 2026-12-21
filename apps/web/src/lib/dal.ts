import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { coachProfiles, playerProfiles } from "@/db/schema";

/**
 * The signed-in user. Redirects to /login if there is none, coming back to `next` after sign-in.
 * Deduped per request.
 */
export const requireUser = cache(async (next: "/home" | "/coach" = "/home") => {
  await connection(); // the session is per-request; Auth.js also uses randomness Next can't prerender
  const session = await auth();
  const id = session?.user?.id;
  if (!id) redirect(`/login?next=${next}`);
  return { id, email: session.user?.email ?? "" };
});

/** The signed-in coach and their profile. Sends coaches without a profile to onboarding. */
export const requireCoach = cache(async () => {
  const user = await requireUser("/coach");
  const profile = await db.query.coachProfiles.findFirst({
    where: eq(coachProfiles.userId, user.id),
  });
  if (!profile) redirect("/coach/onboarding");
  return { user, profile };
});

/** The signed-in player and their Player Card. Sends players without one to /welcome. */
export const requirePlayer = cache(async () => {
  const user = await requireUser();
  const profile = await db.query.playerProfiles.findFirst({
    where: eq(playerProfiles.userId, user.id),
  });
  if (!profile) redirect("/welcome");
  return { user, profile };
});
