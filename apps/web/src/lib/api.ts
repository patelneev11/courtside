import "server-only";
import { and, eq, gt } from "drizzle-orm";
import type { ApiError, MeResponse } from "@courtside/shared";
import { auth } from "@/auth";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";

/** Auth.js's default session lifetime and refresh interval, so phone sessions behave like web ones. */
const DAY_MS = 24 * 60 * 60_000;
export const SESSION_MS = 30 * DAY_MS;

export function apiError(status: number, code: ApiError["error"]["code"], message: string) {
  return Response.json({ error: { code, message } } satisfies ApiError, { status });
}

/** The caller, from `Authorization: Bearer <session token>` or else the web session cookie. */
export async function apiUser(req: Request): Promise<MeResponse["user"] | null> {
  const columns = { id: users.id, email: users.email, name: users.name, image: users.image };
  const header = req.headers.get("authorization");
  if (header === null) {
    const id = (await auth())?.user?.id;
    if (!id) return null;
    const [user] = await db.select(columns).from(users).where(eq(users.id, id));
    return user ?? null;
  }

  const token = /^Bearer (\S+)$/i.exec(header)?.[1];
  if (!token) return null;
  const [row] = await db
    .select({ ...columns, expires: sessions.expires })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.sessionToken, token), gt(sessions.expires, new Date())));
  if (!row) return null;
  const { expires, ...user } = row;
  if (expires.getTime() < Date.now() + SESSION_MS - DAY_MS) {
    await db
      .update(sessions)
      .set({ expires: new Date(Date.now() + SESSION_MS) })
      .where(eq(sessions.sessionToken, token));
  }
  return user;
}
