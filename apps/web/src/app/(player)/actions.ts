"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type Anthropic from "@anthropic-ai/sdk";
import {
  bagRacketSchema,
  dayOfWeekOf,
  drillRequestSchema,
  lessonStartTimes,
  occursOn,
  playerProfileSchema,
  quoteBooking,
  todayIn,
  workoutRequestSchema,
  zonedTimeToUtc,
  type PlayerTierId,
} from "@courtside/shared";
import { db } from "@/db";
import {
  aiMessages,
  availabilitySlots,
  bagRackets,
  bookings,
  coachClasses,
  coachProfiles,
  drills,
  playerProfiles,
  workoutPlans,
  type DrillContent,
  type WorkoutDay,
} from "@/db/schema";
import { requirePlayer, requireUser } from "@/lib/dal";
import { fieldErrors, isUuid, str, type FormState } from "@/lib/forms";
import { geocode } from "@/lib/geo";
import { grantRole } from "@/lib/roles";
import { stripe } from "@/lib/stripe";
import { ensureCustomer, priceFor, type BillingInterval } from "@/lib/billing";
import { expireStaleHolds, HOLD_MINUTES } from "@/lib/booking";
import {
  AI_MODEL,
  aiBlockedReason,
  anthropic,
  describePlayer,
  fallbackParams,
  recordAiUse,
  responseText,
} from "@/lib/ai";
import { appOrigin } from "@/lib/origin";

// --- Player Card ---

export async function savePlayerProfile(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const utr = str(fd, "utr").trim();
  const parsed = playerProfileSchema.safeParse({
    displayName: str(fd, "displayName"),
    utr: utr === "" ? null : Number(utr),
    dominantHand: str(fd, "dominantHand"),
    backhand: str(fd, "backhand"),
    preferredSurface: str(fd, "preferredSurface"),
    homeLocation: str(fd, "homeLocation"),
    radiusMiles: Number(str(fd, "radiusMiles")),
    timezone: str(fd, "timezone"),
  });
  if (!parsed.success) return fieldErrors(parsed.error);

  const existing = await db.query.playerProfiles.findFirst({ where: eq(playerProfiles.userId, user.id) });
  const moved = existing?.homeLocation !== parsed.data.homeLocation || existing?.lat === null;
  const point = moved ? await geocode(parsed.data.homeLocation) : { lat: existing!.lat!, lng: existing!.lng! };
  if (moved && !point) return { errors: { homeLocation: ["We couldn’t find that place. Try “City, State”."] } };

  const values = { ...parsed.data, lat: point?.lat ?? null, lng: point?.lng ?? null, updatedAt: new Date() };
  await db.transaction(async (tx) => {
    await tx
      .insert(playerProfiles)
      .values({ userId: user.id, ...values })
      .onConflictDoUpdate({ target: playerProfiles.userId, set: values });
    await grantRole(user.id, "player", tx);
  });
  if (!existing) redirect("/home");
  revalidatePath("/", "layout");
  return { ok: true, message: "Player Card saved." };
}

// --- Virtual Tennis Bag ---

export async function addRacket(_: FormState, fd: FormData): Promise<FormState> {
  const { profile } = await requirePlayer();
  const lbs = (k: string) => (str(fd, k) === "" ? null : Number(str(fd, k)));
  const parsed = bagRacketSchema.safeParse({
    racket: str(fd, "racket"),
    strings: str(fd, "strings"),
    mainsLbs: lbs("mainsLbs"),
    crossesLbs: lbs("crossesLbs"),
    strungOn: str(fd, "strungOn") || null,
  });
  if (!parsed.success) return fieldErrors(parsed.error);
  await db.insert(bagRackets).values({ playerId: profile.userId, ...parsed.data });
  revalidatePath("/profile");
  return { ok: true, message: "Added to your bag." };
}

export async function deleteRacket(fd: FormData) {
  const { profile } = await requirePlayer();
  const id = str(fd, "id");
  if (!isUuid(id)) return;
  await db.delete(bagRackets).where(and(eq(bagRackets.id, id), eq(bagRackets.playerId, profile.userId)));
  revalidatePath("/profile");
}

// --- Booking ---

class BookingError extends Error {}

/** Book a 1-on-1 lesson (60 min) with a coach at a date/time in the coach's timezone. */
export async function bookLesson(_: FormState, fd: FormData): Promise<FormState> {
  const { user, profile } = await requirePlayer();
  const coachId = str(fd, "coachId");
  const date = str(fd, "date");
  const time = str(fd, "time");
  const coach = await db.query.coachProfiles.findFirst({ where: eq(coachProfiles.userId, coachId) });
  if (!coach) return { message: "That coach isn’t on Courtside anymore." };
  if (coach.userId === profile.userId) return { message: "You can’t book a lesson with yourself." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { message: "Pick a date and time." };

  const slots = await db.query.availabilitySlots.findMany({
    where: and(eq(availabilitySlots.coachId, coach.userId), eq(availabilitySlots.dayOfWeek, dayOfWeekOf(date))),
  });
  if (!lessonStartTimes(slots, 60).includes(time)) return { message: "The coach isn’t available then." };
  const startsAt = zonedTimeToUtc(date, time, coach.timezone);
  if (startsAt.getTime() < Date.now() + 60 * 60_000) return { message: "Book at least an hour ahead." };

  return startCheckout({
    user,
    profile,
    coach,
    kind: "lesson",
    classId: null,
    startsAt,
    durationMinutes: 60,
    priceCents: coach.hourlyRateCents,
    title: `1-on-1 lesson with ${coach.displayName}`,
    backPath: `/book/coach/${coach.userId}`,
  });
}

/** Book one session of a coach's class. */
export async function bookClassSession(_: FormState, fd: FormData): Promise<FormState> {
  const { user, profile } = await requirePlayer();
  const classId = str(fd, "classId");
  const date = str(fd, "date");
  if (!isUuid(classId)) return { message: "That class no longer exists." };
  const cls = await db.query.coachClasses.findFirst({ where: eq(coachClasses.id, classId) });
  if (!cls) return { message: "That class no longer exists." };
  const coach = (await db.query.coachProfiles.findFirst({ where: eq(coachProfiles.userId, cls.coachId) }))!;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !occursOn(cls, date)) return { message: "The class doesn’t meet that day." };
  const startsAt = zonedTimeToUtc(date, cls.startTime, coach.timezone);
  if (startsAt.getTime() < Date.now()) return { message: "That session has already started." };

  return startCheckout({
    user,
    profile,
    coach,
    kind: "class",
    classId: cls.id,
    startsAt,
    durationMinutes: cls.durationMinutes,
    priceCents: cls.pricePerSessionCents,
    title: `${cls.name} with ${coach.displayName}`,
    backPath: `/book/class/${cls.joinCode}`,
    playerCap: cls.playerCap,
  });
}

async function startCheckout(b: {
  user: { id: string; email: string };
  profile: typeof playerProfiles.$inferSelect;
  coach: typeof coachProfiles.$inferSelect;
  kind: "lesson" | "class";
  classId: string | null;
  startsAt: Date;
  durationMinutes: number;
  priceCents: number;
  title: string;
  backPath: string;
  playerCap?: number;
}): Promise<FormState> {
  const quote = quoteBooking(b.priceCents, b.profile.tier, b.coach.tier);
  const paidNeeded = quote.totalCents > 0;
  if (paidNeeded && !stripe) return { message: "Payments aren’t set up yet." };

  let destination: string | null = null;
  if (paidNeeded) {
    if (!b.coach.stripeAccountId) return { message: `${b.coach.displayName} isn’t taking payments yet.` };
    try {
      const account = await stripe!.accounts.retrieve(b.coach.stripeAccountId);
      if (!account.charges_enabled) return { message: `${b.coach.displayName} isn’t taking payments yet.` };
      destination = account.id;
    } catch {
      return { message: `${b.coach.displayName} isn’t taking payments yet.` };
    }
  }

  await expireStaleHolds();
  let bookingId: string;
  try {
    bookingId = await db.transaction(async (tx) => {
      if (b.classId) {
        // Lock the class so two players can't take the last seat at once.
        await tx.execute(sql`select id from coach_class where id = ${b.classId} for update`);
        const [{ taken }] = await tx
          .select({ taken: sql<number>`count(*)::int` })
          .from(bookings)
          .where(
            and(
              eq(bookings.classId, b.classId),
              eq(bookings.startsAt, b.startsAt),
              inArray(bookings.status, ["pending", "paid"]),
            ),
          );
        if (taken >= b.playerCap!) throw new BookingError("That session is full.");
      }
      const [row] = await tx
        .insert(bookings)
        .values({
          playerId: b.profile.userId,
          coachId: b.coach.userId,
          kind: b.kind,
          classId: b.classId,
          startsAt: b.startsAt,
          durationMinutes: b.durationMinutes,
          priceCents: quote.priceCents,
          playerFeeCents: quote.playerFeeCents,
          stripeFeeCents: quote.stripeFeeCents,
          totalCents: quote.totalCents,
          coachCommissionCents: quote.coachCommissionCents,
          status: paidNeeded ? "pending" : "paid",
        })
        .returning({ id: bookings.id });
      return row.id;
    });
  } catch (e) {
    if (e instanceof BookingError) return { message: e.message };
    // Postgres unique violation: someone else holds this slot, or you already booked this session.
    if ((e as { code?: string }).code === "23505" || (e as { cause?: { code?: string } }).cause?.code === "23505") {
      return { message: b.kind === "lesson" ? "That time was just booked. Pick another." : "You’ve already booked this session." };
    }
    throw e;
  }

  if (!paidNeeded) {
    revalidatePath("/home");
    redirect(`/book/confirmed?booking=${bookingId}`);
  }

  const origin = appOrigin();
  const item = (name: string, amount: number) => ({
    quantity: 1,
    price_data: { currency: "usd", unit_amount: amount, product_data: { name } },
  });
  const session = await stripe!.checkout.sessions.create(
    {
      mode: "payment",
      customer: await ensureCustomer(b.profile, b.user.email),
      line_items: [
        item(b.title, quote.priceCents),
        ...(quote.playerFeeCents > 0 ? [item("Courtside booking fee", quote.playerFeeCents)] : []),
        item("Card processing", quote.stripeFeeCents),
      ],
      payment_intent_data: {
        application_fee_amount: quote.applicationFeeCents,
        transfer_data: { destination: destination! },
        metadata: { bookingId },
      },
      metadata: { bookingId },
      expires_at: Math.floor(Date.now() / 1000) + (HOLD_MINUTES - 1) * 60,
      success_url: `${origin}/book/confirmed?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}${b.backPath}?canceled=${bookingId}`,
    },
    { idempotencyKey: `booking-checkout-${bookingId}` },
  );
  await db.update(bookings).set({ stripeCheckoutSessionId: session.id }).where(eq(bookings.id, bookingId));
  redirect(session.url!);
}

/** Player backed out of Checkout: free the hold right away. */
export async function releaseHold(bookingId: string) {
  const { profile } = await requirePlayer();
  if (!isUuid(bookingId)) return;
  const [row] = await db
    .update(bookings)
    .set({ status: "expired" })
    .where(and(eq(bookings.id, bookingId), eq(bookings.playerId, profile.userId), eq(bookings.status, "pending")))
    .returning({ sessionId: bookings.stripeCheckoutSessionId });
  if (row?.sessionId && stripe) {
    await stripe.checkout.sessions.expire(row.sessionId).catch(() => {});
  }
}

export async function joinClassByCode(_: FormState, fd: FormData): Promise<FormState> {
  await requirePlayer();
  const code = str(fd, "code").trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return { errors: { code: ["Class codes are 6 letters and numbers."] } };
  const cls = await db.query.coachClasses.findFirst({ where: eq(coachClasses.joinCode, code) });
  if (!cls) return { errors: { code: ["No class has that code. Check with your coach."] } };
  redirect(`/book/class/${code}`);
}

// --- Membership & Billing ---

export async function startMembership(fd: FormData) {
  const { user, profile } = await requirePlayer();
  const tier = str(fd, "tier") as PlayerTierId;
  const interval = str(fd, "interval") as BillingInterval;
  if (!stripe || (tier !== "masters" && tier !== "grandSlam") || (interval !== "month" && interval !== "year")) return;
  if (profile.stripeSubscriptionId) redirect("/profile/membership");

  const origin = appOrigin();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: await ensureCustomer(profile, user.email),
    line_items: [{ price: await priceFor(tier, interval), quantity: 1 }],
    subscription_data: {
      metadata: { userId: profile.userId },
      // One free month of Grand Slam, once per player.
      ...(tier === "grandSlam" && !profile.trialEndsAt ? { trial_period_days: 30 } : {}),
    },
    success_url: `${origin}/profile/membership?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/profile/membership`,
  });
  redirect(session.url!);
}

export async function openBillingPortal(): Promise<FormState> {
  const { user, profile } = await requirePlayer();
  if (!stripe) return { message: "Payments aren’t set up yet." };
  let url: string;
  try {
    const portal = await stripe.billingPortal.sessions.create({
      customer: await ensureCustomer(profile, user.email),
      return_url: `${appOrigin()}/profile/membership`,
    });
    url = portal.url;
  } catch (e) {
    console.error("[billing portal]", e);
    return { message: "Billing management isn’t available yet. Turn on the customer portal in Stripe’s dashboard." };
  }
  redirect(url);
}

// --- AI Coach ---

const COACH_SYSTEM = `You are the Courtside AI Coach, a tennis coach inside the Courtside app.
Answer questions about technique, tactics, training, recovery and gear in plain language.
Keep replies short: a few sentences or a short list. Write plain text with no Markdown (no asterisks or # headings); use "- " for list items. Ask one question back when you need more detail.
You can look up coaches near the player and the player's upcoming bookings with your tools.
When you suggest a coach, give their name and say they can book from the Book tab.
Court booking, tournaments and the gear marketplace aren't live in the app yet; if asked, say so and help another way.
You are not a doctor: for pain or injury, suggest seeing a professional.`;

const coachTools: Anthropic.Beta.BetaTool[] = [
  {
    name: "find_coaches",
    description: "List coaches on Courtside near the player, nearest first, with hourly rate and certifications.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "my_upcoming_bookings",
    description: "List the player's upcoming lessons and class sessions.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
];

async function runCoachTool(name: string, playerId: string): Promise<string> {
  if (name === "find_coaches") {
    const { nearbyCoaches } = await import("@/lib/coaches");
    const list = await nearbyCoaches(playerId, 8);
    if (list.length === 0) return "No coaches found near the player yet.";
    return list
      .map(
        (c) =>
          `${c.displayName} (${c.city}${c.miles !== null ? `, ${Math.round(c.miles)} mi` : ""}) $${(c.hourlyRateCents / 100).toFixed(0)}/hr` +
          (c.certifications.length ? `, ${c.certifications.map((x) => x.body).join("/")}` : ""),
      )
      .join("\n");
  }
  if (name === "my_upcoming_bookings") {
    const { upcomingBookings } = await import("@/lib/coaches");
    const list = await upcomingBookings(playerId, 10);
    if (list.length === 0) return "No upcoming bookings.";
    return list.map((b) => `${b.title} on ${b.startsAt.toISOString()}`).join("\n");
  }
  return `Unknown tool ${name}`;
}

export async function sendChatMessage(_: FormState, fd: FormData): Promise<FormState> {
  const { profile } = await requirePlayer();
  const text = str(fd, "message").trim().slice(0, 2000);
  if (!text) return {};
  const blocked = await aiBlockedReason(profile);
  if (blocked) return { message: blocked };

  const history = await db.query.aiMessages.findMany({
    where: eq(aiMessages.playerId, profile.userId),
    orderBy: [asc(aiMessages.createdAt)],
  });
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.slice(-30).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: text },
  ];

  let reply = "";
  try {
    for (let turn = 0; turn < 4; turn++) {
      const res = await anthropic!.beta.messages.create({
        model: AI_MODEL,
        max_tokens: 16000,
        output_config: { effort: "low" },
        system: `${COACH_SYSTEM}\n\nAbout the player:\n${describePlayer(profile)}`,
        tools: coachTools,
        messages,
        ...fallbackParams,
        betas: [...fallbackParams.betas],
      });
      if (res.stop_reason !== "tool_use") {
        reply = responseText(res);
        break;
      }
      messages.push({ role: "assistant", content: res.content });
      const calls = res.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      messages.push({
        role: "user",
        content: await Promise.all(
          calls.map(async (c) => ({
            type: "tool_result" as const,
            tool_use_id: c.id,
            content: await runCoachTool(c.name, profile.userId),
          })),
        ),
      });
    }
  } catch (e) {
    console.error("[ai chat]", e);
    return { message: "The AI Coach couldn’t answer just now. Try again in a moment." };
  }
  if (!reply) return { message: "The AI Coach couldn’t answer just now. Try again in a moment." };

  await db.insert(aiMessages).values([
    { playerId: profile.userId, role: "user", content: text },
    { playerId: profile.userId, role: "assistant", content: reply },
  ]);
  await recordAiUse(profile.userId, "chat");
  revalidatePath("/ai-coach");
  return { ok: true };
}

export async function clearChat() {
  const { profile } = await requirePlayer();
  await db.delete(aiMessages).where(eq(aiMessages.playerId, profile.userId));
  revalidatePath("/ai-coach");
}

const drillSchema = {
  type: "object",
  additionalProperties: false,
  required: ["title", "summary", "durationMinutes", "steps", "coachingCues", "players", "ballPath"],
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    durationMinutes: { type: "integer" },
    steps: { type: "array", items: { type: "string" } },
    coachingCues: { type: "array", items: { type: "string" } },
    players: {
      type: "array",
      description: "Where each player stands. x: 0 = left sideline, 1 = right. y: 0 = far baseline, 1 = near baseline, 0.5 = net.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "x", "y"],
        properties: { label: { type: "string" }, x: { type: "number" }, y: { type: "number" } },
      },
    },
    ballPath: {
      type: "array",
      description: "2–5 points of one typical ball in the drill, same coordinates as players, in order.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["x", "y"],
        properties: { x: { type: "number" }, y: { type: "number" } },
      },
    },
  },
} as const;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export async function generateDrill(_: FormState, fd: FormData): Promise<FormState> {
  const { profile } = await requirePlayer();
  const parsed = drillRequestSchema.safeParse({ focus: str(fd, "focus") });
  if (!parsed.success) return fieldErrors(parsed.error);
  const blocked = await aiBlockedReason(profile);
  if (blocked) return { message: blocked };

  let drill: DrillContent & { title: string };
  try {
    const res = await anthropic!.beta.messages.create({
      model: AI_MODEL,
      max_tokens: 16000,
      output_config: { effort: "medium", format: { type: "json_schema", schema: drillSchema } },
      system:
        "You design on-court tennis drills. Make one drill a player can run today, matched to their level. " +
        "3–6 short steps, 2–4 coaching cues. Place players and the ball path on a top-down court diagram.",
      messages: [
        { role: "user", content: `Player:\n${describePlayer(profile)}\n\nWhat they want to work on: ${parsed.data.focus}` },
      ],
      ...fallbackParams,
      betas: [...fallbackParams.betas],
    });
    if (res.stop_reason === "refusal") return { message: responseText(res) };
    drill = JSON.parse(responseText(res));
  } catch (e) {
    console.error("[ai drill]", e);
    return { message: "Couldn’t make a drill just now. Try again in a moment." };
  }

  const content: DrillContent = {
    summary: drill.summary,
    durationMinutes: drill.durationMinutes,
    steps: drill.steps,
    coachingCues: drill.coachingCues,
    players: drill.players.slice(0, 4).map((p) => ({ label: p.label, x: clamp01(p.x), y: clamp01(p.y) })),
    ballPath: drill.ballPath.slice(0, 6).map((p) => ({ x: clamp01(p.x), y: clamp01(p.y) })),
  };
  const [row] = await db
    .insert(drills)
    .values({ playerId: profile.userId, title: drill.title, focus: parsed.data.focus, content })
    .returning({ id: drills.id });
  await recordAiUse(profile.userId, "drill");
  redirect(`/ai-coach/drills?drill=${row.id}`);
}

export async function toggleDrillDone(fd: FormData) {
  const { profile } = await requirePlayer();
  const id = str(fd, "id");
  if (!isUuid(id)) return;
  await db
    .update(drills)
    .set({ done: sql`not ${drills.done}` })
    .where(and(eq(drills.id, id), eq(drills.playerId, profile.userId)));
  revalidatePath("/ai-coach/drills");
  revalidatePath("/home");
}

const workoutSchema = {
  type: "object",
  additionalProperties: false,
  required: ["days"],
  properties: {
    days: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["day", "title", "exercises"],
        properties: {
          day: { type: "integer" },
          title: { type: "string" },
          exercises: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "prescription", "notes"],
              properties: {
                name: { type: "string" },
                prescription: { type: "string", description: "Sets x reps, or time, e.g. 3 x 10 or 4 x 30 s" },
                notes: { type: "string" },
              },
            },
          },
        },
      },
    },
  },
} as const;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

export async function generateWorkout(_: FormState, fd: FormData): Promise<FormState> {
  const { profile } = await requirePlayer();
  const parsed = workoutRequestSchema.safeParse({
    days: Number(str(fd, "days")),
    equipment: str(fd, "equipment"),
    gymName: str(fd, "gymName"),
  });
  if (!parsed.success) return fieldErrors(parsed.error);
  const photo = fd.get("photo");
  const hasPhoto = photo instanceof File && photo.size > 0;
  if (!parsed.data.equipment && !parsed.data.gymName && !hasPhoto) {
    return { errors: { equipment: ["Tell us your equipment, add a photo of it, or name your gym."] } };
  }
  if (hasPhoto && (!IMAGE_TYPES.includes(photo.type as (typeof IMAGE_TYPES)[number]) || photo.size > 5 * 1024 * 1024)) {
    return { errors: { photo: ["Use a JPG, PNG, WebP or GIF under 5 MB."] } };
  }
  const blocked = await aiBlockedReason(profile);
  if (blocked) return { message: blocked };

  const ask = [
    `Player:\n${describePlayer(profile)}`,
    `Make a ${parsed.data.days}-day tennis conditioning plan: footwork, conditioning and gym work.`,
    parsed.data.equipment && `Equipment they have: ${parsed.data.equipment}`,
    parsed.data.gymName && `They train at: ${parsed.data.gymName} (assume that gym's typical equipment).`,
    hasPhoto && "The photo shows their equipment. Use only what's in it plus bodyweight.",
  ]
    .filter(Boolean)
    .join("\n\n");
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (hasPhoto) {
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: photo.type as (typeof IMAGE_TYPES)[number],
        data: Buffer.from(await photo.arrayBuffer()).toString("base64"),
      },
    });
  }
  content.push({ type: "text", text: ask });

  let plan: WorkoutDay[];
  try {
    const res = await anthropic!.beta.messages.create({
      model: AI_MODEL,
      max_tokens: 16000,
      output_config: { effort: "medium", format: { type: "json_schema", schema: workoutSchema } },
      system: "You are a tennis strength and conditioning coach. 4–7 exercises a day. Include a rest or recovery day in 5- and 7-day plans.",
      messages: [{ role: "user", content }],
      ...fallbackParams,
      betas: [...fallbackParams.betas],
    });
    if (res.stop_reason === "refusal") return { message: responseText(res) };
    plan = (JSON.parse(responseText(res)) as { days: WorkoutDay[] }).days.slice(0, parsed.data.days);
  } catch (e) {
    console.error("[ai workout]", e);
    return { message: "Couldn’t make a plan just now. Try again in a moment." };
  }

  const equipment = [parsed.data.equipment, parsed.data.gymName && `Gym: ${parsed.data.gymName}`, hasPhoto && "Photo of equipment"]
    .filter(Boolean)
    .join(" · ");
  await db.insert(workoutPlans).values({
    playerId: profile.userId,
    days: parsed.data.days,
    startsOn: todayIn(profile.timezone),
    equipment,
    plan,
  });
  await recordAiUse(profile.userId, "workout");
  redirect("/ai-coach/workouts");
}

/** The Home tab's Quick AI Assistant Bar: ask, then land in the AI Coach chat. */
export async function askFromHome(_: FormState, fd: FormData): Promise<FormState> {
  const result = await sendChatMessage({}, fd);
  if (!result.ok) return result;
  redirect("/ai-coach");
}
