import type { ExternalCallOptions } from "../core/resilience";
import { BridgeHealthAdapter } from "./adapter";
import type { HealthBridge, WorkoutActivity } from "./types";

/** Fields of ExerciseSessionRecord. */
export interface HealthConnectExerciseSession {
  metadata: { id: string };
  exerciseType: number;
  startTime: string;
  endTime: string;
}

/** Fields of HeartRateRecord, which holds a series of samples. */
export interface HealthConnectHeartRate {
  metadata: { id: string };
  samples: { time: string; beatsPerMinute: number }[];
}

// ExerciseSessionRecord.EXERCISE_TYPE_* values.
const ACTIVITIES: Record<number, WorkoutActivity> = {
  8: "cycling", 56: "running", 70: "strength", 76: "tennis", 79: "walking", 81: "strength",
};

export function createHealthConnectAdapter(
  bridge: HealthBridge<HealthConnectExerciseSession, HealthConnectHeartRate>,
  options?: ExternalCallOptions,
) {
  return new BridgeHealthAdapter(
    "health_connect",
    bridge,
    ({ metadata, exerciseType, startTime, endTime }) =>
      ({ id: metadata.id, activity: ACTIVITIES[exerciseType] ?? "other", start: startTime, end: endTime }),
    ({ metadata, samples }) =>
      samples.map(({ time, beatsPerMinute }) => ({ id: `${metadata.id}:${time}`, time, bpm: beatsPerMinute })),
    options,
  );
}
