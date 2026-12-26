export type HealthSource = "apple_health" | "health_connect";
export type HealthDataType = "workouts" | "heartRate";
export type WorkoutActivity = "tennis" | "running" | "walking" | "cycling" | "strength" | "other";

export interface TimeRange {
  start: Date;
  end: Date;
}

export interface HeartRateSample {
  /** Stable across imports, for de-duplication. */
  id: string;
  time: string;
  bpm: number;
}

export interface Workout {
  /** Stable across imports, for de-duplication. */
  id: string;
  source: HealthSource;
  activity: WorkoutActivity;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  averageHeartRateBpm?: number;
  maxHeartRateBpm?: number;
}

export interface HealthImport {
  source: HealthSource;
  workouts: Workout[];
  heartRate: HeartRateSample[];
  /** Data that could not be read. Offer manual logging or a later retry for these. */
  unavailable: { dataType: HealthDataType; userMessage: string }[];
  /** Malformed records left out of the import. */
  skippedRecords: number;
}

export interface HealthDataAdapter {
  readonly source: HealthSource;
  isAvailable(): Promise<boolean>;
  /**
   * Shows the OS permission sheet and returns what was granted. Apple Health never reveals a denied read,
   * so there a listed type can still import nothing.
   */
  requestPermissions(): Promise<HealthDataType[]>;
  importActivity(range: TimeRange): Promise<HealthImport>;
}

export interface RecordPage<T> {
  records: T[];
  nextPageToken?: string;
}

/**
 * Implemented by the mobile app over the platform's native health library. Reads return records overlapping
 * the range. A refused read should reject with `code: "PERMISSION_DENIED"` or a `SecurityException`.
 */
export interface HealthBridge<WorkoutRecord, HeartRateRecord> {
  isAvailable(): Promise<boolean>;
  requestReadPermissions(types: HealthDataType[]): Promise<HealthDataType[]>;
  readWorkouts(range: TimeRange, pageToken?: string): Promise<RecordPage<WorkoutRecord>>;
  readHeartRate(range: TimeRange, pageToken?: string): Promise<RecordPage<HeartRateRecord>>;
}
