import type { ClubApiOptions } from "./http";
import { createSandboxClubAdapter } from "./sandbox";

export function createClubAutomationAdapter(options: ClubApiOptions) {
  return createSandboxClubAdapter("club_automation", {
    baseUrl: "https://club-automation.sandbox.example/v1",
    paths: { availability: "schedules/openings", hold: "court-holds", book: "court-reservations", cancel: "court-reservations/cancel" },
    fields: { slots: "openings", holdId: "lockId", expiresAt: "lockExpiresAt", bookingId: "reservationId" },
  }, options);
}
