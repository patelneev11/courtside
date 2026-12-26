# @courtside/db

PostgreSQL schema, row-level security and pilot seed. Each migration is a pair of `migrations/NNNN_name.{up,down}.sql`.

```sh
DATABASE_URL=postgres://... npm run migrate:up -w @courtside/db
DATABASE_URL=postgres://... npm run migrate:down -w @courtside/db -- all   # or a count; default 1
DATABASE_URL=postgres://... npm run seed -w @courtside/db                  # fake data, never production
TEST_DATABASE_URL=postgres://<superuser>@... npm test -w @courtside/db     # skipped without it
```

Only Release runs migrations on production, after the founder approves.

## Access model

- The app server connects as the table owner, which bypasses RLS. It does all booking, payment, score, standing and rating writes.
- The `authenticated` role is limited by RLS and reads the user id from `request.jwt.claims ->> 'sub'`. `anon` gets nothing.
- Other players are visible through `player_cards()`, never through `player_profile`. Honor Scores only through `honor_score()`.
- Adults and minors cannot discover each other. A user with no birth date is not discoverable.

## Not yet covered

- `0001_baseline` mirrors `apps/web/drizzle`. A database already migrated by drizzle-kit cannot run it, and drizzle-kit cannot run on a database migrated from here, until the web app switches to these migrations.
- Location, health and minors' policies need Security & Privacy review.
