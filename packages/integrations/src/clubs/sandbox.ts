import { createClubHttp, invalidClubResponse, type ClubApiOptions } from "./http";
import type { ClubAdapter, ClubApiProvider, ClubSlot } from "./types";
import { isTimeRange, isTimestamp, validateAvailability, validateClubIds } from "./validation";

// These wire contracts are test fixtures, not verified partner API endpoints.
interface ClubSandboxContract {
  baseUrl: string;
  paths: { availability: string; hold: string; book: string; cancel: string };
  fields: { slots: string; holdId: string; expiresAt: string; bookingId: string };
}

export function createSandboxClubAdapter(
  provider: ClubApiProvider, { baseUrl, paths, fields }: ClubSandboxContract, options: ClubApiOptions,
): ClubAdapter {
  const http = createClubHttp(provider, baseUrl, options);

  function field(value: unknown, name: string): unknown {
    return value !== null && typeof value === "object" && Object.hasOwn(value, name)
      ? (value as Record<string, unknown>)[name] : undefined;
  }

  function readId(value: unknown, name: string): string {
    const id = field(value, name);
    if (typeof id !== "string" || !id.trim()) throw invalidClubResponse(provider);
    return id;
  }

  function readSlot(value: unknown): ClubSlot {
    const startsAt = field(value, "start");
    const endsAt = field(value, "end");
    const priceCents = field(value, "priceCents");
    const currency = field(value, "currency");
    if (typeof startsAt !== "string" || typeof endsAt !== "string" || !isTimeRange(startsAt, endsAt) ||
        typeof priceCents !== "number" || !Number.isSafeInteger(priceCents) || priceCents < 0 ||
        typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
      throw invalidClubResponse(provider);
    }
    return { slotId: readId(value, "id"), courtId: readId(value, "courtId"), startsAt, endsAt, priceCents, currency };
  }

  return {
    provider,
    mode: http.mode,
    async getAvailability({ clubId, startsAt, endsAt }) {
      validateAvailability(provider, { clubId, startsAt, endsAt });
      const data = await http.request(paths.availability, { method: "GET", query: { clubId, startsAt, endsAt } });
      const slots = field(data, fields.slots);
      if (!Array.isArray(slots)) throw invalidClubResponse(provider);
      return { status: "available", slots: slots.map(readSlot) };
    },
    async hold({ clubId, slotId, idempotencyKey }) {
      validateClubIds(provider, { clubId, slotId });
      const data = await http.request(paths.hold, { method: "POST", body: { clubId, slotId }, idempotencyKey });
      const expiresAt = field(data, fields.expiresAt);
      if (!isTimestamp(expiresAt)) throw invalidClubResponse(provider);
      return { status: "held", holdId: readId(data, fields.holdId), expiresAt };
    },
    async book({ clubId, holdId, idempotencyKey }) {
      validateClubIds(provider, { clubId, holdId });
      const data = await http.request(paths.book, { method: "POST", body: { clubId, holdId }, idempotencyKey });
      return { status: "booked", bookingId: readId(data, fields.bookingId) };
    },
    async cancel({ clubId, bookingId, idempotencyKey }) {
      validateClubIds(provider, { clubId, bookingId });
      await http.request(paths.cancel, { method: "POST", body: { clubId, bookingId }, idempotencyKey, emptyResponse: true });
      return { status: "cancelled", bookingId };
    },
  };
}
