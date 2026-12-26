import type { ProviderFallback } from "../core/http";

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface CourtPlace {
  id: string;
  name: string;
  location: Coordinates;
  address?: string;
}

export interface CourtWithDistance extends CourtPlace {
  distanceMeters: number;
}

export interface CourtSearchInput {
  origin: Coordinates;
  radiusMeters: number;
}

export interface DistanceInput {
  origin: Coordinates;
  destinations: readonly Coordinates[];
}

export type DistanceResult = { destination: Coordinates } & (
  | { source: "google_maps"; status: "ok"; distanceMeters: number; durationSeconds: number }
  | { source: "google_maps"; status: "no_route" | "not_found"; distanceMeters: null; durationSeconds: null }
  | { source: "haversine_fallback"; status: "ok"; distanceMeters: number; durationSeconds: null }
);

export interface MapsAdapter {
  searchCourts(input: CourtSearchInput): Promise<CourtWithDistance[]>;
  getDistances(input: DistanceInput): Promise<DistanceResult[]>;
  filterWithinRadius(origin: Coordinates, places: readonly CourtPlace[], radiusMeters: number): CourtWithDistance[];
}

export type CourtSearchFallback = ProviderFallback<CourtSearchInput, readonly CourtPlace[]>;
