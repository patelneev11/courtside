CREATE TABLE "ai_message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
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
--> statement-breakpoint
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
--> statement-breakpoint
CREATE TABLE "drill" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"title" text NOT NULL,
	"focus" text NOT NULL,
	"content" jsonb NOT NULL,
	"done" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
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
--> statement-breakpoint
CREATE TABLE "workout_plan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"days" integer NOT NULL,
	"starts_on" date NOT NULL,
	"equipment" text NOT NULL,
	"plan" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "coach_class" ADD COLUMN "join_code" text;--> statement-breakpoint
-- Give classes created before join codes existed a random 6-character code.
UPDATE "coach_class" SET "join_code" = upper(substr(md5(random()::text || id::text), 1, 6)) WHERE "join_code" IS NULL;--> statement-breakpoint
ALTER TABLE "coach_class" ALTER COLUMN "join_code" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "coach_profile" ADD COLUMN "lat" double precision;--> statement-breakpoint
ALTER TABLE "coach_profile" ADD COLUMN "lng" double precision;--> statement-breakpoint
ALTER TABLE "ai_message" ADD CONSTRAINT "ai_message_player_id_player_profile_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player_profile"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_player_id_player_profile_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player_profile"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bag_racket" ADD CONSTRAINT "bag_racket_player_id_player_profile_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player_profile"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_player_id_player_profile_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player_profile"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_coach_id_coach_profile_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."coach_profile"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_class_id_coach_class_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."coach_class"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drill" ADD CONSTRAINT "drill_player_id_player_profile_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player_profile"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_profile" ADD CONSTRAINT "player_profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_plan" ADD CONSTRAINT "workout_plan_player_id_player_profile_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player_profile"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_message_player_idx" ON "ai_message" USING btree ("player_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_usage_player_idx" ON "ai_usage" USING btree ("player_id","created_at");--> statement-breakpoint
CREATE INDEX "booking_player_idx" ON "booking" USING btree ("player_id","starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "booking_lesson_slot_uq" ON "booking" USING btree ("coach_id","starts_at") WHERE kind = 'lesson' and status in ('pending', 'paid');--> statement-breakpoint
CREATE UNIQUE INDEX "booking_class_seat_uq" ON "booking" USING btree ("player_id","class_id","starts_at") WHERE kind = 'class' and status in ('pending', 'paid');--> statement-breakpoint
ALTER TABLE "coach_class" ADD CONSTRAINT "coach_class_join_code_unique" UNIQUE("join_code");