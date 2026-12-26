export interface AuthUser {
  id?: string;
  email: string;
  name?: string | null;
  image?: string | null;
}

export interface AuthSession {
  user: AuthUser;
  expires: string;
}

export interface CompleteSignInResult {
  session: AuthSession;
  sessionCookie: string | null;
}

const AUTH_ERRORS: Record<string, string> = {
  OAuthAccountNotLinked: "That email already signed in another way. Use the email link instead.",
  AccessDenied: "Sign-in was denied. Please try again.",
  Configuration: "Sign-in isn't set up correctly on the server.",
  Verification: "That sign-in link has expired or was already used. Request a new one.",
  EmailSignin: "We couldn't send the sign-in email. Please try again.",
};

const CSRF_COOKIE_RE = /(?:__Host-)?authjs\.csrf-token=[^;,\s]+/;
const SESSION_COOKIE_RE = /(?:__Secure-)?authjs\.session-token=[^;,\s]+/;

export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  const base = configured && configured.length > 0 ? configured : "http://localhost:3000";
  return base.replace(/\/+$/, "");
}

export function extractCookie(headers: Headers, pattern: RegExp): string | null {
  const headerList: string[] = [];
  const withGetSetCookie = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof withGetSetCookie.getSetCookie === "function") {
    headerList.push(...withGetSetCookie.getSetCookie());
  }
  const combined = headers.get("set-cookie");
  if (combined) {
    headerList.push(combined);
  }
  for (const entry of headerList) {
    const match = entry.match(pattern);
    if (match) return match[0];
  }
  return null;
}

export function parseSignInLink(rawInput: string): { token: string; email: string } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    const token = url.searchParams.get("token")?.trim();
    const email = url.searchParams.get("email")?.trim();
    if (!token || !email) return null;
    return { token, email };
  } catch {
    return null;
  }
}

export function formatAuthError(code: string | null | undefined): string {
  if (!code) return "Sign-in failed. Please try again.";
  return AUTH_ERRORS[code] ?? `Sign-in failed (${code}).`;
}

function readErrorFromUrl(urlString: string | null | undefined): string | null {
  if (!urlString) return null;
  try {
    const parsed = new URL(urlString, "http://localhost");
    return parsed.searchParams.get("error");
  } catch {
    return null;
  }
}

async function fetchCsrf(
  baseUrl: string,
  fetchImpl: typeof fetch,
  extraCookie?: string | null,
): Promise<{ csrfToken: string; csrfCookie: string | null }> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (extraCookie) headers.Cookie = extraCookie;

  const res = await fetchImpl(`${baseUrl}/api/auth/csrf`, {
    method: "GET",
    headers,
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error("Could not reach the Courtside server. Check your connection and API URL.");
  }
  const data = (await res.json()) as { csrfToken?: string };
  if (!data.csrfToken) {
    throw new Error(AUTH_ERRORS.Configuration);
  }
  return {
    csrfToken: data.csrfToken,
    csrfCookie: extractCookie(res.headers, CSRF_COOKIE_RE),
  };
}

/**
 * Starts passwordless sign-up / sign-in via Auth.js Resend provider.
 * New emails create a user automatically when the sign-in link is verified.
 */
export async function requestEmailSignIn(
  email: string,
  baseUrl = getApiBaseUrl(),
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes("@")) {
    throw new Error("Enter a valid email address.");
  }

  const { csrfToken, csrfCookie } = await fetchCsrf(baseUrl, fetchImpl);
  const body = new URLSearchParams({
    csrfToken,
    email: normalizedEmail,
    callbackUrl: `${baseUrl}/home`,
  });

  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    "X-Auth-Return-Redirect": "1",
    Accept: "application/json",
  };
  if (csrfCookie) headers.Cookie = csrfCookie;

  const res = await fetchImpl(`${baseUrl}/api/auth/signin/resend`, {
    method: "POST",
    headers,
    body: body.toString(),
    credentials: "include",
  });

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const payload = (await res.json()) as { url?: string };
    const errCode = readErrorFromUrl(payload.url);
    if (errCode) throw new Error(formatAuthError(errCode));
  } else {
    const errCode = readErrorFromUrl(res.url) ?? readErrorFromUrl(res.headers.get("location"));
    if (errCode) throw new Error(formatAuthError(errCode));
  }

  if (!res.ok && res.status !== 302) {
    throw new Error(AUTH_ERRORS.EmailSignin);
  }
}

/**
 * Completes sign-up / sign-in using a sign-in link (or deep link) from the Courtside backend.
 */
export async function completeEmailSignIn(
  rawLink: string,
  baseUrl = getApiBaseUrl(),
  fetchImpl: typeof fetch = fetch,
): Promise<CompleteSignInResult> {
  const parsed = parseSignInLink(rawLink);
  if (!parsed) {
    throw new Error("Paste the full sign-in link from your email or server log.");
  }

  const callbackTarget = `${baseUrl}/api/auth/session`;
  const verifyUrl =
    `${baseUrl}/api/auth/callback/resend` +
    `?token=${encodeURIComponent(parsed.token)}` +
    `&email=${encodeURIComponent(parsed.email)}` +
    `&callbackUrl=${encodeURIComponent(callbackTarget)}`;

  const res = await fetchImpl(verifyUrl, {
    method: "GET",
    headers: { Accept: "application/json" },
    credentials: "include",
    redirect: "manual",
  });

  const sessionCookie = extractCookie(res.headers, SESSION_COOKIE_RE);
  const locationError = readErrorFromUrl(res.headers.get("location")) ?? readErrorFromUrl(res.url);
  if (locationError) {
    throw new Error(formatAuthError(locationError));
  }

  // If the runtime followed redirects (common on React Native), the response may already be /api/auth/session JSON.
  const contentType = res.headers.get("content-type") ?? "";
  if (res.ok && contentType.includes("application/json")) {
    const maybeSession = (await res.json()) as AuthSession | null;
    if (maybeSession?.user?.email) {
      return { session: maybeSession, sessionCookie };
    }
  }

  // Otherwise fetch /api/auth/session explicitly with the captured cookie (or native cookie jar).
  const session = await getSession(baseUrl, sessionCookie, fetchImpl);
  if (!session) {
    throw new Error(AUTH_ERRORS.Verification);
  }
  return { session, sessionCookie };
}

export async function getSession(
  baseUrl = getApiBaseUrl(),
  sessionCookie?: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<AuthSession | null> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (sessionCookie) headers.Cookie = sessionCookie;

  const res = await fetchImpl(`${baseUrl}/api/auth/session`, {
    method: "GET",
    headers,
    credentials: "include",
  });
  if (!res.ok) return null;

  const data = (await res.json()) as AuthSession | null;
  if (!data?.user?.email) return null;
  return data;
}

export async function signOutSession(
  baseUrl = getApiBaseUrl(),
  sessionCookie?: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const { csrfToken, csrfCookie } = await fetchCsrf(baseUrl, fetchImpl, sessionCookie);
  const cookies = [csrfCookie, sessionCookie].filter(Boolean).join("; ");
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    "X-Auth-Return-Redirect": "1",
    Accept: "application/json",
  };
  if (cookies) headers.Cookie = cookies;

  const body = new URLSearchParams({
    csrfToken,
    callbackUrl: `${baseUrl}/login`,
  });

  const res = await fetchImpl(`${baseUrl}/api/auth/signout`, {
    method: "POST",
    headers,
    body: body.toString(),
    credentials: "include",
  });
  if (!res.ok && res.status !== 302) {
    throw new Error("Could not sign out. Check your connection and try again.");
  }
}
