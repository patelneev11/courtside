import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SERVER_URL } from "./db";

// The request Next would expose through next/headers, for auth() and the server actions.
const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  headers: async () => incoming.headers,
  cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {} }),
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => {},
}));
vi.mock("@/lib/geo", () => ({ geocode: async () => ({ lat: 41.9, lng: -87.6 }) }));

const BASE = "http://localhost:3000";
const DAY = 24 * 60 * 60_000;

describe.skipIf(!SERVER_URL)("auth and roles API", () => {
  let db: typeof import("@/db").db;
  let schema: typeof import("@/db/schema");
  let roles: typeof import("@/lib/roles");
  let me: typeof import("@/app/api/v1/me/route");
  let authorize: typeof import("@/app/api/v1/auth/mobile/authorize/route");
  let token: typeof import("@/app/api/v1/auth/mobile/token/route");

  beforeAll(async () => {
    ({ db } = await import("@/db"));
    schema = await import("@/db/schema");
    roles = await import("@/lib/roles");
    me = await import("@/app/api/v1/me/route");
    authorize = await import("@/app/api/v1/auth/mobile/authorize/route");
    token = await import("@/app/api/v1/auth/mobile/token/route");
  });
  beforeEach(() => {
    incoming.headers = new Headers();
  });

  async function newUser() {
    const [user] = await db.insert(schema.users).values({ email: `${randomUUID()}@x.test` }).returning();
    return user;
  }
  async function newSession(userId: string, expires = new Date(Date.now() + 30 * DAY)) {
    const sessionToken = randomUUID();
    await db.insert(schema.sessions).values({ sessionToken, userId, expires });
    return sessionToken;
  }
  async function getMe(headers: Record<string, string> = {}) {
    incoming.headers = new Headers({ host: "localhost:3000", ...headers });
    const res = await me.GET(new Request(`${BASE}/api/v1/me`, { headers: incoming.headers }));
    return { status: res.status, cache: res.headers.get("cache-control"), body: await res.json() };
  }
  const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
  const cookie = (t: string) => ({ cookie: `authjs.session-token=${t}` });

  describe("GET /api/v1/me", () => {
    it("401s without credentials", async () => {
      const res = await getMe();
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("unauthorized");
    });

    it("returns the user and roles for a web session cookie", async () => {
      const user = await newUser();
      await roles.grantRole(user.id, "coach");
      await roles.grantRole(user.id, "player");
      const res = await getMe(cookie(await newSession(user.id)));
      expect(res.status).toBe(200);
      expect(res.cache).toBe("no-store");
      expect(res.body).toEqual({
        user: { id: user.id, email: user.email, name: null, image: null },
        roles: ["player", "coach"],
      });
    });

    it("accepts a bearer token", async () => {
      const user = await newUser();
      const res = await getMe(bearer(await newSession(user.id)));
      expect(res.status).toBe(200);
      expect(res.body.roles).toEqual([]);
    });

    it("401s an unknown or expired bearer token", async () => {
      const user = await newUser();
      expect((await getMe(bearer("nope"))).status).toBe(401);
      expect((await getMe(bearer(await newSession(user.id, new Date(Date.now() - 1000))))).status).toBe(401);
    });

    it("does not fall back to the cookie when the Authorization header is bad", async () => {
      const session = await newSession((await newUser()).id);
      expect((await getMe({ ...cookie(session), authorization: "Bearer nope" })).status).toBe(401);
      expect((await getMe({ ...cookie(session), authorization: "Basic abc" })).status).toBe(401);
    });

    it("keeps an active bearer session alive, like a web session", async () => {
      const user = await newUser();
      const session = await newSession(user.id, new Date(Date.now() + DAY));
      await getMe(bearer(session));
      const [row] = await db.select().from(schema.sessions).where(eq(schema.sessions.sessionToken, session));
      expect(row.expires.getTime()).toBeGreaterThan(Date.now() + 29 * DAY);
    });
  });

  describe("mobile PKCE sign-in", () => {
    const pkce = () => {
      const verifier = randomBytes(32).toString("base64url");
      return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
    };
    const params = (challenge: string) => ({
      redirect_uri: "courtside://auth",
      code_challenge: challenge,
      code_challenge_method: "S256",
      state: "st-123",
    });

    function approve(body: Record<string, string>, headers: Record<string, string>) {
      incoming.headers = new Headers({ host: "localhost:3000", origin: BASE, ...headers });
      return authorize.POST(
        new Request(`${BASE}/api/v1/auth/mobile/authorize`, {
          method: "POST",
          headers: incoming.headers,
          body: new URLSearchParams(body),
        }),
      );
    }
    async function codeFor(userId: string, challenge: string) {
      const res = await approve(params(challenge), cookie(await newSession(userId)));
      return new URL(res.headers.get("location")!).searchParams.get("code")!;
    }
    async function exchange(body: unknown) {
      const res = await token.POST(
        new Request(`${BASE}/api/v1/auth/mobile/token`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: typeof body === "string" ? body : JSON.stringify(body),
        }),
      );
      return { status: res.status, body: await res.json() };
    }

    it("redirects to the app with a code and state, which exchanges for a working bearer session", async () => {
      const user = await newUser();
      const { verifier, challenge } = pkce();
      const res = await approve(params(challenge), cookie(await newSession(user.id)));
      expect(res.status).toBe(303);
      const location = new URL(res.headers.get("location")!);
      expect(location.href.startsWith("courtside://auth?")).toBe(true);
      expect(location.searchParams.get("state")).toBe("st-123");

      const exchanged = await exchange({ code: location.searchParams.get("code"), codeVerifier: verifier });
      expect(exchanged.status).toBe(200);
      expect(new Date(exchanged.body.expiresAt).getTime()).toBeGreaterThan(Date.now() + 29 * DAY);
      expect((await getMe(bearer(exchanged.body.token))).body.user.id).toBe(user.id);
    });

    it("sends a signed-out browser to /login and back", async () => {
      const res = await approve(params(pkce().challenge), {});
      expect(res.status).toBe(303);
      const login = new URL(res.headers.get("location")!, BASE);
      expect(login.pathname).toBe("/login");
      expect(login.searchParams.get("next")).toMatch(/^\/mobile\/authorize\?.*code_challenge=/);
    });

    it("refuses a cross-site post", async () => {
      const session = await newSession((await newUser()).id);
      const res = await approve(params(pkce().challenge), { ...cookie(session), origin: "https://evil.example" });
      expect(res.status).toBe(403);
    });

    it("refuses any other redirect URI", async () => {
      const session = await newSession((await newUser()).id);
      const res = await approve({ ...params(pkce().challenge), redirect_uri: "https://evil.example" }, cookie(session));
      expect(res.status).toBe(400);
      expect(res.headers.get("location")).toBeNull();
    });

    it("uses a code only once", async () => {
      const { verifier, challenge } = pkce();
      const code = await codeFor((await newUser()).id, challenge);
      expect((await exchange({ code, codeVerifier: verifier })).status).toBe(200);
      const again = await exchange({ code, codeVerifier: verifier });
      expect(again.status).toBe(400);
      expect(again.body.error.code).toBe("invalid_grant");
    });

    it("rejects the wrong verifier", async () => {
      const code = await codeFor((await newUser()).id, pkce().challenge);
      expect((await exchange({ code, codeVerifier: pkce().verifier })).status).toBe(400);
    });

    it("rejects an expired code", async () => {
      const user = await newUser();
      const { verifier, challenge } = pkce();
      const code = await codeFor(user.id, challenge);
      await db
        .update(schema.verificationTokens)
        .set({ expires: new Date(Date.now() - 1000) })
        .where(eq(schema.verificationTokens.identifier, `mobile:${user.id}`));
      expect((await exchange({ code, codeVerifier: verifier })).status).toBe(400);
    });

    it("rejects a malformed body", async () => {
      for (const body of ["not json", {}, { code: "x" }]) {
        const res = await exchange(body);
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe("invalid_request");
      }
    });
  });

  describe("roles on profile creation", () => {
    async function signedIn() {
      const user = await newUser();
      incoming.headers = new Headers({ host: "localhost:3000", ...cookie(await newSession(user.id)) });
      return user;
    }
    const form = (values: Record<string, string>) => {
      const fd = new FormData();
      for (const [k, v] of Object.entries(values)) fd.set(k, v);
      return fd;
    };
    const playerCard = form({
      displayName: "Alex",
      utr: "",
      dominantHand: "right",
      backhand: "two-handed",
      preferredSurface: "hard",
      homeLocation: "Chicago, IL",
      radiusMiles: "10",
      timezone: "America/Chicago",
      role: "club_admin",
    });
    const coachForm = form({
      displayName: "Sam",
      city: "Chicago, IL",
      timezone: "America/Chicago",
      bio: "",
      playingBackground: "",
      hourlyRate: "80",
    });

    it("grants player, then coach, and nothing else", async () => {
      const { savePlayerProfile } = await import("@/app/(player)/actions");
      const { saveProfile } = await import("@/app/coach/actions");
      const user = await signedIn();
      await expect(savePlayerProfile({}, playerCard)).rejects.toThrow("NEXT_REDIRECT");
      expect(await roles.rolesOf(user.id)).toEqual(["player"]);
      await expect(saveProfile({}, coachForm)).rejects.toThrow("NEXT_REDIRECT");
      expect(await roles.rolesOf(user.id)).toEqual(["player", "coach"]);
    });
  });

  describe("club_admin", () => {
    const script = fileURLToPath(new URL("../scripts/grant-club-admin.mjs", import.meta.url));
    const run = (email: string) => execFileSync("node", [script, email], { env: process.env, stdio: "pipe" });

    it("is granted by the server-side script, idempotently", async () => {
      const user = await newUser();
      run(user.email!);
      run(user.email!);
      expect(await roles.rolesOf(user.id)).toEqual(["club_admin"]);
    });

    it("fails for an unknown email", () => {
      expect(() => run("nobody@x.test")).toThrow(/No user/);
    });
  });
});
