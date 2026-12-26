import { IntegrationError } from "../core/errors";
import { executeExternalCall, type ExternalCallOptions } from "../core/resilience";
import type {
  HealthBridge, HealthDataAdapter, HealthDataType, HealthImport, HealthSource, HeartRateSample, RecordPage,
  TimeRange, Workout, WorkoutActivity,
} from "./types";

export interface RawWorkout {
  id: string;
  activity: WorkoutActivity;
  start: string;
  end: string;
}

export interface RawHeartRate {
  id: string;
  time: string;
  bpm: number;
}

const NAMES: Record<HealthSource, string> = { apple_health: "Apple Health", health_connect: "Health Connect" };

export class BridgeHealthAdapter<WorkoutRecord, HeartRateRecord> implements HealthDataAdapter {
  constructor(
    readonly source: HealthSource,
    private readonly bridge: HealthBridge<WorkoutRecord, HeartRateRecord>,
    private readonly toWorkout: (record: WorkoutRecord) => RawWorkout,
    private readonly toHeartRate: (record: HeartRateRecord) => RawHeartRate[],
    private readonly options: ExternalCallOptions = {},
  ) {}

  async isAvailable(): Promise<boolean> {
    try {
      return await this.call(() => this.bridge.isAvailable());
    } catch {
      return false;
    }
  }

  async requestPermissions(): Promise<HealthDataType[]> {
    // No deadline or retry: this waits on the person answering the OS sheet.
    try {
      return await this.bridge.requestReadPermissions(["workouts", "heartRate"]);
    } catch (error) {
      throw this.toError(error);
    }
  }

  async importActivity(range: TimeRange): Promise<HealthImport> {
    const from = range.start.getTime();
    const to = range.end.getTime();
    if (!(from < to)) {
      throw new IntegrationError({ provider: this.source, code: "INVALID_REQUEST", userMessage: "Choose a valid date range.", retryable: false });
    }

    const result: HealthImport = { source: this.source, workouts: [], heartRate: [], unavailable: [], skippedRecords: 0 };
    if (!await this.isAvailable()) {
      const userMessage = `${NAMES[this.source]} is not available on this device. You can log your activity manually.`;
      result.unavailable.push({ dataType: "workouts", userMessage }, { dataType: "heartRate", userMessage });
      return result;
    }

    const read = async <T>(dataType: HealthDataType, page: (token?: string) => Promise<RecordPage<T>>): Promise<T[]> => {
      try {
        return await this.readAll(page);
      } catch (error) {
        result.unavailable.push({ dataType, userMessage: this.toError(error).userMessage });
        return [];
      }
    };
    const workoutRecords = await read("workouts", (token) => this.bridge.readWorkouts(range, token));
    const parsed: { id: string; activity: WorkoutActivity; start: number; end: number }[] = [];
    for (const record of workoutRecords) {
      const raw = this.parse(record, this.toWorkout, result);
      if (!raw) continue;
      const start = Date.parse(raw.start);
      const end = Date.parse(raw.end);
      if (!raw.id || !(start < end)) result.skippedRecords++;
      else parsed.push({ id: raw.id, activity: raw.activity, start, end });
    }

    // A workout can cross the range boundary, and its summary needs all of its samples.
    const sampleRange = {
      start: new Date(parsed.reduce((min, { start }) => Math.min(min, start), from)),
      end: new Date(parsed.reduce((max, { end }) => Math.max(max, end), to)),
    };
    const heartRateRecords = await read("heartRate", (token) => this.bridge.readHeartRate(sampleRange, token));

    const samples = new Map<string, HeartRateSample>();
    for (const record of heartRateRecords) {
      for (const { id, time, bpm } of this.parse(record, this.toHeartRate, result) ?? []) {
        const at = Date.parse(time);
        if (!id || Number.isNaN(at) || !(bpm >= 20 && bpm <= 300)) result.skippedRecords++;
        else samples.set(id, { id, time: new Date(at).toISOString(), bpm });
      }
    }
    const allSamples = [...samples.values()].sort((a, b) => a.time.localeCompare(b.time));
    result.heartRate = allSamples.filter(({ time }) => Date.parse(time) >= from && Date.parse(time) <= to);

    const workouts = new Map<string, Workout>();
    for (const { id, activity, start, end } of parsed) {
      const startTime = new Date(start).toISOString();
      const endTime = new Date(end).toISOString();
      const during = allSamples.filter(({ time }) => time >= startTime && time <= endTime).map(({ bpm }) => bpm);
      workouts.set(id, {
        id,
        source: this.source,
        activity,
        startTime,
        endTime,
        durationSeconds: Math.round((end - start) / 1000),
        ...(during.length > 0 && {
          averageHeartRateBpm: Math.round(during.reduce((sum, bpm) => sum + bpm, 0) / during.length),
          maxHeartRateBpm: during.reduce((max, bpm) => Math.max(max, bpm), 0),
        }),
      });
    }
    result.workouts = [...workouts.values()].sort((a, b) => a.startTime.localeCompare(b.startTime));
    return result;
  }

  private parse<T, R>(record: T, map: (record: T) => R, result: HealthImport): R | undefined {
    try {
      return map(record);
    } catch {
      result.skippedRecords++;
      return undefined;
    }
  }

  private async readAll<T>(page: (token?: string) => Promise<RecordPage<T>>): Promise<T[]> {
    const records: T[] = [];
    const seen = new Set<string>();
    let token: string | undefined;
    do {
      const next = await this.call(() => page(token));
      for (const record of next.records) records.push(record);
      token = next.nextPageToken || undefined;
      if (token && seen.has(token)) throw new Error("Repeated page token");
      if (token) seen.add(token);
    } while (token);
    return records;
  }

  private call<T>(call: () => Promise<T>): Promise<T> {
    return executeExternalCall(this.source, async () => {
      try {
        return await call();
      } catch (error) {
        throw this.toError(error);
      }
    }, this.options);
  }

  private toError(error: unknown): IntegrationError {
    if (error instanceof IntegrationError) return error;
    const { code, name } = (error ?? {}) as { code?: unknown; name?: unknown };
    const denied = code === "PERMISSION_DENIED" || name === "SecurityException";
    return new IntegrationError({
      provider: this.source,
      code: denied ? "AUTH" : "PROVIDER_ERROR",
      userMessage: denied
        ? `Allow access in ${NAMES[this.source]} to import this data, or log your activity manually.`
        : `${NAMES[this.source]} could not be read. Try again or log your activity manually.`,
      retryable: !denied,
    });
  }
}
