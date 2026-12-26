import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { AdapterAccountType } from "next-auth/adapters";
import type {
  CoachProfileInput,
  CoachTierId,
  PlayerProfileInput,
  PlayerTierId,
  UserRole,
} from "@courtside/shared";

// --- Auth.js tables (shape required by @auth/drizzle-adapter) ---

export const users = pgTable("user", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
});

export const accounts = pgTable(
  "account",
  {
    userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

export const sessions = pgTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

// --- Roles ---

export const userRoles = pgTable(
  "user_role",
  {
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<UserRole>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.role] }),
    check("user_role_role_check", sql`${t.role} in ('player', 'coach', 'club_admin')`),
  ],
  // No policies: only the server's own connection may read or write roles, never Supabase's public API.
).enableRLS();

// --- Coach Portal ---

export const coachProfiles = pgTable("coach_profile", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  city: text("city").notNull(),
  timezone: text("timezone").notNull(),
  bio: text("bio").notNull().default(""),
  playingBackground: text("playing_background").notNull().default(""),
  hourlyRateCents: integer("hourly_rate_cents").notNull(),
  certifications: jsonb("certifications")
    .$type<CoachProfileInput["certifications"]>()
    .notNull()
    .default([]),
  tier: text("tier").$type<CoachTierId>().notNull().default("starter"),
  stripeAccountId: text("stripe_account_id").unique(),
  // Geocoded from city so players can find coaches near them. Null until geocoding succeeds.
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const coachClasses = pgTable("coach_class", {
  id: uuid("id").primaryKey().defaultRandom(),
  coachId: text("coach_id").notNull().references(() => coachProfiles.userId, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  location: text("location").notNull(),
  daysOfWeek: smallint("days_of_week").array().notNull(),
  startTime: text("start_time").notNull(), // "HH:MM" in the coach's timezone
  durationMinutes: integer("duration_minutes").notNull(),
  startsOn: date("starts_on", { mode: "string" }).notNull(),
  endsOn: date("ends_on", { mode: "string" }),
  playerCap: integer("player_cap").notNull(),
  pricePerSessionCents: integer("price_per_session_cents").notNull(),
  // Players join with this code (Book > Join a Class).
  joinCode: text("join_code")
    .notNull()
    .unique()
    .$defaultFn(() => newJoinCode()),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const availabilitySlots = pgTable("availability_slot", {
  id: uuid("id").primaryKey().defaultRandom(),
  coachId: text("coach_id").notNull().references(() => coachProfiles.userId, { onDelete: "cascade" }),
  dayOfWeek: smallint("day_of_week").notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
});

/** 6 characters, no look-alikes (0/O, 1/I/L). */
export function newJoinCode(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

// --- Player App ---

export const playerProfiles = pgTable("player_profile", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  utr: doublePrecision("utr"),
  dominantHand: text("dominant_hand").$type<PlayerProfileInput["dominantHand"]>().notNull(),
  backhand: text("backhand").$type<PlayerProfileInput["backhand"]>().notNull(),
  preferredSurface: text("preferred_surface").$type<PlayerProfileInput["preferredSurface"]>().notNull(),
  homeLocation: text("home_location").notNull(),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  radiusMiles: integer("radius_miles").notNull(),
  timezone: text("timezone").notNull(),
  tier: text("tier").$type<PlayerTierId>().notNull().default("qualis"),
  stripeCustomerId: text("stripe_customer_id").unique(),
  stripeSubscriptionId: text("stripe_subscription_id").unique(),
  subscriptionStatus: text("subscription_status"),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type BookingStatus = "pending" | "paid" | "expired" | "canceled";

/** A paid 1-on-1 lesson or one session of a coach's class. */
export const bookings = pgTable(
  "booking",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    playerId: text("player_id").notNull().references(() => playerProfiles.userId, { onDelete: "cascade" }),
    coachId: text("coach_id").notNull().references(() => coachProfiles.userId, { onDelete: "cascade" }),
    kind: text("kind").$type<"lesson" | "class">().notNull(),
    classId: uuid("class_id").references(() => coachClasses.id, { onDelete: "set null" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    priceCents: integer("price_cents").notNull(),
    playerFeeCents: integer("player_fee_cents").notNull(),
    stripeFeeCents: integer("stripe_fee_cents").notNull(),
    totalCents: integer("total_cents").notNull(),
    coachCommissionCents: integer("coach_commission_cents").notNull(),
    status: text("status").$type<BookingStatus>().notNull().default("pending"),
    stripeCheckoutSessionId: text("stripe_checkout_session_id").unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("booking_player_idx").on(t.playerId, t.startsAt),
    // A coach can't be double-booked for a lesson; a player can't book the same class session twice.
    uniqueIndex("booking_lesson_slot_uq")
      .on(t.coachId, t.startsAt)
      .where(sql`kind = 'lesson' and status in ('pending', 'paid')`),
    uniqueIndex("booking_class_seat_uq")
      .on(t.playerId, t.classId, t.startsAt)
      .where(sql`kind = 'class' and status in ('pending', 'paid')`),
  ],
);

/** Virtual Tennis Bag. */
export const bagRackets = pgTable("bag_racket", {
  id: uuid("id").primaryKey().defaultRandom(),
  playerId: text("player_id").notNull().references(() => playerProfiles.userId, { onDelete: "cascade" }),
  racket: text("racket").notNull(),
  strings: text("strings").notNull().default(""),
  mainsLbs: integer("mains_lbs"),
  crossesLbs: integer("crosses_lbs"),
  strungOn: date("strung_on", { mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One row per AI analysis, for the monthly tier cap. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    playerId: text("player_id").notNull().references(() => playerProfiles.userId, { onDelete: "cascade" }),
    kind: text("kind").$type<"chat" | "drill" | "workout">().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_usage_player_idx").on(t.playerId, t.createdAt)],
);

/** The player's AI Coach chat. */
export const aiMessages = pgTable(
  "ai_message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    playerId: text("player_id").notNull().references(() => playerProfiles.userId, { onDelete: "cascade" }),
    role: text("role").$type<"user" | "assistant">().notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_message_player_idx").on(t.playerId, t.createdAt)],
);

export interface DrillContent {
  summary: string;
  durationMinutes: number;
  steps: string[];
  coachingCues: string[];
  /** Top-down diagram: court coordinates 0–1 (x across the court, y from far baseline to near baseline). */
  players: { label: string; x: number; y: number }[];
  ballPath: { x: number; y: number }[];
}

export const drills = pgTable("drill", {
  id: uuid("id").primaryKey().defaultRandom(),
  playerId: text("player_id").notNull().references(() => playerProfiles.userId, { onDelete: "cascade" }),
  title: text("title").notNull(),
  focus: text("focus").notNull(),
  content: jsonb("content").$type<DrillContent>().notNull(),
  done: boolean("done").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export interface WorkoutDay {
  day: number;
  title: string;
  exercises: { name: string; prescription: string; notes: string }[];
}

export const workoutPlans = pgTable("workout_plan", {
  id: uuid("id").primaryKey().defaultRandom(),
  playerId: text("player_id").notNull().references(() => playerProfiles.userId, { onDelete: "cascade" }),
  days: integer("days").notNull(),
  startsOn: date("starts_on", { mode: "string" }).notNull(),
  equipment: text("equipment").notNull(),
  plan: jsonb("plan").$type<WorkoutDay[]>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
