import NextAuth from "next-auth";
import Resend from "next-auth/providers/resend";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { db } from "@/db";
import { accounts, sessions, users, verificationTokens } from "@/db/schema";

const resendKey = process.env.AUTH_RESEND_KEY;
if (resendKey && !process.env.AUTH_EMAIL_FROM) {
  throw new Error("AUTH_EMAIL_FROM must be set when AUTH_RESEND_KEY is set");
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers: [
    Resend({
      from: process.env.AUTH_EMAIL_FROM,
      // Without a Resend key (local dev only), print the sign-in link instead of emailing it.
      ...(resendKey
        ? {}
        : {
            sendVerificationRequest: async ({ identifier, url }) => {
              if (process.env.NODE_ENV === "production") {
                throw new Error("AUTH_RESEND_KEY is required in production");
              }
              console.log(`\n[dev] Sign-in link for ${identifier}:\n${url}\n`);
            },
          }),
    }),
  ],
  pages: { signIn: "/login", verifyRequest: "/login/check-email" },
});
