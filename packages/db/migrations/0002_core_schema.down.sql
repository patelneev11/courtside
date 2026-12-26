DROP TABLE
  connected_app, consent, report, block, payout, payment, coach_subscription,
  court_leaderboard_entry, challenge_participant, challenge, follow, kudos, feed_post,
  activity_health, activity_session, honor_rating, rating_history, player_rating, standing,
  match_player, match, gauntlet_response, gauntlet_post_meet, gauntlet_post,
  division_player, division, season, league, workout_log, ai_analysis, clip,
  class_enrollment, player_private, tournament, court_booking_share, court_booking,
  court_availability, court, club_admin;

DROP INDEX coach_class_coach_idx, availability_slot_coach_idx, booking_coach_idx,
  bag_racket_player_idx, drill_player_idx, workout_plan_player_idx;

ALTER TABLE player_profile DROP COLUMN city_id, DROP COLUMN ntrp;
ALTER TABLE coach_profile DROP COLUMN city_id;

DROP TABLE club, city;
-- Keep btree_gist if it was here before, or if something else now depends on it.
DO $$
BEGIN
  IF (SELECT obj_description(oid, 'pg_extension') FROM pg_extension WHERE extname = 'btree_gist') = 'installed by courtside' THEN
    DROP EXTENSION btree_gist;
  END IF;
EXCEPTION WHEN dependent_objects_still_exist THEN
  NULL;
END $$;
