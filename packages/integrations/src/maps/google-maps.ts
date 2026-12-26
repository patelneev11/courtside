import { IntegrationError, normalizeIntegrationError } from "../core/errors";
import { createJsonRequest, invalidRequest, invalidResponse, responseRecord, withProviderFallback, type HttpAdapterOptions } from "../core/http";
import type { Coordinates, CourtPlace, CourtSearchFallback, CourtWithDistance, DistanceResult, MapsAdapter } from "./types";

const provider = "google-maps";

export interface GoogleMapsConfig extends HttpAdapterOptions {
  apiKey: string;
  enableHaversineFallback?: boolean;
  fallback?: CourtSearchFallback;
}

function isCoordinates({ lat, lng }: Coordinates): boolean {
  return Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lng) && lng >= -180 && lng <= 180;
}

function validateCoordinates(location: Coordinates): void {
  if (!location || !isCoordinates(location)) invalidRequest(provider, "Valid latitude and longitude are required.");
}

function validateRadius(radiusMeters: number): void {
  if (!Number.isFinite(radiusMeters) || radiusMeters <= 0) invalidRequest(provider, "A positive radius is required.");
}

export function haversineDistanceMeters(a: Coordinates, b: Coordinates): number {
  const radians = Math.PI / 180;
  const haversine = Math.sin((b.lat - a.lat) * radians / 2) ** 2 +
    Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin((b.lng - a.lng) * radians / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

function filterWithinRadius(origin: Coordinates, places: readonly CourtPlace[], radiusMeters: number): CourtWithDistance[] {
  validateCoordinates(origin);
  validateRadius(radiusMeters);
  return places.map((place) => {
    validateCoordinates(place.location);
    return { ...place, distanceMeters: haversineDistanceMeters(origin, place.location) };
  }).filter((place) => place.distanceMeters <= radiusMeters)
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

function decodeCourts(data: unknown): CourtPlace[] {
  const { places } = responseRecord(provider, data);
  if (places === undefined) return [];
  if (!Array.isArray(places)) throw invalidResponse(provider);
  return places.map((place) => {
    const { id, displayName, location, formattedAddress } = responseRecord(provider, place);
    const { text } = responseRecord(provider, displayName);
    const { latitude, longitude } = responseRecord(provider, location);
    if (typeof id !== "string" || !id || typeof text !== "string" || !text ||
        typeof latitude !== "number" || typeof longitude !== "number") throw invalidResponse(provider);
    const coordinates = { lat: latitude, lng: longitude };
    if (!isCoordinates(coordinates)) throw invalidResponse(provider);
    return {
      id, name: text, location: coordinates,
      ...(typeof formattedAddress === "string" ? { address: formattedAddress } : {}),
    };
  });
}

function decodeDistanceMatrix(data: unknown, destinations: readonly Coordinates[]): DistanceResult[] {
  const { status, rows } = responseRecord(provider, data);
  switch (status) {
    case "OVER_QUERY_LIMIT": throw normalizeIntegrationError(provider, { status: 429 });
    case "UNKNOWN_ERROR": throw normalizeIntegrationError(provider, { status: 503 });
    case "OVER_DAILY_LIMIT":
    case "REQUEST_DENIED": throw normalizeIntegrationError(provider, { status: 403 });
    case "INVALID_REQUEST":
    case "MAX_ELEMENTS_EXCEEDED":
    case "MAX_DIMENSIONS_EXCEEDED": invalidRequest(provider, "Google Maps could not accept the distance request.");
    case "OK": break;
    default: throw invalidResponse(provider);
  }
  if (!Array.isArray(rows) || rows.length !== 1) throw invalidResponse(provider);
  const { elements } = responseRecord(provider, rows[0]);
  if (!Array.isArray(elements) || elements.length !== destinations.length) throw invalidResponse(provider);
  return destinations.map((destination, index) => {
    const { status, distance, duration } = responseRecord(provider, elements[index]);
    if (status === "ZERO_RESULTS" || status === "NOT_FOUND" || status === "MAX_ROUTE_LENGTH_EXCEEDED") {
      return {
        destination, source: "google_maps", status: status === "NOT_FOUND" ? "not_found" : "no_route",
        distanceMeters: null, durationSeconds: null,
      };
    }
    if (status !== "OK") throw invalidResponse(provider);
    const { value: distanceMeters } = responseRecord(provider, distance);
    const { value: durationSeconds } = responseRecord(provider, duration);
    if (typeof distanceMeters !== "number" || !Number.isFinite(distanceMeters) || distanceMeters < 0 ||
        typeof durationSeconds !== "number" || !Number.isFinite(durationSeconds) || durationSeconds < 0) {
      throw invalidResponse(provider);
    }
    return { destination, source: "google_maps", status: "ok", distanceMeters, durationSeconds };
  });
}

export function createGoogleMapsAdapter(config: GoogleMapsConfig): MapsAdapter {
  const request = createJsonRequest(provider, config);
  const { apiKey, enableHaversineFallback = true, fallback } = config;
  if (!apiKey.trim()) {
    throw new IntegrationError({
      provider, code: "AUTH", userMessage: "A Google Maps API key is required.", retryable: false,
    });
  }

  return {
    async searchCourts(input) {
      const { origin, radiusMeters } = input;
      validateCoordinates(origin);
      validateRadius(radiusMeters);
      if (radiusMeters > 50_000) invalidRequest(provider, "Nearby searches support a radius of up to 50,000 meters.");
      const places = await withProviderFallback(provider, input,
        () => request<readonly CourtPlace[]>("https://places.googleapis.com/v1/places:searchNearby", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": "places.id,places.displayName,places.location,places.formattedAddress",
          },
          body: JSON.stringify({
            includedTypes: ["tennis_court"],
            rankPreference: "DISTANCE",
            locationRestriction: { circle: { center: { latitude: origin.lat, longitude: origin.lng }, radius: radiusMeters } },
          }),
        }, decodeCourts), fallback);
      return filterWithinRadius(origin, places, radiusMeters);
    },

    async getDistances(input) {
      const { origin, destinations } = input;
      validateCoordinates(origin);
      if (!destinations.length) return [];
      if (destinations.length > 25) invalidRequest(provider, "Distance requests support up to 25 destinations.");
      destinations.forEach(validateCoordinates);
      const coordinatePair = ({ lat, lng }: Coordinates) => `${lat},${lng}`;
      const url = new URL("https://maps.googleapis.com/maps/api/distancematrix/json");
      url.search = new URLSearchParams({
        origins: coordinatePair(origin), destinations: destinations.map(coordinatePair).join("|"), key: apiKey,
      }).toString();
      return withProviderFallback(provider, input,
        () => request(url, { method: "GET" }, (data) => decodeDistanceMatrix(data, destinations)),
        enableHaversineFallback ? () => destinations.map((destination) => ({
          destination, source: "haversine_fallback", status: "ok",
          distanceMeters: haversineDistanceMeters(origin, destination), durationSeconds: null,
        })) : undefined);
    },

    filterWithinRadius,
  };
}
