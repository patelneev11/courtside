export const DEFAULT_CLIP_ANALYSIS_TIMEOUT_MS = 120_000;

export type JobStatus = "queued" | "running" | "completed" | "failed" | "timed_out";

export class JobTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`Job timed out after ${timeoutMs} ms`);
    this.name = "JobTimeoutError";
  }
}

export interface Job {
  id: string;
  type: string;
  status: JobStatus;
  result?: unknown;
  error?: unknown;
}

export class InMemoryJobQueue {
  private readonly jobs = new Map<string, Job>();
  private readonly pending: Array<() => Promise<void>> = [];
  private running = 0;
  private nextId = 0;
  private readonly concurrency: number;

  constructor({ concurrency = 1 }: { concurrency?: number } = {}) {
    if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw new RangeError("Invalid job concurrency");
    this.concurrency = concurrency;
  }

  enqueue<Payload, Result>(
    type: string,
    payload: Payload,
    handler: (payload: Payload, signal: AbortSignal) => Result | Promise<Result>,
    { timeoutMs = DEFAULT_CLIP_ANALYSIS_TIMEOUT_MS }: { timeoutMs?: number } = {},
  ): string {
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647) {
      throw new RangeError("Invalid job timeout");
    }
    if (type === "clip_analysis") timeoutMs = Math.min(timeoutMs, DEFAULT_CLIP_ANALYSIS_TIMEOUT_MS);

    const job: Job = { id: String(++this.nextId), type, status: "queued" };
    const controller = new AbortController();
    this.jobs.set(job.id, job);
    this.pending.push(() => this.run(job, () => handler(payload, controller.signal), controller, timeoutMs));
    this.drain();
    return job.id;
  }

  getJob(id: string): Job | undefined {
    const job = this.jobs.get(id);
    return job && { ...job };
  }

  private drain(): void {
    while (this.running < this.concurrency && this.pending.length > 0) {
      const start = this.pending.shift()!;
      this.running++;
      void start().finally(() => {
        this.running--;
        this.drain();
      });
    }
  }

  private async run(job: Job, handler: () => unknown, controller: AbortController, timeoutMs: number): Promise<void> {
    job.status = "running";
    const timeoutError = new JobTimeoutError(timeoutMs);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = performance.now() + timeoutMs;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(timeoutError);
          controller.abort(timeoutError);
        }, timeoutMs);
      });
      const result = await Promise.race([timeout, Promise.resolve().then(handler)]);
      if (performance.now() >= deadline) throw timeoutError;
      job.result = result;
      job.status = "completed";
    } catch (error) {
      const expired = error === timeoutError || performance.now() >= deadline;
      job.status = expired ? "timed_out" : "failed";
      job.error = expired ? timeoutError : error;
      if (expired) controller.abort(timeoutError);
    } finally {
      clearTimeout(timer);
    }
  }
}
