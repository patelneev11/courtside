CREATE TABLE "user_role" (
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_role_user_id_role_pk" PRIMARY KEY("user_id","role"),
	CONSTRAINT "user_role_role_check" CHECK ("user_role"."role" in ('player', 'coach', 'club_admin'))
);
--> statement-breakpoint
ALTER TABLE "user_role" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "user_role" ADD CONSTRAINT "user_role_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Everyone who already has a profile gets the matching role. club_admin is only ever granted by hand.
INSERT INTO "user_role" ("user_id", "role")
SELECT "user_id", 'player' FROM "player_profile"
UNION ALL
SELECT "user_id", 'coach' FROM "coach_profile"
ON CONFLICT DO NOTHING;
