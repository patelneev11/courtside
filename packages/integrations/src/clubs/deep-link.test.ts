import { describe, expect, it, vi } from "vitest";
import { buildClubDeepLink, createClubAdapter, createDeepLinkClubAdapter, type ClubAdapterConfig } from "../index";

const bookingUrl = "https://club.example/book?tenant=1#courts";
const cancelUrl = "https://club.example/manage";
const clubId = "club & 1";
const availability = { clubId, startsAt: "2026-12-26T16:00:00Z", endsAt: "2026-12-26T17:00:00Z" };

describe("club deep links", () => {
  it("encodes parameters without losing existing query parameters or the fragment", () => {
    const url = new URL(buildClubDeepLink(bookingUrl, { clubId }));
    expect(url.origin + url.pathname).toBe("https://club.example/book");
    expect(url.searchParams.get("tenant")).toBe("1");
    expect(url.searchParams.get("clubId")).toBe(clubId);
    expect(url.hash).toBe("#courts");
    expect(buildClubDeepLink(bookingUrl)).toBe(bookingUrl);
  });

  it.each(["", "club.example", "https:club.example", "http://club.example", "javascript:alert(1)", "https://", "https://user:pass@club.example"])(
    "rejects an invalid booking URL",
    (url) => {
      const invalid = expect.objectContaining({ provider: "deep_link", code: "INVALID_REQUEST", retryable: false });
      expect(() => buildClubDeepLink(url)).toThrow(invalid);
      expect(() => createDeepLinkClubAdapter({ bookingUrl, cancelUrl: url })).toThrow(invalid);
    },
  );

  it("hands all four operations off to the club site without returning a booking or sending an idempotency key", async () => {
    const adapter = createDeepLinkClubAdapter({ bookingUrl, cancelUrl });
    expect(adapter).toMatchObject({ provider: "deep_link", mode: "deep_link" });
    await expect(adapter.getAvailability(availability)).resolves.toEqual({
      status: "deep_link", deepLinkUrl: buildClubDeepLink(bookingUrl, availability),
    });
    await expect(adapter.hold({ clubId, slotId: "slot", idempotencyKey: "private-key" })).resolves.toEqual({
      status: "deep_link", deepLinkUrl: buildClubDeepLink(bookingUrl, { clubId, slotId: "slot" }),
    });
    await expect(adapter.book({ clubId, holdId: "hold", idempotencyKey: "private-key" })).resolves.toEqual({
      status: "deep_link", deepLinkUrl: buildClubDeepLink(bookingUrl, { clubId, holdId: "hold" }),
    });
    await expect(adapter.cancel({ clubId, bookingId: "booking", idempotencyKey: "private-key" })).resolves.toEqual({
      status: "deep_link", deepLinkUrl: buildClubDeepLink(cancelUrl, { clubId, bookingId: "booking" }),
    });
  });

  it("falls back to the booking site if no cancellation URL was configured", async () => {
    const adapter = createDeepLinkClubAdapter({ bookingUrl });
    await expect(adapter.cancel({ clubId, bookingId: "booking" })).resolves.toEqual({
      status: "deep_link", deepLinkUrl: buildClubDeepLink(bookingUrl, { clubId, bookingId: "booking" }),
    });
  });

  it("rejects invalid fallback requests", async () => {
    const adapter = createDeepLinkClubAdapter({ bookingUrl });
    await expect(adapter.getAvailability({ ...availability, endsAt: "" })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    await expect(adapter.book({ clubId: "", holdId: "hold" })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
  });
});

describe("createClubAdapter", () => {
  it("selects each configured API provider when API access is available", () => {
    for (const provider of ["courtreserve", "playbypoint", "club_automation", "rec"] as const) {
      expect(createClubAdapter({ provider, apiKey: "sandbox-key", bookingUrl })).toMatchObject({ provider, mode: "sandbox" });
    }
  });

  it("selects deep-link mode if requested explicitly or if API access is unavailable", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const configs: ClubAdapterConfig[] = [
      { provider: "deep_link", bookingUrl },
      { provider: "courtreserve", apiKey: "unused-key", hasApiAccess: false, bookingUrl, fetchImpl },
      { provider: "playbypoint", bookingUrl, fetchImpl },
      { provider: "rec", apiKey: " ", bookingUrl, fetchImpl },
    ];
    for (const config of configs) {
      const adapter = createClubAdapter(config);
      expect(adapter).toMatchObject({ provider: "deep_link", mode: "deep_link" });
      await expect(adapter.getAvailability(availability)).resolves.toEqual({
        status: "deep_link", deepLinkUrl: buildClubDeepLink(bookingUrl, availability),
      });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("requires a valid HTTPS URL for fallback and rejects unknown providers", () => {
    const invalid = expect.objectContaining({ code: "INVALID_REQUEST" });
    expect(() => createClubAdapter({ provider: "rec", hasApiAccess: false })).toThrow(invalid);
    expect(() => createClubAdapter({ provider: "rec", bookingUrl: "http://club.example/book" })).toThrow(invalid);
    expect(() => createClubAdapter({ provider: "rec" })).toThrow(expect.objectContaining({ code: "AUTH" }));
    for (const provider of ["playyourcourt", "toString"]) {
      const config = { provider, bookingUrl } as ClubAdapterConfig;
      expect(() => createClubAdapter(config)).toThrow(invalid);
    }
  });
});
