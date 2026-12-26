import "server-only";
import { eq } from "drizzle-orm";
import { USER_ROLES, type UserRole } from "@courtside/shared";
import { db } from "@/db";
import { userRoles } from "@/db/schema";

export async function grantRole(userId: string, role: UserRole, tx: Pick<typeof db, "insert"> = db) {
  await tx.insert(userRoles).values({ userId, role }).onConflictDoNothing();
}

/** In USER_ROLES order. */
export async function rolesOf(userId: string): Promise<UserRole[]> {
  const rows = await db.select({ role: userRoles.role }).from(userRoles).where(eq(userRoles.userId, userId));
  return USER_ROLES.filter((role) => rows.some((r) => r.role === role));
}
