-- Row-level security. The Data API roles (anon, authenticated) get only what is granted here;
-- the table owner (the Node server) and Supabase's service_role bypass RLS.
-- The signed-in user is the `sub` of request.jwt.claims (set by Supabase, or by the API per transaction).

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
END $$;

CREATE SCHEMA app;
GRANT USAGE ON SCHEMA app TO authenticated;

CREATE FUNCTION app.me() RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
$$;

-- 'adult', 'minor', or NULL: unknown age, or under 13 without guardian consent. NULL is never discoverable.
CREATE FUNCTION app.age_group(uid text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE
    WHEN p.birth_date <= current_date - interval '18 years' THEN 'adult'
    WHEN p.birth_date <= current_date - interval '13 years' THEN 'minor'
    WHEN p.birth_date IS NOT NULL AND EXISTS (
      SELECT FROM public.consent c WHERE c.user_id = uid AND c.kind = 'guardian' AND c.revoked_at IS NULL) THEN 'minor'
  END
  FROM public.player_private p WHERE p.user_id = uid
$$;

CREATE FUNCTION app.blocked(other text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.block
    WHERE (blocker_id = app.me() AND blocked_id = other) OR (blocker_id = other AND blocked_id = app.me()))
$$;

-- Adults and minors never discover each other.
CREATE FUNCTION app.can_discover(other text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(app.age_group(app.me()) = app.age_group(other), false) AND NOT app.blocked(other)
$$;

CREATE FUNCTION app.teaches(player text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.booking b
           WHERE b.coach_id = app.me() AND b.player_id = player AND b.status = 'paid')
      OR EXISTS (SELECT FROM public.class_enrollment e JOIN public.coach_class c ON c.id = e.class_id
           WHERE c.coach_id = app.me() AND e.player_id = player AND e.status <> 'left')
$$;

CREATE FUNCTION app.is_class_coach(class uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.coach_class WHERE id = class AND coach_id = app.me())
$$;

CREATE FUNCTION app.is_club_admin(club uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.club_admin WHERE club_id = club AND user_id = app.me())
$$;

CREATE FUNCTION app.is_court_admin(court uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.court c WHERE c.id = court AND app.is_club_admin(c.club_id))
$$;

CREATE FUNCTION app.owns_court_booking(booking uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.court_booking WHERE id = booking AND booked_by = app.me())
$$;

CREATE FUNCTION app.shares_court_booking(booking uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.court_booking_share WHERE court_booking_id = booking AND player_id = app.me())
$$;

CREATE FUNCTION app.in_match(match uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.match_player WHERE match_id = match AND player_id = app.me())
$$;

CREATE FUNCTION app.in_division(division uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.division_player WHERE division_id = division AND player_id = app.me())
$$;

CREATE FUNCTION app.can_rate(match uuid, ratee text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT app.in_match(match)
    AND EXISTS (SELECT FROM public.match m WHERE m.id = match AND m.status = 'confirmed')
    AND EXISTS (SELECT FROM public.match_player p WHERE p.match_id = match AND p.player_id = ratee)
$$;

CREATE FUNCTION app.is_post_author(post uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.gauntlet_post WHERE id = post AND author_id = app.me())
$$;

CREATE FUNCTION app.responded(post uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.gauntlet_response WHERE post_id = post AND player_id = app.me())
$$;

CREATE FUNCTION app.can_respond(post uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.gauntlet_post g
    WHERE g.id = post AND g.status = 'open' AND g.author_id <> app.me() AND app.can_discover(g.author_id))
$$;

CREATE FUNCTION app.matched_on(post uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.gauntlet_response r JOIN public.gauntlet_post g ON g.id = r.post_id
    WHERE r.post_id = post AND r.player_id = app.me() AND r.status = 'accepted' AND app.can_discover(g.author_id))
$$;

CREATE FUNCTION app.can_see_post(author text, visibility text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT author = app.me() OR (app.can_discover(author) AND (visibility = 'public' OR (visibility = 'followers'
    AND EXISTS (SELECT FROM public.follow
      WHERE follower_id = app.me() AND followee_id = author AND status = 'accepted'))))
$$;

CREATE FUNCTION app.can_see_post_id(post uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.feed_post p WHERE p.id = post AND app.can_see_post(p.author_id, p.visibility))
$$;

CREATE FUNCTION app.session_shared(session uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.feed_post p JOIN public.activity_session s ON s.id = p.activity_session_id
    WHERE s.id = session AND p.author_id = s.player_id AND app.can_see_post(p.author_id, p.visibility))
$$;

CREATE FUNCTION app.owns_session(session uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.activity_session WHERE id = session AND player_id = app.me())
$$;

CREATE FUNCTION app.on_leaderboard(player text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT app.can_discover(player)
    AND EXISTS (SELECT FROM public.player_private WHERE user_id = player AND leaderboard_visible)
$$;

CREATE FUNCTION app.can_see_player(player text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT player = app.me()
    OR app.teaches(player)
    OR (app.can_discover(player) AND (
      EXISTS (SELECT FROM public.match_player a JOIN public.match_player b USING (match_id)
        WHERE a.player_id = app.me() AND b.player_id = player)
      OR EXISTS (SELECT FROM public.division_player a JOIN public.division_player b USING (division_id)
        WHERE a.player_id = app.me() AND b.player_id = player)
      OR EXISTS (SELECT FROM public.follow
          WHERE (follower_id = app.me() AND followee_id = player) OR (follower_id = player AND followee_id = app.me()))
      OR EXISTS (SELECT FROM public.gauntlet_post g WHERE g.author_id = player AND g.status = 'open')
      OR EXISTS (SELECT FROM public.gauntlet_response r JOIN public.gauntlet_post g ON g.id = r.post_id
        WHERE g.author_id = app.me() AND r.player_id = player)
      OR app.on_leaderboard(player)))
$$;

-- The only way to read another player: no location, age, injury or billing columns.
CREATE FUNCTION public.player_cards()
RETURNS TABLE (user_id text, display_name text, city_id uuid, dominant_hand text, backhand text,
               preferred_surface text, utr double precision, ntrp numeric, playstyle text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.user_id, p.display_name, p.city_id, p.dominant_hand, p.backhand, p.preferred_surface, p.utr, p.ntrp,
    (SELECT a.playstyle FROM public.ai_analysis a
      WHERE a.player_id = p.user_id AND a.kind = 'playstyle' AND a.status = 'done'
      ORDER BY a.created_at DESC LIMIT 1)
  FROM public.player_profile p
  WHERE app.me() IS NOT NULL AND app.can_see_player(p.user_id)
$$;

-- Anonymous average, only after 5 ratings.
CREATE FUNCTION public.honor_score(player text) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT round(avg(score), 2) FROM public.honor_rating
  WHERE ratee_id = player AND app.me() IS NOT NULL AND app.can_see_player(player)
  HAVING count(*) >= 5
$$;

REVOKE ALL ON FUNCTION public.player_cards(), public.honor_score(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_cards(), public.honor_score(text) TO authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO authenticated;
REVOKE EXECUTE ON FUNCTION app.age_group(text) FROM authenticated;

-- Integrity rules that also bind the server

CREATE FUNCTION app.check_division_age() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF app.age_group(NEW.player_id) IS DISTINCT FROM
     (SELECT CASE WHEN junior THEN 'minor' ELSE 'adult' END FROM public.division WHERE id = NEW.division_id) THEN
    RAISE check_violation USING MESSAGE = 'player age does not fit this division';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER division_player_age BEFORE INSERT OR UPDATE ON division_player
  FOR EACH ROW EXECUTE FUNCTION app.check_division_age();

CREATE FUNCTION app.check_match_age() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF app.age_group(NEW.player_id) IS NULL OR EXISTS (
    SELECT FROM public.match_player m WHERE m.match_id = NEW.match_id AND m.player_id <> NEW.player_id
      AND app.age_group(m.player_id) IS DISTINCT FROM app.age_group(NEW.player_id)) THEN
    RAISE check_violation USING MESSAGE = 'adults and minors cannot be matched';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER match_player_age BEFORE INSERT ON match_player
  FOR EACH ROW EXECUTE FUNCTION app.check_match_age();

-- A user can set their birth date once; only the server can correct it.
CREATE FUNCTION app.lock_birth_date() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user = 'authenticated' AND OLD.birth_date IS NOT NULL AND NEW.birth_date IS DISTINCT FROM OLD.birth_date THEN
    RAISE insufficient_privilege USING MESSAGE = 'birth date cannot be changed';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER player_private_birth_date BEFORE UPDATE ON player_private
  FOR EACH ROW EXECUTE FUNCTION app.lock_birth_date();

CREATE FUNCTION app.set_rating_city() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.city_id := (SELECT city_id FROM public.player_profile WHERE user_id = NEW.player_id);
  RETURN NEW;
END $$;
CREATE TRIGGER player_rating_city BEFORE INSERT OR UPDATE ON player_rating
  FOR EACH ROW EXECUTE FUNCTION app.set_rating_city();

CREATE FUNCTION app.sync_rating_city() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.player_rating SET city_id = NEW.city_id WHERE player_id = NEW.user_id;
  RETURN NEW;
END $$;
CREATE TRIGGER player_profile_city AFTER UPDATE OF city_id ON player_profile
  FOR EACH ROW EXECUTE FUNCTION app.sync_rating_city();

-- Deny by default on every Courtside table. Other tables in the database are left alone.

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'account', 'availability_slot', 'coach_class', 'coach_profile', 'session', 'user', 'verificationToken',
    'ai_message', 'ai_usage', 'bag_racket', 'booking', 'drill', 'player_profile', 'workout_plan', 'city', 'club',
    'club_admin', 'court', 'court_availability', 'court_booking', 'court_booking_share', 'tournament',
    'player_private', 'class_enrollment', 'clip', 'ai_analysis', 'workout_log', 'league', 'season', 'division',
    'division_player', 'gauntlet_post', 'gauntlet_post_meet', 'gauntlet_response', 'match', 'match_player',
    'standing', 'player_rating', 'rating_history', 'honor_rating', 'activity_session', 'activity_health',
    'feed_post', 'kudos', 'follow', 'challenge', 'challenge_participant', 'court_leaderboard_entry',
    'coach_subscription', 'payment', 'payout', 'block', 'report', 'consent', 'connected_app'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
  END LOOP;
END $$;

-- account, session and verificationToken hold sign-in secrets: no grants, no policies.

-- Reference data any signed-in user can browse
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['city', 'club', 'court', 'court_availability', 'tournament', 'league', 'season', 'division', 'challenge'] LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true)', t || '_read', t);
  END LOOP;
END $$;

-- Tables where a user reads only their own rows
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('club_admin', 'user_id'), ('player_profile', 'user_id'), ('player_private', 'user_id'),
    ('bag_racket', 'player_id'), ('ai_usage', 'player_id'), ('ai_message', 'player_id'), ('drill', 'player_id'),
    ('workout_plan', 'player_id'), ('workout_log', 'player_id'), ('clip', 'player_id'), ('ai_analysis', 'player_id'),
    ('player_rating', 'player_id'), ('rating_history', 'player_id'), ('honor_rating', 'rater_id'),
    ('coach_subscription', 'coach_id'), ('payment', 'payer_id'), ('payout', 'coach_id'),
    ('block', 'blocker_id'), ('report', 'reporter_id'), ('consent', 'user_id'), ('connected_app', 'user_id')
  ) AS v(tbl, col) LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', r.tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (%I = (SELECT app.me()))',
                   r.tbl || '_read', r.tbl, r.col);
  END LOOP;
END $$;

-- Tables a user fully manages for their own rows
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES ('bag_racket', 'player_id'), ('block', 'blocker_id')) AS v(tbl, col) LOOP
    EXECUTE format('GRANT INSERT, UPDATE, DELETE ON public.%I TO authenticated', r.tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I TO authenticated USING (%I = (SELECT app.me())) WITH CHECK (%I = (SELECT app.me()))',
                   r.tbl || '_own', r.tbl, r.col, r.col);
  END LOOP;
END $$;

-- Accounts and profiles. Tier and Stripe columns are written by the server only.
GRANT SELECT (id, name, email, "emailVerified", image), UPDATE (name, image) ON "user" TO authenticated;
CREATE POLICY user_read ON "user" FOR SELECT TO authenticated USING (id = (SELECT app.me()));
CREATE POLICY user_update ON "user" FOR UPDATE TO authenticated USING (id = (SELECT app.me()));

GRANT UPDATE (display_name, utr, ntrp, dominant_hand, backhand, preferred_surface, home_location, lat, lng,
  radius_miles, timezone, city_id, updated_at) ON player_profile TO authenticated;
CREATE POLICY player_profile_update ON player_profile FOR UPDATE TO authenticated USING (user_id = (SELECT app.me()));

GRANT INSERT (user_id, birth_date, injury_history, leaderboard_visible),
  UPDATE (birth_date, injury_history, leaderboard_visible) ON player_private TO authenticated;
CREATE POLICY player_private_insert ON player_private FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT app.me()));
CREATE POLICY player_private_update ON player_private FOR UPDATE TO authenticated USING (user_id = (SELECT app.me()));

-- Coach marketplace
GRANT SELECT (user_id, display_name, city, city_id, timezone, bio, playing_background, hourly_rate_cents,
  certifications, tier, lat, lng, created_at, updated_at),
  UPDATE (display_name, city, city_id, timezone, bio, playing_background, hourly_rate_cents, certifications,
  lat, lng, updated_at) ON coach_profile TO authenticated;
CREATE POLICY coach_profile_read ON coach_profile FOR SELECT TO authenticated USING (true);
CREATE POLICY coach_profile_update ON coach_profile FOR UPDATE TO authenticated USING (user_id = (SELECT app.me()));

-- join_code is not readable: players get it from their coach.
GRANT SELECT (id, coach_id, name, description, location, days_of_week, start_time, duration_minutes, starts_on,
  ends_on, player_cap, price_per_session_cents, created_at), INSERT, UPDATE, DELETE ON coach_class TO authenticated;
CREATE POLICY coach_class_read ON coach_class FOR SELECT TO authenticated USING (true);
CREATE POLICY coach_class_insert ON coach_class FOR INSERT TO authenticated WITH CHECK (coach_id = (SELECT app.me()));
CREATE POLICY coach_class_update ON coach_class FOR UPDATE TO authenticated USING (coach_id = (SELECT app.me()));
CREATE POLICY coach_class_delete ON coach_class FOR DELETE TO authenticated USING (coach_id = (SELECT app.me()));

GRANT SELECT, INSERT, UPDATE, DELETE ON availability_slot TO authenticated;
CREATE POLICY availability_slot_read ON availability_slot FOR SELECT TO authenticated USING (true);
CREATE POLICY availability_slot_insert ON availability_slot FOR INSERT TO authenticated WITH CHECK (coach_id = (SELECT app.me()));
CREATE POLICY availability_slot_update ON availability_slot FOR UPDATE TO authenticated USING (coach_id = (SELECT app.me()));
CREATE POLICY availability_slot_delete ON availability_slot FOR DELETE TO authenticated USING (coach_id = (SELECT app.me()));

GRANT SELECT ON class_enrollment TO authenticated;
CREATE POLICY class_enrollment_read ON class_enrollment FOR SELECT TO authenticated
  USING (player_id = (SELECT app.me()) OR app.is_class_coach(class_id));

-- Bookings: written by the server only
GRANT SELECT (id, player_id, coach_id, kind, class_id, starts_at, duration_minutes, price_cents, player_fee_cents,
  stripe_fee_cents, total_cents, coach_commission_cents, status, created_at) ON booking TO authenticated;
CREATE POLICY booking_read ON booking FOR SELECT TO authenticated
  USING (player_id = (SELECT app.me()) OR coach_id = (SELECT app.me()));

GRANT SELECT ON court_booking, court_booking_share TO authenticated;
CREATE POLICY court_booking_read ON court_booking FOR SELECT TO authenticated
  USING (booked_by = (SELECT app.me()) OR app.shares_court_booking(id) OR app.is_court_admin(court_id));
CREATE POLICY court_booking_share_read ON court_booking_share FOR SELECT TO authenticated
  USING (player_id = (SELECT app.me()) OR app.owns_court_booking(court_booking_id));

-- Club admins manage their own courts
GRANT INSERT, UPDATE, DELETE ON court, court_availability TO authenticated;
CREATE POLICY court_admin ON court TO authenticated USING (app.is_club_admin(club_id)) WITH CHECK (app.is_club_admin(club_id));
CREATE POLICY court_availability_admin ON court_availability TO authenticated
  USING (app.is_club_admin(club_id)) WITH CHECK (app.is_club_admin(club_id));

-- Player-owned content
GRANT UPDATE (done), DELETE ON drill TO authenticated;
CREATE POLICY drill_update ON drill FOR UPDATE TO authenticated USING (player_id = (SELECT app.me()));
CREATE POLICY drill_delete ON drill FOR DELETE TO authenticated USING (player_id = (SELECT app.me()));
GRANT DELETE ON workout_plan, clip TO authenticated;
CREATE POLICY workout_plan_delete ON workout_plan FOR DELETE TO authenticated USING (player_id = (SELECT app.me()));
CREATE POLICY clip_delete ON clip FOR DELETE TO authenticated USING (player_id = (SELECT app.me()));

-- Workout logs are a paid feature: Qualis can still read and delete what it has.
GRANT INSERT, UPDATE, DELETE ON workout_log TO authenticated;
CREATE POLICY workout_log_insert ON workout_log FOR INSERT TO authenticated
  WITH CHECK (player_id = (SELECT app.me())
    AND EXISTS (SELECT FROM player_profile p WHERE p.user_id = (SELECT app.me()) AND p.tier <> 'qualis')
    AND (plan_id IS NULL OR EXISTS (SELECT FROM workout_plan p WHERE p.id = plan_id AND p.player_id = (SELECT app.me()))));
CREATE POLICY workout_log_update ON workout_log FOR UPDATE TO authenticated
  USING (player_id = (SELECT app.me()))
  WITH CHECK (player_id = (SELECT app.me())
    AND EXISTS (SELECT FROM player_profile p WHERE p.user_id = (SELECT app.me()) AND p.tier <> 'qualis')
    AND (plan_id IS NULL OR EXISTS (SELECT FROM workout_plan p WHERE p.id = plan_id AND p.player_id = (SELECT app.me()))));
CREATE POLICY workout_log_delete ON workout_log FOR DELETE TO authenticated USING (player_id = (SELECT app.me()));

-- Leagues and matches: results and state changes are server only
GRANT SELECT ON division_player, standing, match, match_player TO authenticated;
CREATE POLICY division_player_read ON division_player FOR SELECT TO authenticated
  USING (player_id = (SELECT app.me()) OR app.in_division(division_id));
CREATE POLICY standing_read ON standing FOR SELECT TO authenticated USING (app.in_division(division_id));
CREATE POLICY match_read ON match FOR SELECT TO authenticated USING (app.in_match(id));
CREATE POLICY match_player_read ON match_player FOR SELECT TO authenticated USING (app.in_match(match_id));

GRANT INSERT (match_id, rater_id, ratee_id, score) ON honor_rating TO authenticated;
CREATE POLICY honor_rating_insert ON honor_rating FOR INSERT TO authenticated
  WITH CHECK (rater_id = (SELECT app.me()) AND app.can_rate(match_id, ratee_id));

-- Gauntlet
GRANT SELECT, INSERT, UPDATE, DELETE ON gauntlet_post, gauntlet_post_meet TO authenticated;
CREATE POLICY gauntlet_post_read ON gauntlet_post FOR SELECT TO authenticated
  USING (author_id = (SELECT app.me()) OR (status = 'open' AND app.can_discover(author_id))
         OR (app.responded(id) AND app.can_discover(author_id)));
CREATE POLICY gauntlet_post_insert ON gauntlet_post FOR INSERT TO authenticated
  WITH CHECK (author_id = (SELECT app.me()));
CREATE POLICY gauntlet_post_update ON gauntlet_post FOR UPDATE TO authenticated USING (author_id = (SELECT app.me()));
CREATE POLICY gauntlet_post_delete ON gauntlet_post FOR DELETE TO authenticated USING (author_id = (SELECT app.me()));
CREATE POLICY gauntlet_post_meet_read ON gauntlet_post_meet FOR SELECT TO authenticated
  USING (app.is_post_author(post_id) OR app.matched_on(post_id));
CREATE POLICY gauntlet_post_meet_insert ON gauntlet_post_meet FOR INSERT TO authenticated
  WITH CHECK (app.is_post_author(post_id));
CREATE POLICY gauntlet_post_meet_update ON gauntlet_post_meet FOR UPDATE TO authenticated USING (app.is_post_author(post_id));
CREATE POLICY gauntlet_post_meet_delete ON gauntlet_post_meet FOR DELETE TO authenticated USING (app.is_post_author(post_id));

GRANT SELECT, INSERT (post_id, player_id), UPDATE (status), DELETE ON gauntlet_response TO authenticated;
CREATE POLICY gauntlet_response_read ON gauntlet_response FOR SELECT TO authenticated
  USING (player_id = (SELECT app.me()) OR app.is_post_author(post_id));
CREATE POLICY gauntlet_response_insert ON gauntlet_response FOR INSERT TO authenticated
  WITH CHECK (player_id = (SELECT app.me()) AND app.can_respond(post_id));
CREATE POLICY gauntlet_response_update ON gauntlet_response FOR UPDATE TO authenticated USING (app.is_post_author(post_id));
CREATE POLICY gauntlet_response_delete ON gauntlet_response FOR DELETE TO authenticated USING (player_id = (SELECT app.me()));

-- Activity and feed
GRANT SELECT, INSERT, UPDATE, DELETE ON activity_session, activity_health, feed_post TO authenticated;
CREATE POLICY activity_session_read ON activity_session FOR SELECT TO authenticated
  USING (player_id = (SELECT app.me()) OR app.session_shared(id));
CREATE POLICY activity_session_insert ON activity_session FOR INSERT TO authenticated
  WITH CHECK (player_id = (SELECT app.me())
    AND (match_id IS NULL OR app.in_match(match_id))
    AND (booking_id IS NULL OR EXISTS (SELECT FROM booking b WHERE b.id = booking_id AND b.player_id = (SELECT app.me())))
    AND (drill_id IS NULL OR EXISTS (SELECT FROM drill d WHERE d.id = drill_id AND d.player_id = (SELECT app.me()))));
CREATE POLICY activity_session_update ON activity_session FOR UPDATE TO authenticated
  USING (player_id = (SELECT app.me()))
  WITH CHECK (player_id = (SELECT app.me())
    AND (match_id IS NULL OR app.in_match(match_id))
    AND (booking_id IS NULL OR EXISTS (SELECT FROM booking b WHERE b.id = booking_id AND b.player_id = (SELECT app.me())))
    AND (drill_id IS NULL OR EXISTS (SELECT FROM drill d WHERE d.id = drill_id AND d.player_id = (SELECT app.me()))));
CREATE POLICY activity_session_delete ON activity_session FOR DELETE TO authenticated USING (player_id = (SELECT app.me()));
CREATE POLICY activity_health_own ON activity_health TO authenticated
  USING (app.owns_session(session_id)) WITH CHECK (app.owns_session(session_id));

CREATE POLICY feed_post_read ON feed_post FOR SELECT TO authenticated
  USING (author_id = (SELECT app.me()) OR app.can_see_post(author_id, visibility));
CREATE POLICY feed_post_insert ON feed_post FOR INSERT TO authenticated
  WITH CHECK (author_id = (SELECT app.me()) AND (activity_session_id IS NULL OR app.owns_session(activity_session_id)));
CREATE POLICY feed_post_update ON feed_post FOR UPDATE TO authenticated
  USING (author_id = (SELECT app.me()))
  WITH CHECK (author_id = (SELECT app.me()) AND (activity_session_id IS NULL OR app.owns_session(activity_session_id)));
CREATE POLICY feed_post_delete ON feed_post FOR DELETE TO authenticated USING (author_id = (SELECT app.me()));

GRANT SELECT, INSERT (post_id, player_id), DELETE ON kudos TO authenticated;
CREATE POLICY kudos_read ON kudos FOR SELECT TO authenticated
  USING (player_id = (SELECT app.me()) OR (app.can_see_post_id(post_id) AND NOT app.blocked(player_id)));
CREATE POLICY kudos_insert ON kudos FOR INSERT TO authenticated
  WITH CHECK (player_id = (SELECT app.me()) AND app.can_see_post_id(post_id));
CREATE POLICY kudos_delete ON kudos FOR DELETE TO authenticated USING (player_id = (SELECT app.me()));

-- Follows are requests until the followee accepts.
GRANT SELECT, INSERT (follower_id, followee_id), UPDATE (status), DELETE ON follow TO authenticated;
CREATE POLICY follow_read ON follow FOR SELECT TO authenticated
  USING ((SELECT app.me()) IN (follower_id, followee_id));
CREATE POLICY follow_insert ON follow FOR INSERT TO authenticated
  WITH CHECK (follower_id = (SELECT app.me()) AND app.can_discover(followee_id));
CREATE POLICY follow_update ON follow FOR UPDATE TO authenticated USING (followee_id = (SELECT app.me()));
CREATE POLICY follow_delete ON follow FOR DELETE TO authenticated USING ((SELECT app.me()) IN (follower_id, followee_id));

GRANT SELECT, INSERT (challenge_id, player_id), DELETE ON challenge_participant TO authenticated;
CREATE POLICY challenge_participant_read ON challenge_participant FOR SELECT TO authenticated
  USING (player_id = (SELECT app.me()) OR app.on_leaderboard(player_id));
CREATE POLICY challenge_participant_insert ON challenge_participant FOR INSERT TO authenticated
  WITH CHECK (player_id = (SELECT app.me()));
CREATE POLICY challenge_participant_delete ON challenge_participant FOR DELETE TO authenticated
  USING (player_id = (SELECT app.me()));

GRANT SELECT ON court_leaderboard_entry TO authenticated;
CREATE POLICY court_leaderboard_entry_read ON court_leaderboard_entry FOR SELECT TO authenticated
  USING (player_id = (SELECT app.me()) OR app.on_leaderboard(player_id));

-- Safety, consent, connected apps. Guardian consent is recorded by the server only.
GRANT INSERT (reporter_id, target_type, target_id, reason) ON report TO authenticated;
CREATE POLICY report_insert ON report FOR INSERT TO authenticated WITH CHECK (reporter_id = (SELECT app.me()));
GRANT INSERT (user_id, kind, source), UPDATE (revoked_at) ON consent TO authenticated;
CREATE POLICY consent_insert ON consent FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT app.me()) AND kind <> 'guardian');
CREATE POLICY consent_revoke ON consent FOR UPDATE TO authenticated
  USING (user_id = (SELECT app.me()) AND kind <> 'guardian') WITH CHECK (revoked_at IS NOT NULL);
GRANT DELETE ON connected_app TO authenticated;
CREATE POLICY connected_app_delete ON connected_app FOR DELETE TO authenticated USING (user_id = (SELECT app.me()));
