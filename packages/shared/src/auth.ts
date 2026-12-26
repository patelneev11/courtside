import { z } from "zod";

export const USER_ROLES = ["player", "coach", "club_admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Where the API sends the phone app back to after sign-in. */
export const MOBILE_REDIRECT_URI = "courtside://auth";

/** GET /api/v1/me */
export const meResponseSchema = z.object({
  user: z.object({
    id: z.string(),
    email: z.string().nullable(),
    name: z.string().nullable(),
    image: z.string().nullable(),
  }),
  roles: z.array(z.enum(USER_ROLES)),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

/** /mobile/authorize: the app's PKCE request (RFC 7636, S256 only). */
export const mobileAuthorizeSchema = z.object({
  redirect_uri: z.literal(MOBILE_REDIRECT_URI),
  code_challenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  code_challenge_method: z.literal("S256"),
  state: z.string().min(1).max(200),
});
export type MobileAuthorizeRequest = z.infer<typeof mobileAuthorizeSchema>;

/** POST /api/v1/auth/mobile/token */
export const mobileTokenRequestSchema = z.object({
  code: z.string().min(1).max(200),
  codeVerifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/),
});
export type MobileTokenRequest = z.infer<typeof mobileTokenRequestSchema>;

export const mobileTokenResponseSchema = z.object({ token: z.string(), expiresAt: z.iso.datetime() });
export type MobileTokenResponse = z.infer<typeof mobileTokenResponseSchema>;

export interface ApiError {
  error: { code: "unauthorized" | "forbidden" | "invalid_request" | "invalid_grant"; message: string };
}
