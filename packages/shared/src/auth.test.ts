import { describe, expect, it } from "vitest";
import { mobileAuthorizeSchema, mobileTokenRequestSchema, USER_ROLES } from "./index";

const authorize = {
  redirect_uri: "courtside://auth",
  code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  code_challenge_method: "S256",
  state: "xyz",
};

describe("roles", () => {
  it("are player, coach and club admin", () => {
    expect(USER_ROLES).toEqual(["player", "coach", "club_admin"]);
  });
});

describe("mobile authorize request", () => {
  it("accepts the app's redirect with an S256 challenge", () => {
    expect(mobileAuthorizeSchema.safeParse(authorize).success).toBe(true);
  });
  it.each([
    ["another redirect", { redirect_uri: "https://evil.example/auth" }],
    ["plain PKCE", { code_challenge_method: "plain" }],
    ["a short challenge", { code_challenge: "abc" }],
    ["no state", { state: "" }],
  ])("rejects %s", (_, change) => {
    expect(mobileAuthorizeSchema.safeParse({ ...authorize, ...change }).success).toBe(false);
  });
});

describe("mobile token request", () => {
  const code = "c".repeat(43);
  it("accepts a code and verifier", () => {
    expect(mobileTokenRequestSchema.safeParse({ code, codeVerifier: "v".repeat(43) }).success).toBe(true);
  });
  it.each([
    ["a short verifier", { code, codeVerifier: "v".repeat(42) }],
    ["a long verifier", { code, codeVerifier: "v".repeat(129) }],
    ["illegal characters", { code, codeVerifier: "!".repeat(43) }],
    ["no code", { codeVerifier: "v".repeat(43) }],
  ])("rejects %s", (_, body) => {
    expect(mobileTokenRequestSchema.safeParse(body).success).toBe(false);
  });
});
