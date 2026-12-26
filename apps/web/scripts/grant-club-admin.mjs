// Gives an existing user the club_admin role. There is deliberately no API or screen for this.
//   npm run db:grant-club-admin -w @courtside/web -- person@example.com
// Uses DATABASE_URL, from the environment or apps/web/.env.local.
import postgres from "postgres";

if (!process.env.DATABASE_URL) process.loadEnvFile(new URL("../.env.local", import.meta.url));
const email = process.argv[2];
const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1 });
try {
  const [user] = await sql`select id from "user" where email = ${email ?? ""}`;
  if (!user) throw new Error(`No user with email ${email}. They need to sign up first.`);
  await sql`insert into user_role (user_id, role) values (${user.id}, 'club_admin') on conflict do nothing`;
  console.log(`${email} is now a club admin.`);
} finally {
  await sql.end();
}
