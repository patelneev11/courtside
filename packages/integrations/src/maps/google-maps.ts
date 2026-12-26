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
  if (!Array.isArray(data) || data.length !== destinations.length) throw invalidResponse(provider);
  const results: DistanceResult[] = [];
  for (const element of data) {
    const { originIndex = 0, destinationIndex = 0, status = {}, condition, distanceMeters = 0, duration } =
      responseRecord(provider, element);
    if (originIndex !== 0 || typeof destinationIndex !== "number" || !Number.isInteger(destinationIndex) ||
        destinationIndex < 0 || destinationIndex >= destinations.length || results[destinationIndex]) {
      throw invalidResponse(provider);
    }
    const destination = destinations[destinationIndex];
    if (condition === "ROUTE_NOT_FOUND") {
      results[destinationIndex] = {
        destination, source: "google_maps", status: "not_found", distanceMeters: null, durationSeconds: null,
      };
      continue;
    }
    const { code = 0 } = responseRecord(provider, status);
    if (code === 4) throw normalizeIntegrationError(provider, { status: 408 });
    if (code === 8) throw normalizeIntegrationError(provider, { status: 429 });
    if (code === 13 || code === 14) throw normalizeIntegrationError(provider, { status: 503 });
    if (condition !== "ROUTE_EXISTS" || code !== 0 || typeof distanceMeters !== "number" ||
        !Number.isInteger(distanceMeters) || distanceMeters < 0 ||
        typeof duration !== "string" || !/^\d+(?:\.\d{1,9})?s$/.test(duration)) {
      throw invalidResponse(provider);
    }
    const durationSeconds = Number(duration.slice(0, -1));
    if (!Number.isFinite(durationSeconds)) throw invalidResponse(provider);
    results[destinationIndex] = { destination, source: "google_maps", status: "ok", distanceMeters, durationSeconds };
  }
  return results;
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
        }, decodeCourts), fallback, true);
      return filterWithinRadius(origin, places, radiusMeters);
    },

    async getDistances(input) {
      const { origin, destinations } = input;
      validateCoordinates(origin);
      if (!destinations.length) return [];
      if (destinations.length > 25) invalidRequest(provider, "Distance requests support up to 25 destinations.");
      destinations.forEach(validateCoordinates);
      const toWaypoint = ({ lat, lng }: Coordinates) => ({ waypoint: { location: { latLng: { latitude: lat, longitude: lng } } } });
      return withProviderFallback(provider, input,
        () => request("https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": "originIndex,destinationIndex,status,condition,distanceMeters,duration",
          },
          body: JSON.stringify({
            origins: [toWaypoint(origin)], destinations: destinations.map(toWaypoint), travelMode: "DRIVE",
          }),
        }, (data) => decodeDistanceMatrix(data, destinations)),
        enableHaversineFallback ? () => destinations.map((destination) => ({
          destination, source: "haversine_fallback", status: "ok",
          distanceMeters: haversineDistanceMeters(origin, destination), durationSeconds: null,
        })) : undefined, true);
    },

    filterWithinRadius,
  };
}
