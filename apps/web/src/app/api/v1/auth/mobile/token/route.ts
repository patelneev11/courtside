import { mobileTokenRequestSchema, type MobileTokenResponse } from "@courtside/shared";
import { apiError } from "@/lib/api";
import { redeemMobileCode } from "@/lib/mobile-auth";

export async function POST(req: Request) {
  const parsed = mobileTokenRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "invalid_request", "Send JSON with code and codeVerifier.");

  const session = await redeemMobileCode(parsed.data.code, parsed.data.codeVerifier);
  if (!session) return apiError(400, "invalid_grant", "That sign-in code is invalid or expired. Sign in again.");
  return Response.json(session satisfies MobileTokenResponse, { headers: { "Cache-Control": "no-store" } });
}
