"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import {
  availabilitySlotSchema,
  certificationBodies,
  coachClassSchema,
  coachProfileSchema,
} from "@courtside/shared";
import { db } from "@/db";
import { availabilitySlots, coachClasses, coachProfiles } from "@/db/schema";
import { requireCoach, requireUser } from "@/lib/dal";
import { dollarsToCents, fieldErrors, isUuid, str, type FormState } from "@/lib/forms";
import { stripe } from "@/lib/stripe";
import { appOrigin } from "@/lib/origin";
import { geocode } from "@/lib/geo";

// --- Profile ---

export async function saveProfile(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = coachProfileSchema.safeParse({
    displayName: str(fd, "displayName"),
    city: str(fd, "city"),
    timezone: str(fd, "timezone"),
    bio: str(fd, "bio"),
    playingBackground: str(fd, "playingBackground"),
    hourlyRateCents: dollarsToCents(str(fd, "hourlyRate")),
    certifications: certificationBodies
      .filter((body) => fd.get(`cert_${body}`) === "on")
      .map((body) => ({ body, detail: str(fd, `cert_${body}_detail`) })),
  });
  if (!parsed.success) return fieldErrors(parsed.error);

  const existing = await db.query.coachProfiles.findFirst({
    where: eq(coachProfiles.userId, user.id),
  });
  // Geocode the city so players can find coaches near them. A miss just leaves the coach unplaced.
  const point =
    existing && existing.city === parsed.data.city && existing.lat !== null
      ? { lat: existing.lat, lng: existing.lng }
      : ((await geocode(parsed.data.city)) ?? { lat: null, lng: null });
  if (existing) {
    await db
      .update(coachProfiles)
      .set({ ...parsed.data, ...point, updatedAt: new Date() })
      .where(eq(coachProfiles.userId, user.id));
    revalidatePath("/coach", "layout");
    return { ok: true, message: "Profile saved." };
  }
  // onConflict: a double-submitted onboarding form updates instead of failing.
  await db
    .insert(coachProfiles)
    .values({ userId: user.id, ...parsed.data, ...point })
    .onConflictDoUpdate({ target: coachProfiles.userId, set: { ...parsed.data, ...point, updatedAt: new Date() } });
  redirect("/coach");
}

// --- Classes ---

function parseClass(fd: FormData) {
  const endsOn = str(fd, "endsOn");
  return coachClassSchema.safeParse({
    name: str(fd, "name"),
    description: str(fd, "description"),
    location: str(fd, "location"),
    daysOfWeek: fd.getAll("daysOfWeek").map(Number),
    startTime: str(fd, "startTime"),
    durationMinutes: Number(str(fd, "durationMinutes")),
    startsOn: str(fd, "startsOn"),
    endsOn: endsOn === "" ? null : endsOn,
    playerCap: Number(str(fd, "playerCap")),
    pricePerSessionCents: dollarsToCents(str(fd, "pricePerSession")),
  });
}

export async function saveClass(_: FormState, fd: FormData): Promise<FormState> {
  const { profile } = await requireCoach();
  const parsed = parseClass(fd);
  if (!parsed.success) return fieldErrors(parsed.error);

  const id = str(fd, "id");
  if (id && !isUuid(id)) return { message: "That class no longer exists." };
  if (id) {
    // Scope by coach so one coach can't edit another's class.
    await db
      .update(coachClasses)
      .set(parsed.data)
      .where(and(eq(coachClasses.id, id), eq(coachClasses.coachId, profile.userId)));
  } else {
    await db.insert(coachClasses).values({ coachId: profile.userId, ...parsed.data });
  }
  revalidatePath("/coach", "layout");
  redirect("/coach/schedule");
}

export async function deleteClass(fd: FormData) {
  const { profile } = await requireCoach();
  if (!isUuid(str(fd, "id"))) redirect("/coach/schedule");
  await db
    .delete(coachClasses)
    .where(and(eq(coachClasses.id, str(fd, "id")), eq(coachClasses.coachId, profile.userId)));
  revalidatePath("/coach", "layout");
  redirect("/coach/schedule");
}

// --- Availability ---

export async function addAvailability(_: FormState, fd: FormData): Promise<FormState> {
  const { profile } = await requireCoach();
  const parsed = availabilitySlotSchema.safeParse({
    dayOfWeek: Number(str(fd, "dayOfWeek")),
    startTime: str(fd, "startTime"),
    endTime: str(fd, "endTime"),
  });
  if (!parsed.success) return fieldErrors(parsed.error);
  await db.insert(availabilitySlots).values({ coachId: profile.userId, ...parsed.data });
  revalidatePath("/coach/schedule");
  return { ok: true };
}

export async function deleteAvailability(fd: FormData) {
  const { profile } = await requireCoach();
  if (!isUuid(str(fd, "id"))) return;
  await db
    .delete(availabilitySlots)
    .where(and(eq(availabilitySlots.id, str(fd, "id")), eq(availabilitySlots.coachId, profile.userId)));
  revalidatePath("/coach/schedule");
}

// --- Payouts (Stripe Connect Express) ---

export async function connectStripe() {
  const { user, profile } = await requireCoach();
  if (!stripe) throw new Error("STRIPE_SECRET_KEY is not set");

  let accountId = profile.stripeAccountId;
  if (!accountId) {
    // Idempotency key: a double click returns the same Stripe account instead of creating two.
    const account = await stripe.accounts.create(
      {
        type: "express",
        email: user.email || undefined,
        capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
        metadata: { courtsideUserId: user.id },
      },
      { idempotencyKey: `connect-account-${user.id}` },
    );
    accountId = account.id;
    await db.update(coachProfiles).set({ stripeAccountId: accountId }).where(eq(coachProfiles.userId, user.id));
  }

  const origin = appOrigin();
  const link = await stripe.accountLinks.create({
    account: accountId,
    type: "account_onboarding",
    refresh_url: `${origin}/coach/account`,
    return_url: `${origin}/coach/account`,
  });
  redirect(link.url);
}

export async function openStripeDashboard() {
  const { profile } = await requireCoach();
  if (!stripe || !profile.stripeAccountId) redirect("/coach/account");
  const link = await stripe.accounts.createLoginLink(profile.stripeAccountId);
  redirect(link.url);
}

// --- Notifications ---

/** TODO(backend): push/SMS broadcast to the coach's students, capped by tier. fd: message */
export async function sendNotification(_: FormState, fd: FormData): Promise<FormState> {
  await requireCoach();
  if (!str(fd, "message").trim()) return { errors: { message: ["Write a message first."] } };
  return { message: "Notifications aren’t connected yet. Nothing was sent." };
}
