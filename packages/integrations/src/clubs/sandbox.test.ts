import { describe, expect, it, vi } from "vitest";
import {
  createClubAutomationAdapter, createCourtReserveAdapter, createPlayByPointAdapter, createRecAdapter,
} from "../index";

const availability = {
  clubId: "club /1", startsAt: "2026-12-26T10:00:00-06:00", endsAt: "2026-12-26T18:00:00Z",
};
const slot = {
  id: "slot-1", courtId: "court-1", start: "2026-12-26T16:00:00Z", end: "2026-12-26T17:00:00Z",
  priceCents: 3600, currency: "USD",
};
const expiresAt = "2026-12-26T15:55:00Z";

describe.each([
  {
    provider: "courtreserve", create: createCourtReserveAdapter, host: "courtreserve.sandbox.example",
    paths: ["courts/availability", "reservations/hold", "reservations", "reservations/cancel"],
    slotsField: "availability", hold: { holdId: "hold-1", expiresAt }, booking: { reservationId: "booking-1" },
  },
  {
    provider: "playbypoint", create: createPlayByPointAdapter, host: "playbypoint.sandbox.example",
    paths: ["availability", "booking-holds", "bookings", "bookings/cancel"],
    slotsField: "slots", hold: { holdId: "hold-1", holdUntil: expiresAt }, booking: { bookingId: "booking-1" },
  },
  {
    provider: "club_automation", create: createClubAutomationAdapter, host: "club-automation.sandbox.example",
    paths: ["schedules/openings", "court-holds", "court-reservations", "court-reservations/cancel"],
    slotsField: "openings", hold: { lockId: "hold-1", lockExpiresAt: expiresAt }, booking: { reservationId: "booking-1" },
  },
  {
    provider: "rec", create: createRecAdapter, host: "rec.sandbox.example",
    paths: ["facilities/availability", "facility-holds", "permits", "permits/cancel"],
    slotsField: "timeslots", hold: { holdId: "hold-1", expiresAt }, booking: { permitId: "booking-1" },
  },
])("$provider sandbox", ({ provider, create, host, paths, slotsField, hold, booking }) => {
  it("sends and normalizes availability, hold, booking, and cancellation", async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ [slotsField]: [slot] }))
      .mockResolvedValueOnce(Response.json(hold, { status: 201 }))
      .mockResolvedValueOnce(Response.json(booking, { status: 201 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const adapter = create({ apiKey: "sandbox-key", fetchImpl });
    const { clubId } = availability;
    expect(adapter).toMatchObject({ provider, mode: "sandbox" });
    await expect(adapter.getAvailability(availability)).resolves.toEqual({
      status: "available",
      slots: [{
        slotId: slot.id, courtId: slot.courtId, startsAt: slot.start, endsAt: slot.end,
        priceCents: 3600, currency: "USD",
      }],
    });
    await expect(adapter.hold({ clubId, slotId: slot.id, idempotencyKey: "hold-key" }))
      .resolves.toEqual({ status: "held", holdId: "hold-1", expiresAt });
    await expect(adapter.book({ clubId, holdId: "hold-1" }))
      .resolves.toEqual({ status: "booked", bookingId: "booking-1" });
    await expect(adapter.cancel({ clubId, bookingId: "booking-1" }))
      .resolves.toEqual({ status: "cancelled", bookingId: "booking-1" });

    expect(fetchImpl).toHaveBeenCalledTimes(4);
    const requests = fetchImpl.mock.calls.map(([input, request]) => ({ url: new URL(String(input)), request }));
    expect(requests.map(({ url }) => url.origin + url.pathname)).toEqual(paths.map((path) => `https://${host}/v1/${path}`));
    expect(Object.fromEntries(requests[0].url.searchParams)).toEqual(availability);
    expect(requests.map(({ request }) => request?.method)).toEqual(["GET", "POST", "POST", "POST"]);
    expect(requests.map(({ request }) => request?.body && JSON.parse(String(request.body)))).toEqual([
      undefined, { clubId, slotId: slot.id }, { clubId, holdId: "hold-1" }, { clubId, bookingId: "booking-1" },
    ]);
    for (const { request } of requests) {
      expect(request).toMatchObject({
        headers: { Authorization: "Bearer sandbox-key" }, signal: expect.any(AbortSignal), redirect: "error",
      });
    }
    expect(requests[1].request?.headers).toMatchObject({ "Idempotency-Key": "hold-key" });
    expect(requests[2].request?.headers).not.toHaveProperty("Idempotency-Key");
  });

  it("returns an empty slot list when no times are available", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ [slotsField]: [] }));
    await expect(create({ apiKey: "sandbox-key", fetchImpl }).getAvailability(availability))
      .resolves.toEqual({ status: "available", slots: [] });
  });

  it("requires explicit opt-in before contacting a live endpoint", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ [slotsField]: [] }));
    const options = { apiKey: "fixture-live-key", environment: "live" as const, baseUrl: "https://club.example/api", fetchImpl };
    expect(() => create(options)).toThrow(expect.objectContaining({ provider, code: "LIVE_KEY_REJECTED", retryable: false }));
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(() => create({ ...options, baseUrl: undefined, allowLiveApi: true }))
      .toThrow(expect.objectContaining({ code: "INVALID_REQUEST" }));
    const adapter = create({ ...options, allowLiveApi: true });
    expect(adapter.mode).toBe("live");
    await expect(adapter.getAvailability(availability)).resolves.toEqual({ status: "available", slots: [] });
    expect(String(fetchImpl.mock.calls[0][0])).toContain(`https://club.example/api/${paths[0]}?`);
  });
});

describe("club HTTP boundary", () => {
  it("rejects a custom non-sandbox origin unless live API access is allowed", () => {
    const options = { apiKey: "sandbox-key", baseUrl: "https://courtreserve.example/v1" };
    expect(() => createCourtReserveAdapter(options)).toThrow(expect.objectContaining({
      provider: "courtreserve", code: "LIVE_KEY_REJECTED",
      userMessage: "This club integration is configured for test mode.", retryable: false,
    }));
    expect(createCourtReserveAdapter({ ...options, allowLiveApi: true }).mode).toBe("sandbox");
    expect(createCourtReserveAdapter({ ...options, baseUrl: "https://courtreserve.sandbox.example/custom" }).mode).toBe("sandbox");
  });

  it("cancels unread error bodies and retries rate limits and server errors with backoff", async () => {
    const throttledBody = new ReadableStream();
    const failedBody = new ReadableStream();
    const cancelThrottled = vi.spyOn(throttledBody, "cancel");
    const cancelFailed = vi.spyOn(failedBody, "cancel");
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(throttledBody, { status: 429 }))
      .mockResolvedValueOnce(new Response(failedBody, { status: 500 }))
      .mockResolvedValueOnce(Response.json({ availability: [] }));
    const sleep = vi.fn(async () => undefined);
    const adapter = createCourtReserveAdapter({
      apiKey: "sandbox-key", fetchImpl, externalCallOptions: { retry: { sleep, baseDelayMs: 100, random: () => 0 } },
    });
    await expect(adapter.getAvailability(availability)).resolves.toEqual({ status: "available", slots: [] });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[50], [100]]);
    expect(cancelThrottled).toHaveBeenCalledExactlyOnceWith();
    expect(cancelFailed).toHaveBeenCalledExactlyOnceWith();
  });

  it("cancels the unread body on a successful booking cancellation", async () => {
    const body = new ReadableStream();
    const cancel = vi.spyOn(body, "cancel");
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(body, { status: 200 }));
    const adapter = createRecAdapter({ apiKey: "sandbox-key", fetchImpl });
    await expect(adapter.cancel({ clubId: "club", bookingId: "booking" }))
      .resolves.toEqual({ status: "cancelled", bookingId: "booking" });
    expect(cancel).toHaveBeenCalledExactlyOnceWith();
  });

  it.each([[400, "INVALID_REQUEST"], [401, "AUTH"], [403, "AUTH"]] as const)(
    "does not retry HTTP %i and omits the response body and credentials",
    async (statusCode, code) => {
      const apiKey = "arbitrary-test-secret";
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(`Rejected token ${apiKey}`, { status: statusCode }));
      const adapter = createCourtReserveAdapter({ apiKey, fetchImpl });
      await expect(adapter.getAvailability(availability)).rejects.toMatchObject({
        statusCode, code, retryable: false, cause: undefined, message: expect.not.stringContaining(apiKey),
        userMessage: expect.not.stringContaining("Rejected token"),
      });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    },
  );

  it.each([[408, "TIMEOUT"], [429, "RATE_LIMITED"], [500, "PROVIDER_ERROR"]] as const)(
    "preserves final HTTP %i with a safe retryable error",
    async (statusCode, code) => {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: statusCode }));
      const adapter = createCourtReserveAdapter({
        apiKey: "sandbox-key", fetchImpl, externalCallOptions: { retry: { maxAttempts: 1 } },
      });
      await expect(adapter.getAvailability(availability)).rejects.toMatchObject({ statusCode, code, retryable: true });
    },
  );

  it("aborts the request on timeout", async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = vi.fn<typeof fetch>(() => new Promise(() => {}));
      const adapter = createRecAdapter({
        apiKey: "sandbox-key", fetchImpl, externalCallOptions: { timeoutMs: 25, retry: { maxAttempts: 1 } },
      });
      const result = expect(adapter.getAvailability(availability)).rejects.toMatchObject({ code: "TIMEOUT" });
      await vi.advanceTimersByTimeAsync(25);
      await result;
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      expect(fetchImpl.mock.calls[0][1]?.signal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not expose exceptions from the injected transport", async () => {
    const apiKey = "arbitrary-test-secret";
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new Error(`Failed with token ${apiKey}`));
    const adapter = createRecAdapter({ apiKey, fetchImpl, externalCallOptions: { retry: { maxAttempts: 1 } } });
    await expect(adapter.getAvailability(availability)).rejects.toMatchObject({
      code: "NETWORK", retryable: true, cause: undefined, message: "The service could not be reached.",
    });
  });

  it("does not retry any mutation without an idempotency key", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 500 }));
    const sleep = vi.fn(async () => undefined);
    const adapter = createRecAdapter({ apiKey: "sandbox-key", fetchImpl, externalCallOptions: { retry: { sleep } } });
    await expect(adapter.hold({ clubId: "club", slotId: "slot" })).rejects.toMatchObject({ statusCode: 500 });
    await expect(adapter.book({ clubId: "club", holdId: "hold" })).rejects.toMatchObject({ statusCode: 500 });
    await expect(adapter.cancel({ clubId: "club", bookingId: "booking" })).rejects.toMatchObject({ statusCode: 500 });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("retries a keyed sandbox mutation with the original key and body", async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(Response.json({ permitId: "booking-1" }));
    const sleep = vi.fn(async () => undefined);
    const adapter = createRecAdapter({ apiKey: "sandbox-key", fetchImpl, externalCallOptions: { retry: { sleep } } });
    await expect(adapter.book({ clubId: "club", holdId: "hold", idempotencyKey: "book-key" }))
      .resolves.toEqual({ status: "booked", bookingId: "booking-1" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
    for (const [, request] of fetchImpl.mock.calls) {
      expect(request).toMatchObject({
        headers: { "Idempotency-Key": "book-key" }, body: JSON.stringify({ clubId: "club", holdId: "hold" }),
      });
    }
  });

  it("does not assume a live endpoint honors idempotency keys", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 500 }));
    const sleep = vi.fn(async () => undefined);
    const adapter = createRecAdapter({
      apiKey: "fixture-live-key", fetchImpl, environment: "live", allowLiveApi: true,
      baseUrl: "https://club.example/api", externalCallOptions: { retry: { sleep } },
    });
    await expect(adapter.book({ clubId: "club", holdId: "hold", idempotencyKey: "book-key" }))
      .rejects.toMatchObject({ statusCode: 500 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON and invalid slot currency or prices safely", async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("not JSON"))
      .mockResolvedValueOnce(Response.json({ availability: [{ ...slot, priceCents: 36.5 }] }))
      .mockResolvedValueOnce(Response.json({ availability: [{ ...slot, currency: "" }] }));
    const adapter = createCourtReserveAdapter({ apiKey: "sandbox-key", fetchImpl });
    for (let count = 0; count < 3; count++) {
      await expect(adapter.getAvailability(availability)).rejects.toMatchObject({
        code: "PROVIDER_ERROR", retryable: false, message: "The service returned an invalid response.",
      });
    }
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("rejects missing IDs, invalid ranges, and invalid idempotency keys before I/O", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const adapter = createRecAdapter({ apiKey: "sandbox-key", fetchImpl });
    const invalid = { code: "INVALID_REQUEST", retryable: false };
    await expect(adapter.getAvailability({ ...availability, clubId: " " })).rejects.toMatchObject(invalid);
    await expect(adapter.getAvailability({ ...availability, startsAt: "2026-12-26" })).rejects.toMatchObject(invalid);
    await expect(adapter.getAvailability({ ...availability, startsAt: "2026-02-30T12:00:00Z" })).rejects.toMatchObject(invalid);
    await expect(adapter.getAvailability({ ...availability, endsAt: "2026-12-26T16:00:00Z" })).rejects.toMatchObject(invalid);
    await expect(adapter.getAvailability({ ...availability, endsAt: "2026-12-26T15:00:00Z" })).rejects.toMatchObject(invalid);
    await expect(adapter.hold({ clubId: "club", slotId: "" })).rejects.toMatchObject(invalid);
    await expect(adapter.book({ clubId: "club", holdId: "" })).rejects.toMatchObject(invalid);
    await expect(adapter.cancel({ clubId: "club", bookingId: "" })).rejects.toMatchObject(invalid);
    await expect(adapter.cancel({ clubId: "club", bookingId: "booking", idempotencyKey: "\r\nbad" })).rejects.toMatchObject(invalid);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects missing authentication and an unsafe API base URL", () => {
    expect(() => createRecAdapter({ apiKey: " " })).toThrow(expect.objectContaining({ code: "AUTH" }));
    expect(() => createRecAdapter({ apiKey: "sandbox-key", baseUrl: "http://club.example" }))
      .toThrow(expect.objectContaining({ code: "INVALID_REQUEST" }));
  });
});
