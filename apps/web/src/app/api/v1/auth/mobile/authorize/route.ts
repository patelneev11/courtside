import { mobileAuthorizeSchema } from "@courtside/shared";
import { auth } from "@/auth";
import { apiError } from "@/lib/api";
import { createMobileCode } from "@/lib/mobile-auth";
import { appOrigin } from "@/lib/origin";

const redirect = (location: string) => new Response(null, { status: 303, headers: { Location: location } });

/** The "Continue" button on /mobile/authorize. */
export async function POST(req: Request) {
  // Only our own page may approve: otherwise any app or site could mint a session for a signed-in browser.
  if (req.headers.get("origin") !== appOrigin()) return apiError(403, "forbidden", "Cross-site request.");

  const form = await req.formData().catch(() => new FormData());
  const parsed = mobileAuthorizeSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return apiError(400, "invalid_request", "Open sign-in from the Courtside app again.");

  const userId = (await auth())?.user?.id;
  if (!userId) {
    const next = `/mobile/authorize?${new URLSearchParams(parsed.data)}`;
    return redirect(`/login?next=${encodeURIComponent(next)}`);
  }
  const { redirect_uri, code_challenge, state } = parsed.data;
  const code = await createMobileCode(userId, code_challenge);
  return redirect(`${redirect_uri}?${new URLSearchParams({ code, state })}`);
}
