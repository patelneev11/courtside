import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, like } from "drizzle-orm";
import { db } from "@/db";
import { sessions, verificationTokens } from "@/db/schema";
import { SESSION_MS } from "@/lib/api";

const CODE_MS = 2 * 60_000;
const PREFIX = "mobile:";

const sha256 = (s: string) => createHash("sha256").update(s).digest("base64url");

// Codes live in Auth.js's verification_token table. The stored hash covers the PKCE challenge too,
// so a code is only found (and used up) by whoever holds the verifier.
const codeHash = (code: string, challenge: string) => sha256(`${code}.${challenge}`);

/** A one-time code the phone app can trade, with its verifier, for a session. */
export async function createMobileCode(userId: string, codeChallenge: string) {
  const code = randomBytes(32).toString("base64url");
  await db.insert(verificationTokens).values({
    identifier: PREFIX + userId,
    token: codeHash(code, codeChallenge),
    expires: new Date(Date.now() + CODE_MS),
  });
  return code;
}

/** Null if the code is unknown, used, expired or the verifier doesn't match. */
export async function redeemMobileCode(code: string, codeVerifier: string) {
  const [used] = await db
    .delete(verificationTokens)
    .where(
      and(
        eq(verificationTokens.token, codeHash(code, sha256(codeVerifier))),
        like(verificationTokens.identifier, `${PREFIX}%`),
        gt(verificationTokens.expires, new Date()),
      ),
    )
    .returning({ identifier: verificationTokens.identifier });
  if (!used) return null;

  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_MS);
  await db.insert(sessions).values({ sessionToken: token, userId: used.identifier.slice(PREFIX.length), expires });
  return { token, expiresAt: expires.toISOString() };
}
