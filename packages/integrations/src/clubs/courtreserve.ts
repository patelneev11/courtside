import type { ClubApiOptions } from "./http";
import { createSandboxClubAdapter } from "./sandbox";

export function createCourtReserveAdapter(options: ClubApiOptions) {
  return createSandboxClubAdapter("courtreserve", {
    baseUrl: "https://courtreserve.sandbox.example/v1",
    paths: { availability: "courts/availability", hold: "reservations/hold", book: "reservations", cancel: "reservations/cancel" },
    fields: { slots: "availability", holdId: "holdId", expiresAt: "expiresAt", bookingId: "reservationId" },
  }, options);
}
