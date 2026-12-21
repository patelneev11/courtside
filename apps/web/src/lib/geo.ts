import "server-only";

const key = process.env.GOOGLE_MAPS_API_KEY;

/**
 * Lat/lng for a place name, or null if Google can't find it (or no key is set).
 * Uses Places (New) Text Search, so the project only needs the Places API enabled.
 */
export async function geocode(address: string): Promise<{ lat: number; lng: number } | null> {
  if (!key) return null;
  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "places.location" },
      body: JSON.stringify({ textQuery: address, maxResultCount: 1 }),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error(`[geocode] ${res.status} ${await res.text()}`);
      return null;
    }
    const body = (await res.json()) as { places?: { location?: { latitude: number; longitude: number } }[] };
    const loc = body.places?.[0]?.location;
    return loc ? { lat: loc.latitude, lng: loc.longitude } : null;
  } catch (e) {
    console.error("[geocode]", e);
    return null;
  }
}

export interface Place {
  name: string;
  address: string;
  mapsUrl: string;
}

/** Indoor tennis courts near a point, from Google Places (New) Text Search. */
export async function indoorCourtsNear(lat: number, lng: number): Promise<Place[]> {
  if (!key) return [];
  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "places.displayName,places.formattedAddress,places.googleMapsUri",
      },
      body: JSON.stringify({
        textQuery: "indoor tennis courts",
        maxResultCount: 3,
        locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: 25_000 } },
      }),
      next: { revalidate: 86_400 },
    });
    if (!res.ok) {
      console.error(`[places] ${res.status} ${await res.text()}`);
      return [];
    }
    const body = (await res.json()) as {
      places?: { displayName?: { text: string }; formattedAddress?: string; googleMapsUri?: string }[];
    };
    return (body.places ?? []).map((p) => ({
      name: p.displayName?.text ?? "Indoor courts",
      address: p.formattedAddress ?? "",
      mapsUrl: p.googleMapsUri ?? "",
    }));
  } catch (e) {
    console.error("[places]", e);
    return [];
  }
}
