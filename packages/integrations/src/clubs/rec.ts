import type { ClubApiOptions } from "./http";
import { createSandboxClubAdapter } from "./sandbox";

export function createRecAdapter(options: ClubApiOptions) {
  return createSandboxClubAdapter("rec", {
    baseUrl: "https://rec.sandbox.example/v1",
    paths: { availability: "facilities/availability", hold: "facility-holds", book: "permits", cancel: "permits/cancel" },
    fields: { slots: "timeslots", holdId: "holdId", expiresAt: "expiresAt", bookingId: "permitId" },
  }, options);
}
