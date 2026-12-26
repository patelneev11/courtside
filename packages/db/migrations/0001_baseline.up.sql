CREATE TABLE "account" (
	"userId" text NOT NULL,
	"type" text NOT NULL,
	"provider" text NOT NULL,
	"providerAccountId" text NOT NULL,
	"refresh_token" text,
	"access_token" text,
	"expires_at" integer,
	"token_type" text,
	"scope" text,
	"id_token" text,
	"session_state" text,
	CONSTRAINT "account_provider_providerAccountId_pk" PRIMARY KEY("provider","providerAccountId")
);

CREATE TABLE "availability_slot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"coach_id" text NOT NULL,
	"day_of_week" smallint NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL
);

CREATE TABLE "coach_class" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"coach_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"location" text NOT NULL,
	"days_of_week" smallint[] NOT NULL,
	"start_time" text NOT NULL,
	"duration_minutes" integer NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date,
	"player_cap" integer NOT NULL,
	"price_per_session_cents" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "coach_profile" (
	"user_id" text PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"city" text NOT NULL,
	"timezone" text NOT NULL,
	"bio" text DEFAULT '' NOT NULL,
	"playing_background" text DEFAULT '' NOT NULL,
	"hourly_rate_cents" integer NOT NULL,
	"certifications" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tier" text DEFAULT 'starter' NOT NULL,
	"stripe_account_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coach_profile_stripe_account_id_unique" UNIQUE("stripe_account_id")
);

CREATE TABLE "session" (
	"sessionToken" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"expires" timestamp NOT NULL
);

CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"email" text,
	"emailVerified" timestamp,
	"image" text,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);

CREATE TABLE "verificationToken" (
	"identifier" text NOT NULL,
	"token" text NOT NULL,
	"expires" timestamp NOT NULL,
	CONSTRAINT "verificationToken_identifier_token_pk" PRIMARY KEY("identifier","token")
);

ALTER TABLE "account" ADD CONSTRAINT "account_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "availability_slot" ADD CONSTRAINT "availability_slot_coach_id_coach_profile_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."coach_profile"("user_id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "coach_class" ADD CONSTRAINT "coach_class_coach_id_coach_profile_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."coach_profile"("user_id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "coach_profile" ADD CONSTRAINT "coach_profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "session" ADD CONSTRAINT "session_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
CREATE TABLE "ai_message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "ai_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "bag_racket" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"racket" text NOT NULL,
	"strings" text DEFAULT '' NOT NULL,
	"mains_lbs" integer,
	"crosses_lbs" integer,
	"strung_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "booking" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"coach_id" text NOT NULL,
	"kind" text NOT NULL,
	"class_id" uuid,
	"starts_at" timestamp with time zone NOT NULL,
	"duration_minutes" integer NOT NULL,
	"price_cents" integer NOT NULL,
	"player_fee_cents" integer NOT NULL,
	"stripe_fee_cents" integer NOT NULL,
	"total_cents" integer NOT NULL,
	"coach_commission_cents" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"stripe_checkout_session_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_stripe_checkout_session_id_unique" UNIQUE("stripe_checkout_session_id")
);

CREATE TABLE "drill" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"title" text NOT NULL,
	"focus" text NOT NULL,
	"content" jsonb NOT NULL,
	"done" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "player_profile" (
	"user_id" text PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"utr" double precision,
	"dominant_hand" text NOT NULL,
	"backhand" text NOT NULL,
	"preferred_surface" text NOT NULL,
	"home_location" text NOT NULL,
	"lat" double precision,
	"lng" double precision,
	"radius_miles" integer NOT NULL,
	"timezone" text NOT NULL,
	"tier" text DEFAULT 'qualis' NOT NULL,
	"stripe_customer_id" text,
	"stripe_subscription_id" text,
	"subscription_status" text,
	"trial_ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_profile_stripe_customer_id_unique" UNIQUE("stripe_customer_id"),
	CONSTRAINT "player_profile_stripe_subscription_id_unique" UNIQUE("stripe_subscription_id")
);

CREATE TABLE "workout_plan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"days" integer NOT NULL,
	"starts_on" date NOT NULL,
	"equipment" text NOT NULL,
	"plan" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "coach_class" ADD COLUMN "join_code" text;
-- Give classes created before join codes existed a random 6-character code.
UPDATE "coach_class" SET "join_code" = upper(substr(md5(random()::text || id::text), 1, 6)) WHERE "join_code" IS NULL;
ALTER TABLE "coach_class" ALTER COLUMN "join_code" SET NOT NULL;
ALTER TABLE "coach_profile" ADD COLUMN "lat" double precision;
ALTER TABLE "coach_profile" ADD COLUMN "lng" double precision;
ALTER TABLE "ai_message" ADD CONSTRAINT "ai_message_player_id_player_profile_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player_profile"("user_id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_player_id_player_profile_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player_profile"("user_id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "bag_racket" ADD CONSTRAINT "bag_racket_player_id_player_profile_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player_profile"("user_id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "booking" ADD CONSTRAINT "booking_player_id_player_profile_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player_profile"("user_id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "booking" ADD CONSTRAINT "booking_coach_id_coach_profile_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."coach_profile"("user_id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "booking" ADD CONSTRAINT "booking_class_id_coach_class_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."coach_class"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "drill" ADD CONSTRAINT "drill_player_id_player_profile_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player_profile"("user_id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "player_profile" ADD CONSTRAINT "player_profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "workout_plan" ADD CONSTRAINT "workout_plan_player_id_player_profile_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player_profile"("user_id") ON DELETE cascade ON UPDATE no action;
CREATE INDEX "ai_message_player_idx" ON "ai_message" USING btree ("player_id","created_at");
CREATE INDEX "ai_usage_player_idx" ON "ai_usage" USING btree ("player_id","created_at");
CREATE INDEX "booking_player_idx" ON "booking" USING btree ("player_id","starts_at");
CREATE UNIQUE INDEX "booking_lesson_slot_uq" ON "booking" USING btree ("coach_id","starts_at") WHERE kind = 'lesson' and status in ('pending', 'paid');
CREATE UNIQUE INDEX "booking_class_seat_uq" ON "booking" USING btree ("player_id","class_id","starts_at") WHERE kind = 'class' and status in ('pending', 'paid');
ALTER TABLE "coach_class" ADD CONSTRAINT "coach_class_join_code_unique" UNIQUE("join_code");
