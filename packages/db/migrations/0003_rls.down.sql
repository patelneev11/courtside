DO $$
DECLARE
  t text;
  p text;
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
    FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p, t);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
  END LOOP;
END $$;

DROP FUNCTION public.player_cards(), public.honor_score(text);
-- Also drops the triggers that use its functions. The anon and authenticated roles are cluster-wide and stay.
DROP SCHEMA app CASCADE;
