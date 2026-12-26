import type { ClubAdapter } from "./types";
import { parseHttpsUrl, validateAvailability, validateClubIds } from "./validation";

export interface DeepLinkClubOptions {
  bookingUrl: string;
  cancelUrl?: string;
}

export function buildClubDeepLink(bookingUrl: string, params?: Readonly<Record<string, string>>): string {
  const url = parseHttpsUrl("deep_link", bookingUrl);
  for (const [key, value] of Object.entries(params ?? {})) url.searchParams.set(key, value);
  return url.href;
}

export function createDeepLinkClubAdapter({ bookingUrl, cancelUrl }: DeepLinkClubOptions): ClubAdapter {
  const booking = buildClubDeepLink(bookingUrl);
  const cancellation = cancelUrl === undefined ? booking : buildClubDeepLink(cancelUrl);
  return {
    provider: "deep_link",
    mode: "deep_link",
    async getAvailability({ clubId, startsAt, endsAt }) {
      validateAvailability("deep_link", { clubId, startsAt, endsAt });
      return { status: "deep_link", deepLinkUrl: buildClubDeepLink(booking, { clubId, startsAt, endsAt }) };
    },
    async hold({ clubId, slotId }) {
      validateClubIds("deep_link", { clubId, slotId });
      return { status: "deep_link", deepLinkUrl: buildClubDeepLink(booking, { clubId, slotId }) };
    },
    async book({ clubId, holdId }) {
      validateClubIds("deep_link", { clubId, holdId });
      return { status: "deep_link", deepLinkUrl: buildClubDeepLink(booking, { clubId, holdId }) };
    },
    async cancel({ clubId, bookingId }) {
      validateClubIds("deep_link", { clubId, bookingId });
      return { status: "deep_link", deepLinkUrl: buildClubDeepLink(cancellation, { clubId, bookingId }) };
    },
  };
}
