import type { ClubApiOptions } from "./http";
import { createSandboxClubAdapter } from "./sandbox";

export function createPlayByPointAdapter(options: ClubApiOptions) {
  return createSandboxClubAdapter("playbypoint", {
    baseUrl: "https://playbypoint.sandbox.example/v1",
    paths: { availability: "availability", hold: "booking-holds", book: "bookings", cancel: "bookings/cancel" },
    fields: { slots: "slots", holdId: "holdId", expiresAt: "holdUntil", bookingId: "bookingId" },
  }, options);
}
