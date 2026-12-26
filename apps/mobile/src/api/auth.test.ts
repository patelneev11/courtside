import { describe, expect, it } from "vitest";
import {
  completeEmailSignIn,
  extractCookie,
  formatAuthError,
  getSession,
  parseSignInLink,
  requestEmailSignIn,
  signOutSession,
} from "./auth";

describe("parseSignInLink", () => {
  it("parses an Auth.js resend callback URL", () => {
    const parsed = parseSignInLink(
      "http://localhost:3000/api/auth/callback/resend?callbackUrl=http%3A%2F%2Flocalhost%3A3000%2Fhome&token=abc123&email=player%40example.com",
    );
    expect(parsed).toEqual({ token: "abc123", email: "player@example.com" });
  });

  it("parses a courtside:// deep link", () => {
    const parsed = parseSignInLink(
      "courtside://auth/callback?token=xyz789&email=player%40example.com",
    );
    expect(parsed).toEqual({ token: "xyz789", email: "player@example.com" });
  });

  it("returns null for invalid or incomplete links", () => {
    expect(parseSignInLink("")).toBeNull();
    expect(parseSignInLink("not a url")).toBeNull();
    expect(parseSignInLink("http://localhost:3000/api/auth/callback/resend?token=only")).toBeNull();
  });
});

describe("extractCookie", () => {
  it("extracts HTTP and HTTPS Auth.js cookies", () => {
    const h1 = new Headers({
      "set-cookie": "authjs.session-token=tok_123; Path=/; HttpOnly; SameSite=Lax",
    });
    expect(extractCookie(h1, /(?:__Secure-)?authjs\.session-token=[^;,\s]+/)).toBe(
      "authjs.session-token=tok_123",
    );

    const h2 = new Headers({
      "set-cookie": "__Secure-authjs.session-token=tok_456; Path=/; HttpOnly; Secure",
    });
    expect(extractCookie(h2, /(?:__Secure-)?authjs\.session-token=[^;,\s]+/)).toBe(
      "__Secure-authjs.session-token=tok_456",
    );
  });
});

describe("auth API client", () => {
  it("rejects invalid emails before hitting the network", async () => {
    let called = false;
    const mockFetch: typeof fetch = async () => {
      called = true;
      return new Response();
    };
    await expect(requestEmailSignIn("not-an-email", "http://localhost:3000", mockFetch)).rejects.toThrow(
      "Enter a valid email address.",
    );
    expect(called).toBe(false);
  });

  it("fetches CSRF token and posts to /api/auth/signin/resend", async () => {
    const calls: { url: string; method: string; cookie?: string; body?: string }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      calls.push({
        url,
        method: init?.method ?? "GET",
        cookie: headers.get("cookie") ?? undefined,
        body: typeof init?.body === "string" ? init.body : undefined,
      });

      if (url.endsWith("/api/auth/csrf")) {
        return new Response(JSON.stringify({ csrfToken: "csrf_123" }), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "set-cookie": "authjs.csrf-token=csrf_cookie; Path=/; HttpOnly",
          },
        });
      }
      return new Response(JSON.stringify({ url: "http://localhost:3000/login/check-email" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    await requestEmailSignIn("Player@Example.com", "http://localhost:3000", mockFetch);

    expect(calls).toHaveLength(2);
    expect(calls[0]?.url).toBe("http://localhost:3000/api/auth/csrf");
    expect(calls[1]?.url).toBe("http://localhost:3000/api/auth/signin/resend");
    expect(calls[1]?.cookie).toBe("authjs.csrf-token=csrf_cookie");
    expect(calls[1]?.body).toContain("email=player%40example.com");
    expect(calls[1]?.body).toContain("csrfToken=csrf_123");
  });

  it("completes email sign-in from redirect + session cookie", async () => {
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes("/api/auth/callback/resend")) {
        return new Response(null, {
          status: 302,
          headers: {
            location: "http://localhost:3000/api/auth/session",
            "set-cookie": "authjs.session-token=sess_abc; Path=/; HttpOnly",
          },
        });
      }
      const headers = new Headers(init?.headers);
      expect(headers.get("cookie")).toBe("authjs.session-token=sess_abc");
      return new Response(
        JSON.stringify({
          user: { id: "u_1", email: "player@example.com" },
          expires: "2027-01-01T00:00:00.000Z",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    const result = await completeEmailSignIn(
      "http://localhost:3000/api/auth/callback/resend?token=t1&email=player%40example.com",
      "http://localhost:3000",
      mockFetch,
    );

    expect(result.sessionCookie).toBe("authjs.session-token=sess_abc");
    expect(result.session.user.email).toBe("player@example.com");
  });

  it("surfaces Auth.js Verification errors when a link is expired or used", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: "http://localhost:3000/login?error=Verification" },
      });

    await expect(
      completeEmailSignIn(
        "http://localhost:3000/api/auth/callback/resend?token=expired&email=player%40example.com",
        "http://localhost:3000",
        mockFetch,
      ),
    ).rejects.toThrow(formatAuthError("Verification"));
  });

  it("returns null from getSession when unauthenticated and signs out cleanly", async () => {
    let signedOutCookie: string | null = null;
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/api/auth/session")) {
        return new Response("null", {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.endsWith("/api/auth/csrf")) {
        return new Response(JSON.stringify({ csrfToken: "csrf_out" }), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "set-cookie": "authjs.csrf-token=csrf_out_cookie; Path=/",
          },
        });
      }
      const headers = new Headers(init?.headers);
      signedOutCookie = headers.get("cookie");
      return new Response(JSON.stringify({ url: "http://localhost:3000/login" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    expect(await getSession("http://localhost:3000", null, mockFetch)).toBeNull();
    await signOutSession("http://localhost:3000", "authjs.session-token=sess_abc", mockFetch);
    expect(signedOutCookie).toContain("authjs.session-token=sess_abc");
    expect(signedOutCookie).toContain("authjs.csrf-token=csrf_out_cookie");
  });

  it("throws from signOutSession when backend revocation fails", async () => {
    const mockFetch: typeof fetch = async (input) => {
      if (String(input).endsWith("/api/auth/csrf")) {
        return new Response(JSON.stringify({ csrfToken: "csrf_fail" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("server error", { status: 500 });
    };

    await expect(
      signOutSession("http://localhost:3000", "authjs.session-token=sess_abc", mockFetch),
    ).rejects.toThrow("Could not sign out. Check your connection and try again.");
  });
});
