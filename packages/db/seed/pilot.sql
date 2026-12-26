-- Fake pilot-city data (Chicago northwest suburbs) for development and QA. Not for production.
-- Every person, club, address, phone and Stripe id is made up. Dates are relative to the day it runs.
-- Sign in as <user id>@example.com, e.g. seed-player-01@example.com.

INSERT INTO city (id, name, state, timezone) VALUES
  ('c0000000-0000-4000-8000-000000000001', 'Chicago Northwest Suburbs', 'IL', 'America/Chicago');

INSERT INTO club (id, city_id, name, address, lat, lng, booking_system, booking_url) VALUES
  ('c1000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'Prairie Park District Tennis', '100 Sample Prairie Ln, Schaumburg, IL', 42.0334, -88.0834, 'manual', NULL),
  ('c1000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'Maple Grove Racquet Club', '200 Sample Maple Ave, Arlington Heights, IL', 42.0884, -87.9806, 'courtreserve', 'https://example.com/maple-grove'),
  ('c1000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'Northfield Indoor Tennis Center', '300 Sample Center Dr, Palatine, IL', 42.1103, -88.0340, 'playbypoint', 'https://example.com/northfield');

INSERT INTO court (id, club_id, name, surface, indoor, price_per_hour_cents)
SELECT md5(c.id::text || n)::uuid, c.id, 'Court ' || n,
  CASE WHEN c.booking_system = 'playbypoint' THEN 'indoor' WHEN c.booking_system = 'courtreserve' AND n = 3 THEN 'clay' ELSE 'hard' END,
  c.booking_system = 'playbypoint',
  CASE c.booking_system WHEN 'manual' THEN 1600 WHEN 'courtreserve' THEN 3000 ELSE 4400 END
FROM club c, generate_series(1, 3) n
WHERE c.id IN ('c1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000003');

-- Hourly slots, 8:00-20:00, for the next 14 days
INSERT INTO court_availability (club_id, court_id, starts_at, ends_at, price_cents)
SELECT c.club_id, c.id, t, t + interval '1 hour', c.price_per_hour_cents
FROM court c,
  LATERAL (SELECT ((current_date + d) + make_time(h, 0, 0)) AT TIME ZONE 'America/Chicago' AS t
           FROM generate_series(1, 14) d, generate_series(8, 19) h) s
WHERE c.club_id IN ('c1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000003');

-- Players 01-12 are adults, 13-14 are juniors. Coaches 01-02. One club admin.
INSERT INTO "user" (id, name, email, "emailVerified")
SELECT id, name, id || '@example.com', now() FROM (VALUES
  ('seed-player-01', 'Alex Rivera'), ('seed-player-02', 'Priya Shah'), ('seed-player-03', 'Marcus Lee'),
  ('seed-player-04', 'Dana Kowalski'), ('seed-player-05', 'Jordan Blake'), ('seed-player-06', 'Sofia Marino'),
  ('seed-player-07', 'Wes Okafor'), ('seed-player-08', 'Hannah Cho'), ('seed-player-09', 'Luis Ortega'),
  ('seed-player-10', 'Meg Sullivan'), ('seed-player-11', 'Ravi Menon'), ('seed-player-12', 'Claire Dubois'),
  ('seed-player-13', 'Junior Sam'), ('seed-player-14', 'Junior Ivy'),
  ('seed-coach-01', 'Coach Nina Petrov'), ('seed-coach-02', 'Coach Ben Adler'),
  ('seed-admin-01', 'Club Admin Pat')
) v(id, name);

INSERT INTO player_profile (user_id, display_name, city_id, utr, ntrp, dominant_hand, backhand, preferred_surface,
  home_location, lat, lng, radius_miles, timezone, tier, stripe_customer_id, stripe_subscription_id, subscription_status, trial_ends_at)
SELECT u.id, u.name, 'c0000000-0000-4000-8000-000000000001',
  CASE WHEN n % 3 = 0 THEN NULL ELSE 3 + (n % 7) * 0.5 END,
  (ARRAY[3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 4.0, 4.0, 4.0, 4.0, 4.5, 3.0, 3.0, 3.0])[n],
  CASE WHEN n % 5 = 0 THEN 'left' ELSE 'right' END,
  CASE WHEN n % 4 = 0 THEN 'one-handed' ELSE 'two-handed' END,
  (ARRAY['hard', 'clay', 'indoor'])[1 + n % 3],
  'Schaumburg, IL', 42.03 + n * 0.004, -88.08 + n * 0.005, 15, 'America/Chicago', t.tier,
  CASE WHEN t.tier <> 'qualis' THEN 'cus_seed_' || n END,
  CASE WHEN t.tier <> 'qualis' THEN 'sub_seed_' || n END,
  CASE WHEN n = 4 THEN 'trialing' WHEN t.tier <> 'qualis' THEN 'active' END,
  CASE WHEN n = 4 THEN now() + interval '20 days' END
FROM "user" u,
  LATERAL (SELECT right(u.id, 2)::int AS n) x,
  LATERAL (SELECT (ARRAY['grandSlam', 'qualis', 'masters'])[1 + (x.n - 1) % 3] AS tier) t
WHERE u.id LIKE 'seed-player-%';

INSERT INTO player_private (user_id, birth_date, injury_history, leaderboard_visible)
SELECT user_id,
  (current_date - CASE WHEN user_id IN ('seed-player-13', 'seed-player-14') THEN interval '15 years' ELSE interval '31 years' END)::date,
  CASE WHEN user_id = 'seed-player-02' THEN 'Tennis elbow, right arm (fake)' ELSE '' END,
  user_id IN ('seed-player-01', 'seed-player-02', 'seed-player-03')
FROM player_profile WHERE user_id LIKE 'seed-player-%';

-- Coaches, classes, lessons

INSERT INTO coach_profile (user_id, display_name, city, city_id, timezone, bio, playing_background, hourly_rate_cents, certifications, tier, stripe_account_id, lat, lng) VALUES
  ('seed-coach-01', 'Nina Petrov', 'Arlington Heights, IL', 'c0000000-0000-4000-8000-000000000001', 'America/Chicago', 'Adult clinics and stroke repair.', 'College varsity singles.', 9000, '[{"body":"USPTA","detail":"Elite Professional"}]', 'tourPro', 'acct_seed_coach01', 42.0884, -87.9806),
  ('seed-coach-02', 'Ben Adler', 'Schaumburg, IL', 'c0000000-0000-4000-8000-000000000001', 'America/Chicago', 'Junior and beginner-friendly coaching.', 'High school coach for 8 years.', 7000, '[{"body":"PTR","detail":"Certified Instructor"}]', 'starter', 'acct_seed_coach02', 42.0334, -88.0834);

INSERT INTO coach_subscription (coach_id, stripe_customer_id, stripe_subscription_id, status, current_period_end)
VALUES ('seed-coach-01', 'cus_seed_coach01', 'sub_seed_coach01', 'active', now() + interval '20 days');

INSERT INTO availability_slot (coach_id, day_of_week, start_time, end_time)
SELECT c, d, '15:00', '20:00' FROM unnest(ARRAY['seed-coach-01', 'seed-coach-02']) c, generate_series(1, 6) d;

INSERT INTO coach_class (id, coach_id, name, description, location, days_of_week, start_time, duration_minutes, starts_on, player_cap, price_per_session_cents, join_code) VALUES
  ('cc000000-0000-4000-8000-000000000001', 'seed-coach-01', '3.5 Doubles Clinic', 'Net play and positioning.', 'Maple Grove Racquet Club', '{2,4}', '18:00', 90, current_date - 14, 3, 3500, 'SEEDAB'),
  ('cc000000-0000-4000-8000-000000000002', 'seed-coach-02', 'Junior Fundamentals', 'Ages 13-17.', 'Prairie Park District Tennis', '{6}', '10:00', 60, current_date - 14, 8, 2500, 'SEEDCD');

INSERT INTO class_enrollment (class_id, player_id, status) VALUES
  ('cc000000-0000-4000-8000-000000000001', 'seed-player-01', 'enrolled'),
  ('cc000000-0000-4000-8000-000000000001', 'seed-player-02', 'enrolled'),
  ('cc000000-0000-4000-8000-000000000001', 'seed-player-06', 'enrolled'),
  ('cc000000-0000-4000-8000-000000000002', 'seed-player-13', 'enrolled'),
  ('cc000000-0000-4000-8000-000000000002', 'seed-player-14', 'enrolled'),
  ('cc000000-0000-4000-8000-000000000001', 'seed-player-12', 'waitlisted');

-- Amounts follow packages/shared quoteBooking
INSERT INTO booking (id, player_id, coach_id, kind, class_id, starts_at, duration_minutes, price_cents, player_fee_cents, stripe_fee_cents, total_cents, coach_commission_cents, status, stripe_checkout_session_id) VALUES
  ('b0000000-0000-4000-8000-000000000001', 'seed-player-01', 'seed-coach-01', 'lesson', NULL, date_trunc('hour', now()) + interval '2 days', 60, 9000, 0, 300, 9300, 0, 'paid', 'cs_test_seed_1'),
  ('b0000000-0000-4000-8000-000000000002', 'seed-player-02', 'seed-coach-02', 'lesson', NULL, date_trunc('hour', now()) + interval '3 days', 60, 7000, 560, 257, 7817, 700, 'paid', 'cs_test_seed_2'),
  ('b0000000-0000-4000-8000-000000000003', 'seed-player-06', 'seed-coach-01', 'class', 'cc000000-0000-4000-8000-000000000001', date_trunc('hour', now()) - interval '5 days', 90, 3500, 53, 137, 3690, 0, 'paid', 'cs_test_seed_3');

INSERT INTO payment (payer_id, booking_id, amount_cents, platform_fee_cents, status, stripe_payment_intent_id)
SELECT player_id, id, total_cents, player_fee_cents + coach_commission_cents, 'succeeded', 'pi_test_seed_booking_' || right(id::text, 1)
FROM booking WHERE id::text LIKE 'b0000000-0000-4000-8000-%';

INSERT INTO payout (coach_id, amount_cents, status, stripe_payout_id, arrival_date) VALUES
  ('seed-coach-01', 12500, 'paid', 'po_test_seed_1', current_date - 2),
  ('seed-coach-02', 6300, 'pending', 'po_test_seed_2', current_date + 2);

-- Court booking with a split payment
INSERT INTO club_admin (club_id, user_id) VALUES ('c1000000-0000-4000-8000-000000000001', 'seed-admin-01');

INSERT INTO court_booking (id, court_id, booked_by, starts_at, ends_at, price_cents, player_fee_cents, stripe_fee_cents, total_cents, status)
SELECT 'cb000000-0000-4000-8000-000000000001', court_id, 'seed-player-01', starts_at, ends_at, 1600, 0, 79, 1679, 'paid'
FROM court_availability WHERE club_id = 'c1000000-0000-4000-8000-000000000001'
ORDER BY starts_at, court_id LIMIT 1;
UPDATE court_availability a SET status = 'booked' FROM court_booking b
WHERE b.id = 'cb000000-0000-4000-8000-000000000001' AND a.court_id = b.court_id AND a.starts_at = b.starts_at;

INSERT INTO court_booking_share (id, court_booking_id, player_id, amount_cents, status) VALUES
  ('c5000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001', 'seed-player-02', 840, 'paid');
INSERT INTO payment (payer_id, court_booking_id, amount_cents, status, stripe_payment_intent_id) VALUES
  ('seed-player-01', 'cb000000-0000-4000-8000-000000000001', 839, 'succeeded', 'pi_test_seed_court_1');
INSERT INTO payment (payer_id, court_booking_share_id, amount_cents, status, stripe_payment_intent_id) VALUES
  ('seed-player-02', 'c5000000-0000-4000-8000-000000000001', 840, 'succeeded', 'pi_test_seed_court_2');

INSERT INTO tournament (city_id, club_id, source, name, starts_on, ends_on, registration_deadline, external_url) VALUES
  ('c0000000-0000-4000-8000-000000000001', NULL, 'usta', 'Sample USTA Adult Open', current_date + 30, current_date + 32, current_date + 20, 'https://playtennis.usta.com/'),
  ('c0000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000002', 'club', 'Maple Grove Club Championship', current_date + 45, current_date + 46, current_date + 35, NULL);

-- Leagues: one active season, one completed season with its final

INSERT INTO league (id, city_id, name) VALUES
  ('1e000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'Northwest Suburbs Flex League');
INSERT INTO season (id, league_id, name, starts_on, weeks, entry_fee_cents, status) VALUES
  ('5e000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000001', 'Current season', current_date - 14, 8, 2500, 'active'),
  ('5e000000-0000-4000-8000-000000000002', '1e000000-0000-4000-8000-000000000001', 'Last season', current_date - 100, 6, 2500, 'complete');
INSERT INTO division (id, season_id, name, level, format, junior) VALUES
  ('d1000000-0000-4000-8000-000000000001', '5e000000-0000-4000-8000-000000000001', '3.5 Singles', 3.5, 'singles', false),
  ('d1000000-0000-4000-8000-000000000002', '5e000000-0000-4000-8000-000000000001', '4.0 Doubles', 4.0, 'doubles', false),
  ('d1000000-0000-4000-8000-000000000003', '5e000000-0000-4000-8000-000000000001', 'Junior 3.0 Singles', 3.0, 'singles', true),
  ('d1000000-0000-4000-8000-000000000004', '5e000000-0000-4000-8000-000000000002', '3.5 Singles', 3.5, 'singles', false);

INSERT INTO division_player (division_id, player_id)
SELECT ('d1000000-0000-4000-8000-00000000000' || d)::uuid, 'seed-player-' || lpad(n::text, 2, '0')
FROM (VALUES (1, 1, 6), (2, 7, 10), (3, 13, 14), (4, 1, 4)) v(d, lo, hi), generate_series(lo, hi) n;

INSERT INTO payment (payer_id, season_id, amount_cents, status, stripe_payment_intent_id)
SELECT dp.player_id, d.season_id, 2500, 'succeeded', 'pi_test_seed_league_' || right(dp.player_id, 2)
FROM division_player dp JOIN division d ON d.id = dp.division_id
WHERE d.season_id = '5e000000-0000-4000-8000-000000000001';

-- score is [[side 1 games, side 2 games], ...], one pair per set
CREATE TEMP TABLE seed_match (n int, division int, week int, status text, score jsonb, winner int, side1 int[], side2 int[]) ON COMMIT DROP;
INSERT INTO seed_match VALUES
  (1, 1, 1, 'confirmed', '[[6,4],[6,3]]', 1, '{1}', '{2}'),
  (2, 1, 1, 'confirmed', '[[4,6],[5,7]]', 2, '{3}', '{4}'),
  (3, 1, 1, 'confirmed', '[[6,2],[3,6],[7,5]]', 1, '{5}', '{6}'),
  (4, 1, 2, 'confirmed', '[[6,1],[6,4]]', 1, '{1}', '{3}'),
  (5, 1, 2, 'reported', '[[6,4],[6,4]]', 1, '{2}', '{5}'),
  (6, 1, 2, 'disputed', '[[7,6],[7,6]]', 1, '{4}', '{6}'),
  (7, 1, 3, 'scheduled', NULL, NULL, '{1}', '{4}'),
  (8, 1, 3, 'scheduled', NULL, NULL, '{2}', '{6}'),
  (9, 1, 3, 'forfeit', NULL, 1, '{3}', '{5}'),
  (10, 2, 1, 'confirmed', '[[6,3],[6,4]]', 1, '{7,8}', '{9,10}'),
  (11, 2, 2, 'confirmed', '[[4,6],[6,4],[6,7]]', 2, '{7,9}', '{8,10}'),
  (12, 3, 1, 'confirmed', '[[6,4],[6,4]]', 1, '{13}', '{14}'),
  (13, 4, NULL, 'confirmed', '[[6,4],[7,5]]', 1, '{1}', '{4}');

INSERT INTO match (id, division_id, week_number, playoff_round, bracket_slot, club_id, scheduled_at, status, score, winner_side,
  reported_by, reported_at, confirmed_by, confirmed_at)
SELECT md5('match' || n)::uuid, ('d1000000-0000-4000-8000-00000000000' || division)::uuid, week,
  CASE WHEN n = 13 THEN 1 END, CASE WHEN n = 13 THEN 1 END,
  'c1000000-0000-4000-8000-000000000001',
  CASE WHEN n = 13 THEN now() - interval '60 days' ELSE date_trunc('hour', now()) + (week - 3) * interval '7 days' + interval '2 days' END,
  status, score, winner,
  CASE WHEN status IN ('confirmed', 'reported', 'disputed') THEN 'seed-player-' || lpad(side1[1]::text, 2, '0') END,
  CASE WHEN status IN ('confirmed', 'reported', 'disputed') THEN now() - interval '1 day' END,
  CASE WHEN status = 'confirmed' THEN 'seed-player-' || lpad(side2[1]::text, 2, '0') END,
  CASE WHEN status = 'confirmed' THEN now() END
FROM seed_match;

INSERT INTO match_player (match_id, player_id, side)
SELECT md5('match' || m.n)::uuid, 'seed-player-' || lpad(p::text, 2, '0'), s.side
FROM seed_match m, LATERAL (VALUES (1, m.side1), (2, m.side2)) s(side, players), unnest(s.players) p;

-- One point per win: a placeholder until the Competition Engineer sets the points rule
INSERT INTO standing (division_id, player_id, points, wins, losses, sets_won, sets_lost, games_won, games_lost)
SELECT dp.division_id, dp.player_id,
  count(*) FILTER (WHERE r.won), count(*) FILTER (WHERE r.won), count(*) FILTER (WHERE NOT r.won),
  coalesce(sum(r.sets_won), 0), coalesce(sum(r.sets_lost), 0), coalesce(sum(r.games_won), 0), coalesce(sum(r.games_lost), 0)
FROM division_player dp
LEFT JOIN LATERAL (
  SELECT mp.side = m.winner_side AS won, s.*
  FROM match m JOIN match_player mp ON mp.match_id = m.id AND mp.player_id = dp.player_id,
  LATERAL (
    SELECT count(*) FILTER (WHERE mine > theirs) AS sets_won, count(*) FILTER (WHERE mine < theirs) AS sets_lost,
      sum(mine) AS games_won, sum(theirs) AS games_lost
    FROM jsonb_array_elements(coalesce(m.score, '[]')) e,
    LATERAL (SELECT (e ->> (mp.side - 1))::int AS mine, (e ->> (2 - mp.side))::int AS theirs) g
  ) s
  WHERE m.division_id = dp.division_id AND m.status IN ('confirmed', 'forfeit')
) r ON true
WHERE dp.division_id::text LIKE 'd1000000-0000-4000-8000-%'
GROUP BY dp.division_id, dp.player_id;

INSERT INTO player_rating (player_id, format, rating, confidence)
SELECT user_id, f, 1000 + ntrp * 100 + right(user_id, 2)::int * 3, 0.5
FROM player_profile, unnest(ARRAY['singles', 'doubles']) f
WHERE user_id LIKE 'seed-player-%';

INSERT INTO rating_history (player_id, match_id, format, rating_before, rating_after)
SELECT r.player_id, m.id, r.format, r.rating - CASE WHEN mp.side = m.winner_side THEN 12 ELSE -12 END, r.rating
FROM match m JOIN match_player mp ON mp.match_id = m.id JOIN division d ON d.id = m.division_id
JOIN player_rating r ON r.player_id = mp.player_id AND r.format = d.format
WHERE m.status = 'confirmed' AND m.id IN (SELECT md5('match' || n)::uuid FROM seed_match);

-- Player 07 gets six Honor Score ratings (visible); everyone else stays under five.
INSERT INTO honor_rating (match_id, rater_id, ratee_id, score)
SELECT md5('match' || n)::uuid, 'seed-player-' || lpad(r::text, 2, '0'), 'seed-player-07', CASE WHEN r = 9 THEN 4 ELSE 5 END
FROM (VALUES (10, 8), (10, 9), (10, 10), (11, 9), (11, 8), (11, 10)) v(n, r);
INSERT INTO honor_rating (match_id, rater_id, ratee_id, score) VALUES
  (md5('match1')::uuid, 'seed-player-02', 'seed-player-01', 5);

-- The Gauntlet

INSERT INTO gauntlet_post (id, author_id, city_id, kind, level_min, level_max, starts_at, note, status)
SELECT ('90000000-0000-4000-8000-00000000000' || n)::uuid, author, 'c0000000-0000-4000-8000-000000000001', kind, lo, hi,
  date_trunc('hour', now()) + n * interval '1 day', note, status
FROM (VALUES
  (1, 'seed-player-11', 'rated', 4.0, 4.5, 'Best of three.', 'open'),
  (2, 'seed-player-12', 'casual', 3.0, 3.5, 'Easy rally and a set.', 'open'),
  (3, 'seed-player-05', 'hitting', 3.5, 4.0, 'Serve practice.', 'open'),
  (4, 'seed-player-03', 'sub', 3.5, 3.5, 'Need a sub this week.', 'matched'),
  (5, 'seed-player-13', 'casual', 2.5, 3.5, 'Junior hit.', 'open')
) v(n, author, kind, lo, hi, note, status);
INSERT INTO gauntlet_post_meet (post_id, club_id) SELECT id, 'c1000000-0000-4000-8000-000000000001' FROM gauntlet_post
WHERE id::text LIKE '90000000-0000-4000-8000-%';
INSERT INTO gauntlet_response (post_id, player_id, status) VALUES
  ('90000000-0000-4000-8000-000000000001', 'seed-player-07', 'pending'),
  ('90000000-0000-4000-8000-000000000004', 'seed-player-04', 'accepted');

-- Clips, analyses, training

INSERT INTO clip (id, player_id, stream_uid, title, duration_seconds) VALUES
  ('c9000000-0000-4000-8000-000000000001', 'seed-player-01', 'seed-stream-1', 'Forehand practice', 24),
  ('c9000000-0000-4000-8000-000000000002', 'seed-player-02', 'seed-stream-2', 'Second serve', 18);
INSERT INTO ai_analysis (player_id, clip_id, kind, status, playstyle, result) VALUES
  ('seed-player-01', 'c9000000-0000-4000-8000-000000000001', 'clip', 'done', NULL, '{"summary":"Contact point is late on wide balls."}'),
  ('seed-player-01', NULL, 'playstyle', 'done', 'aggressive_baseliner', '{"summary":"Attacks from the baseline."}'),
  ('seed-player-02', 'c9000000-0000-4000-8000-000000000002', 'clip', 'queued', NULL, NULL);
INSERT INTO ai_usage (player_id, kind) VALUES ('seed-player-02', 'chat'), ('seed-player-02', 'drill'), ('seed-player-02', 'workout');
INSERT INTO ai_message (player_id, role, content) VALUES
  ('seed-player-01', 'user', 'How do I fix a late forehand?'),
  ('seed-player-01', 'assistant', 'Turn your shoulders as soon as the ball leaves their racket.');

INSERT INTO drill (id, player_id, title, focus, content) VALUES
  ('d5000000-0000-4000-8000-000000000001', 'seed-player-01', 'Early preparation', 'Late forehand',
   '{"summary":"Feed wide forehands.","durationMinutes":20,"steps":["Split step","Turn early","Hit crosscourt"],"coachingCues":["Turn first"],"players":[{"label":"You","x":0.5,"y":0.95}],"ballPath":[{"x":0.3,"y":0.05},{"x":0.8,"y":0.8}]}');
INSERT INTO workout_plan (id, player_id, days, starts_on, equipment, plan) VALUES
  ('d6000000-0000-4000-8000-000000000001', 'seed-player-01', 3, current_date - 2, 'Dumbbells and a jump rope',
   '[{"day":1,"title":"Footwork","exercises":[{"name":"Spider drill","prescription":"5 rounds","notes":""}]},{"day":2,"title":"Strength","exercises":[{"name":"Goblet squat","prescription":"3x10","notes":""}]},{"day":3,"title":"Conditioning","exercises":[{"name":"Jump rope","prescription":"10 minutes","notes":""}]}]');
INSERT INTO workout_log (player_id, plan_id, performed_on, notes) VALUES
  ('seed-player-01', 'd6000000-0000-4000-8000-000000000001', current_date - 1, 'Felt good.');
INSERT INTO bag_racket (player_id, racket, strings, mains_lbs, crosses_lbs, strung_on) VALUES
  ('seed-player-01', 'Sample Pro 100', 'Sample Poly 17', 52, 50, current_date - 40);

-- Activity, feed, challenges, leaderboards

INSERT INTO activity_session (id, player_id, kind, started_at, duration_minutes, source, club_id, match_id)
SELECT ('a5000000-0000-4000-8000-00000000000' || n)::uuid, player, kind, now() - n * interval '1 day', 75, source,
  'c1000000-0000-4000-8000-000000000001', match
FROM (VALUES
  (1, 'seed-player-01', 'match', 'manual', md5('match4')::uuid),
  (2, 'seed-player-01', 'practice', 'apple_health', NULL),
  (3, 'seed-player-02', 'drill', 'manual', NULL),
  (4, 'seed-player-03', 'fitness', 'health_connect', NULL),
  (5, 'seed-player-13', 'lesson', 'manual', NULL)
) v(n, player, kind, source, match);
INSERT INTO activity_health (session_id, avg_heart_rate, max_heart_rate, calories) VALUES
  ('a5000000-0000-4000-8000-000000000002', 138, 171, 520),
  ('a5000000-0000-4000-8000-000000000004', 129, 160, 410);

INSERT INTO follow (follower_id, followee_id, status) VALUES
  ('seed-player-02', 'seed-player-01', 'accepted'),
  ('seed-player-01', 'seed-player-02', 'accepted'),
  ('seed-player-05', 'seed-player-01', 'pending'),
  ('seed-player-14', 'seed-player-13', 'accepted');
INSERT INTO feed_post (id, author_id, activity_session_id, body, visibility) VALUES
  ('f0000000-0000-4000-8000-000000000001', 'seed-player-01', 'a5000000-0000-4000-8000-000000000001', 'Good win today.', 'followers'),
  ('f0000000-0000-4000-8000-000000000002', 'seed-player-01', 'a5000000-0000-4000-8000-000000000002', 'Private notes.', 'private'),
  ('f0000000-0000-4000-8000-000000000003', 'seed-player-02', 'a5000000-0000-4000-8000-000000000003', 'Serve drills.', 'public'),
  ('f0000000-0000-4000-8000-000000000004', 'seed-player-13', 'a5000000-0000-4000-8000-000000000005', 'Great lesson!', 'followers');
INSERT INTO kudos (post_id, player_id) VALUES ('f0000000-0000-4000-8000-000000000001', 'seed-player-02');

INSERT INTO challenge (id, city_id, title, metric, target, starts_on, ends_on) VALUES
  ('c4000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'Play 8 times this month', 'sessions', 8,
   date_trunc('month', current_date)::date, (date_trunc('month', current_date) + interval '1 month - 1 day')::date);
INSERT INTO challenge_participant (challenge_id, player_id, progress)
SELECT 'c4000000-0000-4000-8000-000000000001', 'seed-player-0' || n, n FROM generate_series(1, 4) n;
INSERT INTO court_leaderboard_entry (club_id, period_start, player_id, session_count)
SELECT 'c1000000-0000-4000-8000-000000000001', date_trunc('month', current_date)::date, 'seed-player-0' || n, 10 - n
FROM generate_series(1, 4) n;

-- Safety, consent, connected apps

INSERT INTO block (blocker_id, blocked_id) VALUES ('seed-player-09', 'seed-player-11');
INSERT INTO report (reporter_id, target_type, target_id, reason) VALUES
  ('seed-player-09', 'profile', 'seed-player-11', 'Repeated no-shows (fake).');
INSERT INTO consent (user_id, kind, source) VALUES
  ('seed-player-01', 'health', 'seed'), ('seed-player-01', 'location', 'seed'), ('seed-player-03', 'health', 'seed');
INSERT INTO connected_app (user_id, provider) VALUES
  ('seed-player-01', 'apple_health'), ('seed-player-03', 'health_connect');
