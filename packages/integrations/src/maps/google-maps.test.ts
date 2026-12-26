import { describe, expect, it, vi } from "vitest";
import { createGoogleMapsAdapter, haversineDistanceMeters } from "./google-maps";

const config = { apiKey: "AIzaFixture" };
const origin = { lat: 0, lng: 0 };
const near = { lat: 0, lng: 0.001 };
const far = { lat: 0, lng: 0.01 };
const outside = { lat: 0, lng: 0.1 };
const search = { origin, radiusMeters: 2_000 };
const distance = { origin, destinations: [far, near] };
const retry = { maxAttempts: 2, sleep: async () => {} };

function place(id: string, location: { lat: number; lng: number }) {
  return { id, name: `${id} court`, location, address: "Tennis Avenue" };
}

function placesFixture() {
  return Response.json({
    places: [place("far", far), place("outside", outside), place("near", near)].map((court) => ({
      id: court.id, displayName: { text: court.name }, formattedAddress: court.address,
      location: { latitude: court.location.lat, longitude: court.location.lng },
    })),
  });
}

describe("Google Maps adapter", () => {
  it("looks up tennis courts and returns in-range results closest first", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(placesFixture());
    const adapter = createGoogleMapsAdapter({ ...config, fetch });
    const courts = await adapter.searchCourts(search);

    expect(courts).toEqual([
      { ...place("near", near), distanceMeters: expect.closeTo(111.195, 2) },
      { ...place("far", far), distanceMeters: expect.closeTo(1111.949, 2) },
    ]);
    expect(fetch).toHaveBeenCalledWith("https://places.googleapis.com/v1/places:searchNearby", expect.objectContaining({
      method: "POST", signal: expect.any(AbortSignal),
      headers: {
        "Content-Type": "application/json", "X-Goog-Api-Key": config.apiKey,
        "X-Goog-FieldMask": "places.id,places.displayName,places.location,places.formattedAddress",
      },
    }));
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      includedTypes: ["tennis_court"], rankPreference: "DISTANCE",
      locationRestriction: { circle: { center: { latitude: 0, longitude: 0 }, radius: 2000 } },
    });
  });

  it("accepts empty search results and filters fallback courts using the same radius", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    const fallback = vi.fn(async () => [place("outside", outside), place("near", near)]);
    const adapter = createGoogleMapsAdapter({ ...config, fetch, fallback, retry: { maxAttempts: 1 } });

    await expect(adapter.searchCourts(search)).resolves.toEqual([]);
    expect(fallback).not.toHaveBeenCalled();
    await expect(adapter.searchCourts(search)).resolves.toEqual([
      { ...place("near", near), distanceMeters: expect.closeTo(111.195, 2) },
    ]);
    expect(fallback).toHaveBeenCalledWith(search, expect.objectContaining({ code: "PROVIDER_ERROR" }));
  });

  it("preserves destination order and routes with no result in a distance matrix", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json([
      { originIndex: 0, destinationIndex: 1, condition: "ROUTE_NOT_FOUND", status: {} },
      { originIndex: 0, destinationIndex: 0, condition: "ROUTE_EXISTS", status: {}, distanceMeters: 1400, duration: "600.25s" },
    ]));
    const adapter = createGoogleMapsAdapter({ ...config, fetch });
    await expect(adapter.getDistances({ ...distance, destinations: [] })).resolves.toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
    await expect(adapter.getDistances(distance)).resolves.toEqual([
      { destination: far, source: "google_maps", status: "ok", distanceMeters: 1400, durationSeconds: 600.25 },
      { destination: near, source: "google_maps", status: "not_found", distanceMeters: null, durationSeconds: null },
    ]);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix");
    expect(init).toMatchObject({
      method: "POST", signal: expect.any(AbortSignal),
      headers: {
        "Content-Type": "application/json", "X-Goog-Api-Key": config.apiKey,
        "X-Goog-FieldMask": "originIndex,destinationIndex,status,condition,distanceMeters,duration",
      },
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      origins: [{ waypoint: { location: { latLng: { latitude: 0, longitude: 0 } } } }],
      destinations: [
        { waypoint: { location: { latLng: { latitude: 0, longitude: 0.01 } } } },
        { waypoint: { location: { latLng: { latitude: 0, longitude: 0.001 } } } },
      ],
      travelMode: "DRIVE",
    });
  });

  it("retries transient route element errors carried in HTTP 200 and falls back to Haversine", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => Response.json([
      { originIndex: 0, destinationIndex: 0, status: { code: 14 } },
      { originIndex: 0, destinationIndex: 1, condition: "ROUTE_NOT_FOUND", status: {} },
    ]));
    const adapter = createGoogleMapsAdapter({ ...config, fetch, retry });
    await expect(adapter.getDistances(distance)).resolves.toEqual([
      { destination: far, source: "haversine_fallback", status: "ok", distanceMeters: expect.closeTo(1111.949, 2), durationSeconds: null },
      { destination: near, source: "haversine_fallback", status: "ok", distanceMeters: expect.closeTo(111.195, 2), durationSeconds: null },
    ]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("does not degrade on denied requests or if the distance fallback is disabled", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    const noRetry = { maxAttempts: 1 };
    await expect(createGoogleMapsAdapter({ ...config, fetch }).getDistances(distance)).rejects.toMatchObject({ code: "AUTH" });
    await expect(createGoogleMapsAdapter({ ...config, fetch, retry: noRetry, enableHaversineFallback: false }).getDistances(distance))
      .rejects.toMatchObject({ code: "PROVIDER_ERROR" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("rejects ambiguous matrix entries or an unparseable duration", async () => {
    const route = { originIndex: 0, destinationIndex: 0, condition: "ROUTE_EXISTS", distanceMeters: 0, duration: "0s" };
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json([route, route]))
      .mockResolvedValueOnce(Response.json([{ ...route, duration: "600" }]));
    const adapter = createGoogleMapsAdapter({ ...config, fetch, enableHaversineFallback: false });
    await expect(adapter.getDistances(distance)).rejects.toMatchObject({ code: "PROVIDER_ERROR" });
    await expect(adapter.getDistances({ origin, destinations: [origin] })).rejects.toMatchObject({ code: "PROVIDER_ERROR" });
  });

  it("aborts a timed-out court search and retries with a new signal", async () => {
    vi.useFakeTimers();
    try {
      const abort = vi.fn();
      const fetch = vi.fn<typeof globalThis.fetch>().mockImplementationOnce(async (_, init) => {
        init?.signal?.addEventListener("abort", abort);
        return new Promise(() => {});
      }).mockResolvedValueOnce(placesFixture());
      const adapter = createGoogleMapsAdapter({ ...config, fetch, retry, timeoutMs: 5 });
      const assertion = expect(adapter.searchCourts(search)).resolves.toHaveLength(2);
      await vi.advanceTimersByTimeAsync(5);
      await assertion;
      expect(abort).toHaveBeenCalledOnce();
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(fetch.mock.calls[1][1]?.signal?.aborted).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back when a court search times out or a distance request loses its connection", async () => {
    vi.useFakeTimers();
    try {
      const fetch = vi.fn<typeof globalThis.fetch>()
        .mockImplementationOnce(() => new Promise(() => {}))
        .mockRejectedValueOnce(new TypeError("Connection lost"));
      const fallback = vi.fn(async () => [place("near", near)]);
      const adapter = createGoogleMapsAdapter({ ...config, fetch, fallback, timeoutMs: 5, retry: { maxAttempts: 1 } });
      const assertion = expect(adapter.searchCourts(search)).resolves.toHaveLength(1);
      await vi.advanceTimersByTimeAsync(5);
      await assertion;
      expect(fallback).toHaveBeenCalledWith(search, expect.objectContaining({ code: "TIMEOUT" }));
      await expect(adapter.getDistances(distance)).resolves.toMatchObject([
        { source: "haversine_fallback" }, { source: "haversine_fallback" },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("filters by an inclusive radius without fetching or changing the original places", () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const adapter = createGoogleMapsAdapter({ ...config, fetch });
    const places = [place("outside", outside), place("far", far), place("near", near)];
    expect(adapter.filterWithinRadius(origin, places, haversineDistanceMeters(origin, far))).toEqual([
      { ...places[2], distanceMeters: expect.closeTo(111.195, 2) },
      { ...places[1], distanceMeters: expect.closeTo(1111.949, 2) },
    ]);
    expect(adapter.filterWithinRadius(origin, [], 1000)).toEqual([]);
    expect(places.map(({ id }) => id)).toEqual(["outside", "far", "near"]);
    expect(haversineDistanceMeters(origin, origin)).toBe(0);
    expect(haversineDistanceMeters({ lat: 0, lng: 179.999 }, { lat: 0, lng: -179.999 })).toBeCloseTo(222.39, 2);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects invalid coordinates and radii without fetching or falling back", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const fallback = vi.fn();
    const adapter = createGoogleMapsAdapter({ ...config, fetch, fallback });
    for (const invalid of [{ ...origin, lat: -91 }, { ...origin, lng: 181 }, { ...origin, lat: NaN }]) {
      await expect(adapter.searchCourts({ ...search, origin: invalid })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
      await expect(adapter.getDistances({ ...distance, destinations: [invalid] })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    }
    for (const radiusMeters of [0, -1, Infinity, 50_001]) {
      await expect(adapter.searchCourts({ ...search, radiusMeters })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    }
    expect(() => adapter.filterWithinRadius(origin, [], 0)).toThrow(expect.objectContaining({ code: "INVALID_REQUEST" }));
    expect(fetch).not.toHaveBeenCalled();
    expect(fallback).not.toHaveBeenCalled();
  });

  it("blocks native fetch by default", () => {
    expect(() => createGoogleMapsAdapter(config)).toThrow(expect.objectContaining({ code: "LIVE_KEY_REJECTED" }));
    expect(createGoogleMapsAdapter({ ...config, allowLive: true })).toBeDefined();
  });
});
