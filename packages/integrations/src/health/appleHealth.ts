import type { ExternalCallOptions } from "../core/resilience";
import { BridgeHealthAdapter } from "./adapter";
import type { HealthBridge, WorkoutActivity } from "./types";

/** Fields of HKWorkout. */
export interface AppleHealthWorkout {
  uuid: string;
  workoutActivityType: number;
  startDate: string;
  endDate: string;
}

/** A heart rate HKQuantitySample, in count/min. */
export interface AppleHealthHeartRate {
  uuid: string;
  startDate: string;
  value: number;
}

// HKWorkoutActivityType raw values.
const ACTIVITIES: Record<number, WorkoutActivity> = {
  13: "cycling", 20: "strength", 37: "running", 48: "tennis", 50: "strength", 52: "walking",
};

export function createAppleHealthAdapter(
  bridge: HealthBridge<AppleHealthWorkout, AppleHealthHeartRate>,
  options?: ExternalCallOptions,
) {
  return new BridgeHealthAdapter(
    "apple_health",
    bridge,
    ({ uuid, workoutActivityType, startDate, endDate }) =>
      ({ id: uuid, activity: ACTIVITIES[workoutActivityType] ?? "other", start: startDate, end: endDate }),
    ({ uuid, startDate, value }) => [{ id: uuid, time: startDate, bpm: value }],
    options,
  );
}
