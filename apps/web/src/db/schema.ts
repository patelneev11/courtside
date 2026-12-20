import {
  date,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";
import type { CoachProfileInput, CoachTierId } from "@courtside/shared";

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
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const availabilitySlots = pgTable("availability_slot", {
  id: uuid("id").primaryKey().defaultRandom(),
  coachId: text("coach_id").notNull().references(() => coachProfiles.userId, { onDelete: "cascade" }),
  dayOfWeek: smallint("day_of_week").notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
});
