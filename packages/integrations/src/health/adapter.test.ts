import { describe, expect, it, vi } from "vitest";
import { createAppleHealthAdapter, type AppleHealthHeartRate, type AppleHealthWorkout } from "./appleHealth";
import { createHealthConnectAdapter, type HealthConnectExerciseSession, type HealthConnectHeartRate } from "./healthConnect";
import type { HealthBridge } from "./types";

const range = { start: new Date("2030-01-01T00:00:00Z"), end: new Date("2030-01-02T00:00:00Z") };
const at = (minute: number) => `2030-01-01T10:${String(minute).padStart(2, "0")}:00.000Z`;
const options = { retry: { maxAttempts: 2, sleep: async () => {} } };

function bridge<W, H>(workouts: W[], heartRate: H[]) {
  return {
    isAvailable: vi.fn(async () => true),
    requestReadPermissions: vi.fn<HealthBridge<W, H>["requestReadPermissions"]>(async (types) => types),
    readWorkouts: vi.fn<HealthBridge<W, H>["readWorkouts"]>(async () => ({ records: workouts })),
    readHeartRate: vi.fn<HealthBridge<W, H>["readHeartRate"]>(async () => ({ records: heartRate })),
  };
}
const appleWorkout: AppleHealthWorkout = { uuid: "w1", workoutActivityType: 48, startDate: at(0), endDate: at(30) };
const appleBeat = (uuid: string, minute: number, value: number): AppleHealthHeartRate => ({ uuid, startDate: at(minute), value });

describe("health data adapters", () => {
  it("imports Apple Health workouts with heart rate summaries", async () => {
    const fixture = bridge([appleWorkout], [appleBeat("h2", 20, 160), appleBeat("h1", 10, 141), appleBeat("h3", 45, 90)]);
    const result = await createAppleHealthAdapter(fixture).importActivity(range);
    expect(result).toMatchObject({ source: "apple_health", unavailable: [], skippedRecords: 0 });
    expect(result.workouts).toEqual([{
      id: "w1", source: "apple_health", activity: "tennis", startTime: at(0), endTime: at(30), durationSeconds: 1800,
      averageHeartRateBpm: 151, maxHeartRateBpm: 160,
    }]);
    expect(result.heartRate.map(({ id }) => id)).toEqual(["h1", "h2", "h3"]);
  });

  it("imports paginated Health Connect sessions and sample series", async () => {
    const session = (id: string, exerciseType: number): HealthConnectExerciseSession => ({ metadata: { id }, exerciseType, startTime: at(0), endTime: at(30) });
    const series: HealthConnectHeartRate = { metadata: { id: "r1" }, samples: [{ time: at(5), beatsPerMinute: 120 }, { time: "2029-12-31T23:59:00Z", beatsPerMinute: 70 }] };
    const fixture = bridge([session("a", 76)], [series]);
    fixture.readWorkouts.mockResolvedValueOnce({ records: [session("a", 76)], nextPageToken: "2" })
      .mockResolvedValueOnce({ records: [session("a", 76), session("b", 999)] });
    const result = await createHealthConnectAdapter(fixture).importActivity(range);
    expect(result.workouts.map(({ id, activity }) => [id, activity])).toEqual([["a", "tennis"], ["b", "other"]]);
    expect(result.heartRate).toEqual([{ id: `r1:${at(5)}`, time: at(5), bpm: 120 }]);
    expect(fixture.readWorkouts).toHaveBeenLastCalledWith(range, "2");
  });

  it("summarizes all heart rate of a workout that crosses the range boundary", async () => {
    const narrow = { start: new Date(at(10)), end: new Date(at(20)) };
    const fixture = bridge([appleWorkout], [appleBeat("before", 5, 100), appleBeat("in", 15, 130), appleBeat("after", 25, 160)]);
    const result = await createAppleHealthAdapter(fixture).importActivity(narrow);
    expect(fixture.readHeartRate).toHaveBeenCalledWith({ start: new Date(at(0)), end: new Date(at(30)) }, undefined);
    expect(result.workouts[0]).toMatchObject({ averageHeartRateBpm: 130, maxHeartRateBpm: 160 });
    expect(result.heartRate.map(({ id }) => id)).toEqual(["in"]);
  });

  it("skips malformed records", async () => {
    const fixture = bridge([appleWorkout, { ...appleWorkout, uuid: "bad", endDate: at(0) }, null as unknown as AppleHealthWorkout], [appleBeat("zero", 1, 0)]);
    const result = await createAppleHealthAdapter(fixture).importActivity(range);
    expect(result.workouts).toHaveLength(1);
    expect(result.skippedRecords).toBe(3);
  });

  it("retries transient reads and keeps the data that succeeded", async () => {
    const fixture = bridge<AppleHealthWorkout, AppleHealthHeartRate>([appleWorkout], []);
    fixture.readWorkouts.mockRejectedValueOnce(new Error("native detail"));
    fixture.readHeartRate.mockRejectedValue(new Error("native detail"));
    const result = await createAppleHealthAdapter(fixture, options).importActivity(range);
    expect(result.workouts).toHaveLength(1);
    expect(result.unavailable).toEqual([{ dataType: "heartRate", userMessage: "Apple Health could not be read. Try again or log your activity manually." }]);
    expect(fixture.readHeartRate).toHaveBeenCalledTimes(2);
  });

  it("does not retry refused permission", async () => {
    const fixture = bridge<HealthConnectExerciseSession, HealthConnectHeartRate>([], []);
    fixture.readHeartRate.mockRejectedValue({ name: "SecurityException" });
    const result = await createHealthConnectAdapter(fixture, options).importActivity(range);
    expect(result.unavailable[0].userMessage).toContain("Allow access in Health Connect");
    expect(fixture.readHeartRate).toHaveBeenCalledOnce();
  });

  it("times out hung reads and stops on a repeating page token", async () => {
    const fixture = bridge<AppleHealthWorkout, AppleHealthHeartRate>([], []);
    fixture.readWorkouts.mockImplementation(() => new Promise(() => {}));
    fixture.readHeartRate.mockResolvedValue({ records: [], nextPageToken: "same" });
    const result = await createAppleHealthAdapter(fixture, { ...options, timeoutMs: 5 }).importActivity(range);
    expect(result.unavailable.map(({ dataType }) => dataType).sort()).toEqual(["heartRate", "workouts"]);
    expect(fixture.readHeartRate).toHaveBeenCalledTimes(2);
  });

  it("falls back to manual logging when the platform is missing", async () => {
    const fixture = bridge<AppleHealthWorkout, AppleHealthHeartRate>([], []);
    fixture.isAvailable.mockResolvedValue(false);
    const result = await createAppleHealthAdapter(fixture).importActivity(range);
    expect(result.unavailable).toHaveLength(2);
    expect(fixture.readWorkouts).not.toHaveBeenCalled();
  });

  it("requests both read permissions and rejects an invalid range", async () => {
    const fixture = bridge<AppleHealthWorkout, AppleHealthHeartRate>([], []);
    const adapter = createAppleHealthAdapter(fixture);
    await expect(adapter.requestPermissions()).resolves.toEqual(["workouts", "heartRate"]);
    await expect(adapter.importActivity({ start: range.end, end: range.start })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
  });
});
