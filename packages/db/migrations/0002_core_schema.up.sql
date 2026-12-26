-- Everything in the Database Engineer's table list that the baseline lacks.
-- The comment records that this migration installed it, so only then does the rollback remove it.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_extension WHERE extname = 'btree_gist') THEN
    CREATE EXTENSION btree_gist;
    COMMENT ON EXTENSION btree_gist IS 'installed by courtside';
  END IF;
END $$;

-- Cities, clubs, courts

CREATE TABLE city (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  state text NOT NULL,
  timezone text NOT NULL,
  UNIQUE (name, state)
);

CREATE TABLE club (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id uuid NOT NULL REFERENCES city,
  name text NOT NULL,
  address text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  booking_system text NOT NULL CHECK (booking_system IN ('courtreserve', 'playbypoint', 'club_automation', 'rec', 'manual')),
  booking_url text,
  external_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX club_city_idx ON club (city_id);

CREATE TABLE club_admin (
  club_id uuid NOT NULL REFERENCES club ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES "user" ON DELETE CASCADE,
  PRIMARY KEY (club_id, user_id)
);
CREATE INDEX club_admin_user_idx ON club_admin (user_id);

CREATE TABLE court (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES club ON DELETE CASCADE,
  name text NOT NULL,
  surface text NOT NULL CHECK (surface IN ('hard', 'clay', 'grass', 'indoor')),
  indoor boolean NOT NULL DEFAULT false,
  price_per_hour_cents integer NOT NULL CHECK (price_per_hour_cents >= 0),
  UNIQUE (id, club_id),
  UNIQUE (club_id, name)
);

CREATE TABLE court_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL,
  court_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'held', 'booked')),
  FOREIGN KEY (court_id, club_id) REFERENCES court (id, club_id) ON DELETE CASCADE,
  UNIQUE (court_id, starts_at)
);
CREATE INDEX court_availability_club_time_idx ON court_availability (club_id, starts_at) WHERE status = 'open';

CREATE TABLE court_booking (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  court_id uuid NOT NULL REFERENCES court, -- a booked court can't be deleted
  booked_by text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  player_fee_cents integer NOT NULL CHECK (player_fee_cents >= 0),
  stripe_fee_cents integer NOT NULL CHECK (stripe_fee_cents >= 0),
  total_cents integer NOT NULL CHECK (total_cents >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'canceled')),
  stripe_checkout_session_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- A court can't be double-booked.
  EXCLUDE USING gist (court_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status IN ('pending', 'paid'))
);
CREATE INDEX court_booking_player_idx ON court_booking (booked_by, starts_at);

-- Split payment for doubles and hitting partners
CREATE TABLE court_booking_share (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  court_booking_id uuid NOT NULL REFERENCES court_booking ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'canceled')),
  UNIQUE (court_booking_id, player_id)
);
CREATE INDEX court_booking_share_player_idx ON court_booking_share (player_id);

CREATE TABLE tournament (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id uuid NOT NULL REFERENCES city,
  club_id uuid REFERENCES club ON DELETE SET NULL,
  source text NOT NULL CHECK (source IN ('usta', 'club')),
  name text NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL CHECK (ends_on >= starts_on),
  registration_deadline date,
  external_url text
);
CREATE INDEX tournament_city_date_idx ON tournament (city_id, starts_on);

-- Player and coach additions

ALTER TABLE player_profile
  ADD COLUMN city_id uuid REFERENCES city,
  ADD COLUMN ntrp numeric(2, 1) CHECK (ntrp BETWEEN 1.0 AND 7.0);
ALTER TABLE coach_profile ADD COLUMN city_id uuid REFERENCES city;
CREATE INDEX player_profile_city_idx ON player_profile (city_id);
CREATE INDEX coach_profile_city_idx ON coach_profile (city_id);

-- Age, injury history and opt-ins: never shared with other users.
CREATE TABLE player_private (
  user_id text PRIMARY KEY REFERENCES player_profile ON DELETE CASCADE,
  birth_date date,
  injury_history text NOT NULL DEFAULT '',
  leaderboard_visible boolean NOT NULL DEFAULT false
);

CREATE INDEX coach_class_coach_idx ON coach_class (coach_id);
CREATE INDEX availability_slot_coach_idx ON availability_slot (coach_id, day_of_week);
CREATE INDEX booking_coach_idx ON booking (coach_id, starts_at);
CREATE INDEX bag_racket_player_idx ON bag_racket (player_id);
CREATE INDEX drill_player_idx ON drill (player_id, created_at);
CREATE INDEX workout_plan_player_idx ON workout_plan (player_id, created_at);

-- Class rosters and waitlists

CREATE TABLE class_enrollment (
  class_id uuid NOT NULL REFERENCES coach_class ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('enrolled', 'waitlisted', 'left')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, player_id)
);
CREATE INDEX class_enrollment_player_idx ON class_enrollment (player_id);

-- AI Coach: clips and analyses

CREATE TABLE clip (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  stream_uid text UNIQUE, -- Cloudflare Stream id
  title text NOT NULL,
  duration_seconds integer CHECK (duration_seconds > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX clip_player_idx ON clip (player_id, created_at);

CREATE TABLE ai_analysis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  clip_id uuid REFERENCES clip ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('clip', 'playstyle')),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'done', 'failed')),
  playstyle text CHECK (playstyle IN
    ('aggressive_baseliner', 'defensive_baseliner', 'counterpuncher', 'all_court', 'serve_and_volley', 'big_server')),
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_analysis_player_idx ON ai_analysis (player_id, created_at);
CREATE INDEX ai_analysis_clip_idx ON ai_analysis (clip_id);

CREATE TABLE workout_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  plan_id uuid REFERENCES workout_plan ON DELETE SET NULL,
  performed_on date NOT NULL,
  notes text NOT NULL DEFAULT ''
);
CREATE INDEX workout_log_player_idx ON workout_log (player_id, performed_on);

-- Flex leagues

CREATE TABLE league (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id uuid NOT NULL REFERENCES city,
  name text NOT NULL
);

CREATE TABLE season (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id uuid NOT NULL REFERENCES league ON DELETE CASCADE,
  name text NOT NULL,
  starts_on date NOT NULL,
  weeks integer NOT NULL CHECK (weeks BETWEEN 6 AND 8),
  entry_fee_cents integer NOT NULL DEFAULT 0 CHECK (entry_fee_cents >= 0),
  status text NOT NULL DEFAULT 'signup' CHECK (status IN ('signup', 'active', 'playoffs', 'complete'))
);
CREATE INDEX season_league_idx ON season (league_id);

CREATE TABLE division (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id uuid NOT NULL REFERENCES season ON DELETE CASCADE,
  name text NOT NULL,
  level numeric(2, 1) NOT NULL CHECK (level BETWEEN 2.5 AND 5.5),
  format text NOT NULL CHECK (format IN ('singles', 'doubles', 'mixed')),
  junior boolean NOT NULL DEFAULT false
);
CREATE INDEX division_season_idx ON division (season_id);

CREATE TABLE division_player (
  division_id uuid NOT NULL REFERENCES division ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (division_id, player_id)
);
CREATE INDEX division_player_player_idx ON division_player (player_id);

-- The Gauntlet: find-a-match board. The meeting club is stored apart so only matched players see it.

CREATE TABLE gauntlet_post (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  city_id uuid NOT NULL REFERENCES city,
  kind text NOT NULL CHECK (kind IN ('casual', 'rated', 'hitting', 'sub')),
  level_min numeric(2, 1) NOT NULL,
  level_max numeric(2, 1) NOT NULL CHECK (level_max >= level_min),
  starts_at timestamptz NOT NULL,
  note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'canceled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX gauntlet_post_city_level_idx ON gauntlet_post (city_id, level_min, level_max, starts_at) WHERE status = 'open';
CREATE INDEX gauntlet_post_author_idx ON gauntlet_post (author_id);

CREATE TABLE gauntlet_post_meet (
  post_id uuid PRIMARY KEY REFERENCES gauntlet_post ON DELETE CASCADE,
  club_id uuid NOT NULL REFERENCES club
);

CREATE TABLE gauntlet_response (
  post_id uuid NOT NULL REFERENCES gauntlet_post ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, player_id)
);
CREATE INDEX gauntlet_response_player_idx ON gauntlet_response (player_id);

-- Matches and confirmed scores. A weekly pairing is a match with a division and week_number;
-- a playoff bracket slot is one with a playoff_round and bracket_slot.

CREATE TABLE match (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  division_id uuid REFERENCES division ON DELETE CASCADE,
  week_number integer CHECK (week_number BETWEEN 1 AND 8),
  playoff_round integer CHECK (playoff_round > 0),
  bracket_slot integer CHECK (bracket_slot > 0),
  gauntlet_post_id uuid REFERENCES gauntlet_post ON DELETE SET NULL,
  club_id uuid REFERENCES club,
  scheduled_at timestamptz,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'reported', 'confirmed', 'disputed', 'forfeit')),
  score jsonb,
  winner_side smallint CHECK (winner_side IN (1, 2)),
  reported_by text REFERENCES player_profile ON DELETE SET NULL,
  reported_at timestamptz,
  confirmed_by text REFERENCES player_profile ON DELETE SET NULL,
  confirmed_at timestamptz,
  CHECK (confirmed_by <> reported_by),
  CHECK (status <> 'confirmed' OR (score IS NOT NULL AND winner_side IS NOT NULL AND confirmed_at IS NOT NULL)),
  CHECK ((playoff_round IS NULL) = (bracket_slot IS NULL)),
  UNIQUE (division_id, playoff_round, bracket_slot)
);
CREATE INDEX match_division_week_idx ON match (division_id, week_number);
CREATE INDEX match_gauntlet_post_idx ON match (gauntlet_post_id);

CREATE TABLE match_player (
  match_id uuid NOT NULL REFERENCES match ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  side smallint NOT NULL CHECK (side IN (1, 2)),
  PRIMARY KEY (match_id, player_id)
);
CREATE INDEX match_player_player_idx ON match_player (player_id);

CREATE TABLE standing (
  division_id uuid NOT NULL,
  player_id text NOT NULL,
  points integer NOT NULL DEFAULT 0,
  wins integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  sets_won integer NOT NULL DEFAULT 0,
  sets_lost integer NOT NULL DEFAULT 0,
  games_won integer NOT NULL DEFAULT 0,
  games_lost integer NOT NULL DEFAULT 0,
  PRIMARY KEY (division_id, player_id),
  FOREIGN KEY (division_id, player_id) REFERENCES division_player ON DELETE CASCADE
);
CREATE INDEX standing_division_rank_idx ON standing (division_id, points DESC);

-- Courtside rating and Honor Score

CREATE TABLE player_rating (
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  format text NOT NULL CHECK (format IN ('singles', 'doubles', 'mixed')),
  city_id uuid REFERENCES city, -- copied from player_profile by trigger, for matchmaking
  rating numeric(6, 2) NOT NULL,
  confidence numeric(3, 2) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, format)
);
CREATE INDEX player_rating_matchmaking_idx ON player_rating (city_id, format, rating);

CREATE TABLE rating_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  match_id uuid REFERENCES match ON DELETE SET NULL,
  format text NOT NULL CHECK (format IN ('singles', 'doubles', 'mixed')),
  rating_before numeric(6, 2) NOT NULL,
  rating_after numeric(6, 2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rating_history_player_idx ON rating_history (player_id, created_at);

CREATE TABLE honor_rating (
  match_id uuid NOT NULL REFERENCES match ON DELETE CASCADE,
  rater_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  ratee_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  score smallint NOT NULL CHECK (score BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, rater_id, ratee_id),
  CHECK (rater_id <> ratee_id)
);
CREATE INDEX honor_rating_ratee_idx ON honor_rating (ratee_id);

-- Activity, feed, challenges, leaderboards

CREATE TABLE activity_session (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('match', 'practice', 'drill', 'lesson', 'fitness')),
  started_at timestamptz NOT NULL,
  duration_minutes integer NOT NULL CHECK (duration_minutes > 0),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'phone', 'watch', 'apple_health', 'health_connect')),
  club_id uuid REFERENCES club,
  match_id uuid REFERENCES match ON DELETE SET NULL,
  booking_id uuid REFERENCES booking ON DELETE SET NULL,
  drill_id uuid REFERENCES drill ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_session_player_idx ON activity_session (player_id, started_at);

-- Health data, apart from the session so sharing a session never shares it.
CREATE TABLE activity_health (
  session_id uuid PRIMARY KEY REFERENCES activity_session ON DELETE CASCADE,
  avg_heart_rate integer CHECK (avg_heart_rate > 0),
  max_heart_rate integer CHECK (max_heart_rate > 0),
  calories integer CHECK (calories >= 0)
);

CREATE TABLE feed_post (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  activity_session_id uuid REFERENCES activity_session ON DELETE CASCADE,
  body text NOT NULL DEFAULT '',
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'followers', 'public')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX feed_post_author_idx ON feed_post (author_id, created_at DESC);
CREATE INDEX feed_post_session_idx ON feed_post (activity_session_id);

CREATE TABLE kudos (
  post_id uuid NOT NULL REFERENCES feed_post ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, player_id)
);

CREATE TABLE follow (
  follower_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  followee_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id <> followee_id)
);
CREATE INDEX follow_followee_idx ON follow (followee_id);

CREATE TABLE challenge (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id uuid NOT NULL REFERENCES city,
  title text NOT NULL,
  metric text NOT NULL CHECK (metric IN ('sessions', 'minutes')),
  target integer NOT NULL CHECK (target > 0),
  starts_on date NOT NULL,
  ends_on date NOT NULL CHECK (ends_on >= starts_on)
);

CREATE TABLE challenge_participant (
  challenge_id uuid NOT NULL REFERENCES challenge ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  progress integer NOT NULL DEFAULT 0 CHECK (progress >= 0),
  PRIMARY KEY (challenge_id, player_id)
);
CREATE INDEX challenge_participant_player_idx ON challenge_participant (player_id);

CREATE TABLE court_leaderboard_entry (
  club_id uuid NOT NULL REFERENCES club ON DELETE CASCADE,
  period_start date NOT NULL, -- first day of the month
  player_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  session_count integer NOT NULL DEFAULT 0 CHECK (session_count >= 0),
  PRIMARY KEY (club_id, period_start, player_id)
);
CREATE INDEX court_leaderboard_rank_idx ON court_leaderboard_entry (club_id, period_start, session_count DESC);
CREATE INDEX court_leaderboard_player_idx ON court_leaderboard_entry (player_id);

-- Money. Stripe ids only, never card data.

CREATE TABLE coach_subscription (
  coach_id text PRIMARY KEY REFERENCES coach_profile ON DELETE CASCADE,
  stripe_customer_id text UNIQUE,
  stripe_subscription_id text UNIQUE,
  status text,
  current_period_end timestamptz
);

CREATE TABLE payment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payer_id text NOT NULL REFERENCES player_profile ON DELETE CASCADE,
  booking_id uuid REFERENCES booking ON DELETE CASCADE,
  court_booking_id uuid REFERENCES court_booking ON DELETE CASCADE,
  court_booking_share_id uuid REFERENCES court_booking_share ON DELETE CASCADE,
  season_id uuid REFERENCES season, -- league fee
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  platform_fee_cents integer NOT NULL DEFAULT 0 CHECK (platform_fee_cents >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed', 'refunded')),
  stripe_payment_intent_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(booking_id, court_booking_id, court_booking_share_id, season_id) = 1)
);
CREATE INDEX payment_payer_idx ON payment (payer_id, created_at);
CREATE INDEX payment_booking_idx ON payment (booking_id);

CREATE TABLE payout (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id text NOT NULL REFERENCES coach_profile ON DELETE CASCADE,
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  status text NOT NULL CHECK (status IN ('pending', 'paid', 'failed')),
  stripe_payout_id text UNIQUE,
  arrival_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payout_coach_idx ON payout (coach_id, created_at);

-- Trust and safety, consent, connected apps

CREATE TABLE block (
  blocker_id text NOT NULL REFERENCES "user" ON DELETE CASCADE,
  blocked_id text NOT NULL REFERENCES "user" ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX block_blocked_idx ON block (blocked_id);

CREATE TABLE report (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id text NOT NULL REFERENCES "user" ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('profile', 'feed_post', 'gauntlet_post', 'match')),
  target_id text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX report_status_idx ON report (status, created_at);
CREATE INDEX report_reporter_idx ON report (reporter_id);

CREATE TABLE consent (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES "user" ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('sms', 'health', 'calendar', 'location', 'guardian')),
  source text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX consent_user_idx ON consent (user_id, kind);

CREATE TABLE connected_app (
  user_id text NOT NULL REFERENCES "user" ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('apple_health', 'health_connect', 'google_calendar', 'apple_calendar', 'whoop', 'oura')),
  external_id text,
  connected_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, provider)
);
