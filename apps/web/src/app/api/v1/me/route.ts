import type { MeResponse } from "@courtside/shared";
import { apiError, apiUser } from "@/lib/api";
import { rolesOf } from "@/lib/roles";

export async function GET(req: Request) {
  const user = await apiUser(req);
  if (!user) return apiError(401, "unauthorized", "Sign in first.");
  return Response.json({ user, roles: await rolesOf(user.id) } satisfies MeResponse, {
    headers: { "Cache-Control": "no-store" },
  });
}
