import { IntegrationError } from "../core/errors";
import type { ClubAvailabilityRequest, ClubProvider } from "./types";

export function invalidClubRequest(provider: ClubProvider, userMessage: string): IntegrationError {
  return new IntegrationError({ provider, code: "INVALID_REQUEST", userMessage, retryable: false });
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function validateClubIds(provider: ClubProvider, ids: Record<string, string>) {
  for (const [field, value] of Object.entries(ids)) {
    if (!isId(value)) throw invalidClubRequest(provider, `A ${field} is required.`);
  }
}

export function isTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
      !Number.isFinite(Date.parse(value))) return false;
  const date = value.slice(0, 10);
  return new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
}

export function isTimeRange(startsAt: unknown, endsAt: unknown): boolean {
  return isTimestamp(startsAt) && isTimestamp(endsAt) && Date.parse(startsAt) < Date.parse(endsAt);
}

export function validateAvailability(provider: ClubProvider, { clubId, startsAt, endsAt }: ClubAvailabilityRequest) {
  validateClubIds(provider, { clubId });
  if (!isTimeRange(startsAt, endsAt)) {
    throw invalidClubRequest(provider, "Availability requires a valid start and end time, in that order.");
  }
}

export function parseHttpsUrl(provider: ClubProvider, value: string): URL {
  const url = URL.canParse(value) ? new URL(value) : undefined;
  if (!url || !/^https:\/\//i.test(value) || url.protocol !== "https:" || url.username || url.password) {
    throw invalidClubRequest(provider, "A valid HTTPS URL without credentials is required.");
  }
  return url;
}
